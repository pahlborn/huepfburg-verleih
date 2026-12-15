// Independent fixtures. Do not rely on presentation scenarios for the expected counts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../dev/lager/catalog.mjs'
import {preview} from '../dev/lager/engine.mjs'

const hour=h=>Date.parse('2027-06-10T00:00:00+02:00')+h*3600000
const item=(id,qty=1,changes={})=>({
  id,qty,bought:'2027-01-02',state:'ready',last:'2027-06-01',result:'pass',due:'2027-07-01',...changes
})
const sample=(stock,selection={extra:[{id:'mat',qty:1}]})=>({
  stock,from:hour(8),to:hour(18),asOf:'2027-06-10',bindings:[],losses:[],
  request:{ref:'NEU',selection}
})
function row(s,id='mat',c=catalog) {
  const found=preview(s,c).rows.filter(r=>r.id===id)
  assert.equal(found.length,1,id)
  return found[0]
}
const first=(...args)=>row(...args).segments[0]

test('A01 · ungeprüfte Menge, gezählte Null und unbekannter Bedarf bleiben getrennt',()=>{
  const unknown=first(sample({}))
  assert.equal(unknown.free,null)
  assert.equal(unknown.missing,null)
  const zero=first(sample({mat:[]}))
  assert.equal(zero.free,0)
  assert.equal(zero.missing,1)
  const ballast=first(sample({water:[]},{model:'P',version:1,offers:['S2'],surface:'hartflaeche'}),'water')
  assert.equal(ballast.need,null)
  assert.equal(ballast.missing,null)
})

test('A05 Teil · Teilrückgabe, Defekt und offene Kontrolle derselben Teilmenge',()=>{
  const s=sample({mat:[item('a'),item('b'),item('c')]})
  const bind=(part,to)=>({ref:'ALT',from:hour(7),to,items:[{id:'mat',qty:1,part}]})
  const damage=part=>({id:'mat',part,qty:1,from:hour(9),to:hour(15),reason:'Defekt'})
  s.bindings=[bind('a',null),bind('b',hour(10))]
  s.losses=[damage('a'),damage('a')]
  function at(h) {
    return row(s).segments.find(x=>x.from<=hour(h)&&hour(h)<x.to)
  }
  assert.equal(at(9).free,1)
  assert.equal(at(10).free,2)
  assert.equal(at(16).free,2)
  assert.ok(at(16).issues.length || preview(s,catalog).issues.length)
  s.losses.push(damage('c'))
  assert.equal(at(9).free,0)
  assert.equal(at(10).free,1)
  s.bindings[0].to=hour(14)
  assert.equal(at(14).free,1)
  assert.equal(at(15).free,3)
})

test('A17 Teil · vier von sechs, Eigenanteil nur mit Nachweis und Einkauf erst nach Prüfung',()=>{
  const s=sample({mat:[item('vier',4)]},{model:'P',version:1,offers:['S1'],surface:'rasen'})
  const before=structuredClone(s)
  const seg=first(s)
  assert.deepEqual([seg.need,seg.assigned,seg.missing],[6,4,2])
  assert.deepEqual(first(s),seg)
  assert.deepEqual(s,before)
  s.request.own=[{id:'mat',qty:2,verified:false}]
  assert.equal(first(s).missing,2)
  s.request.own[0].verified=true
  assert.equal(first(s).missing,0)
  assert.equal(first(s).free,4)
  s.request.own=[]
  const incoming=item('zwei',2,{state:'expected',last:undefined,result:undefined,due:undefined})
  s.stock.mat.push(incoming)
  assert.equal(first(s).missing,2)
  incoming.state='ready'
  assert.equal(first(s).missing,2)
  Object.assign(incoming,item('zwei',2))
  assert.equal(first(s).missing,0)
})

test('LAG-01 · Set und Einzelbedarf im selben Pool, anschließend zeitversetzt',()=>{
  const s=sample({cable:[item('k1'),item('k2'),item('k3')]},{version:1,offers:['pair'],extra:[{id:'cable',qty:2}]})
  const seg=first(s,'cable')
  assert.deepEqual([seg.need,seg.free,seg.missing],[4,3,1])
  s.request.selection.extra=[]
  s.bindings=[{ref:'EINZEL',from:hour(7),to:hour(8),items:[{id:'cable',qty:2}]}]
  assert.equal(first(s,'cable').missing,0)
  s.bindings[0].to=hour(9)
  assert.equal(first(s,'cable').missing,1)
})

test('LAG-03 · identische Bezeichnung begründet keine Austauschbarkeit',()=>{
  const c=structuredClone(catalog)
  const template=c.articles.find(a=>a.id==='mat')
  for(const id of ['links','rechts']) {
    c.articles.push({...template,id,number:'TEST-'+id,name:'Messgerät',mode:'single',exchangeGroup:undefined})
  }
  const s=sample({links:[item('L',1,{state:'defect'})],rechts:[item('R')]},
    {extra:[{id:'links',qty:1},{id:'rechts',qty:1}]})
  assert.equal(first(s,'links',c).missing,1)
  assert.equal(first(s,'rechts',c).free,1)
  assert.equal(first(s,'rechts',c).missing,0)
})

test('LAG-04 · zwei Inventar-IDs eines Modells und separate Zubehöranfrage',()=>{
  const s=sample({M:[item('B1'),item('B2',1,{state:'defect'})],cable:[item('K')]},{model:'M',version:1})
  assert.equal(first(s,'M').free,1)
  assert.deepEqual(row(s,'M').parts.map(p=>p.id),['B1','B2'])
  s.request.selection={extra:[{id:'cable',qty:1}]}
  assert.deepEqual(preview(s,catalog).rows.map(r=>r.id),['cable'])
  assert.equal(first(s,'cable').missing,0)
})

test('LAG-05 · Mengen je Zugang, Zustand und Prüfergebnis getrennt',()=>{
  const bought='2027-03-16'
  const s=sample({mat:[item('A',4),item('B',1,{state:'repair'}),item('C',1,{bought}),item('D',2,{bought,result:'fail'})]})
  const seg=first(s)
  assert.deepEqual([seg.stock,seg.free],[8,5])
  const parts=row(s).parts
  assert.equal(parts.filter(p=>p.bought===bought).reduce((n,p)=>n+p.qty,0),3)
  assert.equal(parts.find(p=>p.id==='B').state,'repair')
  assert.equal(parts.find(p=>p.id==='D').result,'fail')
})

test('LAG-06 · Prüffälligkeit im Einsatz, Stichtag, Defekt und keine Prüfpflicht',()=>{
  const s=sample({mat:[item('A',1,{due:'2027-06-11'})]})
  s.to=hour(36)
  const labels=[]
  for(const [asOf,days] of [['2027-06-10',1],['2027-06-11',0],['2027-06-12',-1]]) {
    s.asOf=asOf
    const [part]=row(s).parts
    assert.equal(part.days,days)
    labels.push(part.inspectionLabel)
  }
  assert.deepEqual(labels,['Geprüft','Heute fällig','Überfällig'])
  s.asOf='2027-06-10'
  const segments=row(s).segments
  assert.deepEqual(segments.map(x=>[x.from,x.free]),[[hour(8),1],[hour(24),0]])
  assert.match(segments[1].issues.join(' '),/fällig/)
  s.stock.mat=[item('A',1,{state:'defect'})]
  assert.equal(first(s).free,0)
  s.stock.mat=[{id:'A',qty:1,bought:'2027-01-02',state:'ready'}]
  assert.equal(first(s).free,0)
  const c=structuredClone(catalog)
  c.articles.find(a=>a.id==='mat').inspection=null
  assert.equal(first(s,'mat',c).free,1)
})

test('LAG-01/03 · neue Artikel und freie Wahl der Bestandsführung ohne Anzeige- oder Rechenzweig',()=>{
  const c=structuredClone(catalog)
  c.articles.push({id:'demo',number:'S-93',name:'Beispielgerät',kind:'Demo',unit:'Stück',mode:'single'})
  const s=sample({demo:[item('A'),item('B')]},{extra:[{id:'demo',qty:2}]})
  assert.equal(first(s,'demo',c).free,2)
  s.stock.demo=[item('A',2)]
  assert.throws(()=>first(s,'demo',c),/Inventar/)
  c.articles.at(-1).mode='bulk'
  assert.equal(first(s,'demo',c).free,2)
  s.stock.demo=[item('A'),item('A')]
  assert.throws(()=>first(s,'demo',c),/Inventar/)
})

test('LAG-05/06 · geplantes Reparaturende und ausgemusterter Bestand ergeben keine Freigabe',()=>{
  const s=sample({mat:[item('A',1,{state:'repair',plannedEnd:hour(10)}),
    item('B',1,{state:'retired'}),item('C',1,{state:'expected',expectedAt:hour(11)})]})
  assert.deepEqual(row(s).segments.map(x=>[x.stock,x.free,x.missing]),[[1,0,1]])
  assert.equal(row(s).parts.length,3)
})

test('Alle Beispieldaten · lückenlose Abschnitte und keine Schreibwirkung',async()=>{
  const {scenarios}=await import('../dev/lager/data.mjs')
  const before=structuredClone(scenarios)
  assert.equal(new Set(scenarios.map(s=>s.id)).size,scenarios.length)
  for(const s of scenarios) {
    const {rows}=preview(s,catalog)
    assert.ok(rows.length,s.id)
    for(const r of rows) {
      let start=s.from
      for(const x of r.segments) {
        assert.equal(x.from,start)
        assert.ok(x.to>x.from)
        start=x.to
        for(const n of [x.stock,x.free,x.assigned,x.missing]) assert.ok(n===null || Number.isFinite(n) && n>=0)
      }
      assert.equal(start,s.to)
    }
  }
  assert.deepEqual(scenarios,before)
})
