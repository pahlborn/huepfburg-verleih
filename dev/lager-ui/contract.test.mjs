// HB-LAG-D01 R01 · HB-LAG-US02 R01. Kein eigener Rechenkern.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {preview} from '../lager/engine.mjs'
import {fixture, overview, matches, changeCase} from './fixtures.mjs'

const exportsDir = process.env.HB_EXPORTS
const at = h => Date.parse('2027-06-10T'+String(h).padStart(2,'0')+':00:00+02:00')
const byMat = entry => entry.articleId === 'mat'
const date = /^\d{4}-\d{2}-\d{2}$/
function unique(list,key){
  const values = list.map(item=>item[key])
  for(const value of values) assert.ok(value.trim(), key)
  assert.equal(new Set(values).size,values.length,key)
}

function checkContract({catalog,scenario,locations,movements,inspections}){
  const {articles} = catalog
  unique(articles,'id')
  unique(articles,'number')
  unique(movements,'id')
  const article = id => articles.find(a=>a.id===id)
  for(const a of articles) assert.ok(['bulk','single'].includes(a.mode))
  assert.equal(article('vest').inspection,null)
  assert.ok(!Object.hasOwn(article('water'),'inspection'))
  for(const [id,parts] of Object.entries(scenario.stock)){
    assert.ok(article(id),id)
    unique(parts,'id')
    for(const part of parts){
      assert.match(part.bought,date)
      assert.ok(part.state && Number.isInteger(part.qty) && part.qty>0)
      const places = locations.filter(l=>l.articleId===id && l.part===part.id)
      assert.equal(places.reduce((n,l)=>n+l.qty,0),part.qty,part.id)
    }
  }
  for(const row of [...locations,...movements,...inspections]){
    const a=article(row.articleId)
    assert.ok(a)
    if(inspections.includes(row) && a.mode==='bulk') assert.equal(row.part,null)
    else assert.ok(scenario.stock[a.id].some(p=>p.id===row.part))
  }
  for(const l of locations) assert.ok(l.site.trim() && l.place.trim() && Number.isInteger(l.qty) && l.qty>0)
  for(const m of movements){
    assert.match(m.date,date)
    assert.ok(m.reason.trim() && ['in','out','correction'].includes(m.kind))
    assert.ok(Number.isInteger(m.qty) && m.qty!==0)
    if(m.kind!=='correction') assert.equal(m.qty>0,m.kind==='in')
  }
  for(const i of inspections){
    assert.match(i.date,date)
    assert.match(i.due,date)
    assert.ok(i.result)
  }
  assert.deepEqual(locations.filter(byMat).map(l=>[l.site,l.qty]),[['Garage',6],['Anhänger',5]])
  assert.deepEqual(movements.filter(byMat).map(m=>[m.part,m.kind,m.date,m.qty]),[['M-11','in','2027-01-15',11]])
  assert.deepEqual(inspections.filter(byMat).map(i=>[i.part,i.date,i.result,i.due]),[[null,'2027-06-01','pass','2027-12-01']])
}

// Die Sollintervalle schließen den Beginn ein und das Ende aus.
function checkCase(data,id){
  const original=structuredClone(data)
  const {scenario:s,catalog}=data
  assert.deepEqual([s.id,s.asOf,s.from,s.to],[id,'2027-06-10',at(8),at(20)])
  const r6=id==='R6'
  const mat=overview(data).find(row=>row.article.id==='mat')
  const raw=preview(s,catalog).rows.find(row=>row.article.id==='mat')
  assert.deepEqual(mat.segments,raw.segments)
  assert.deepEqual([mat.stock,mat.free,mat.missing,mat.status,mat.firstShortage],
    [11,0,r6?1:0,r6?'Engpass':'Voll belegt',r6?at(11):null])
  assert.deepEqual(mat.bindings.map(b=>[b.ref,b.qty,b.from,b.to]),[['M',5,at(8),at(14)],['P',6,at(9),at(16)]])
  assert.deepEqual(mat.losses,r6?[{id:'mat',part:'M-11',qty:1,from:at(11),to:at(14),reason:'Defekt'}]:[])
  assert.deepEqual(mat.segments.map(t=>[t.from,t.to,t.bound,t.free,t.loss,t.missing,t.refs,t.issues]),[
    [at(8),at(9),5,6,0,0,['M'],[]],
    [at(9),at(r6?11:14),11,0,0,0,['M','P'],[]],
    ...(r6?[[at(11),at(14),11,0,1,1,['M','P'],['Defekt']]]:[]),
    [at(14),at(16),6,5,0,0,['P'],[]],
    [at(16),at(20),0,11,0,0,[],[]]
  ])
  assert.deepEqual(data,original)
  return mat
}

for(const id of ['R1','R6']){
  test('D01 / U01 · lokale Fixture '+id,()=>{
    const data=fixture(id)
    checkContract(data)
    checkCase(data,id)
  })
  test('D01 / U01 · #42 '+id+'-R01 gegen lokale Fixture',
    {skip:exportsDir===undefined?'HB_EXPORTS für den Vergleich mit #42 setzen':false},()=>{
      const data=JSON.parse(readFileSync(join(exportsDir,id+'-R01.json'),'utf8'))
      const local=fixture(id)
      checkContract(data)
      const a=checkCase(data,id), b=checkCase(local,id)
      // Die Pflegeansicht ergänzt weitere Artikel, Prüfvorgaben und Zuordnungen.
      assert.deepEqual(a.segments,b.segments)
      assert.deepEqual(data.scenario.stock.mat,local.scenario.stock.mat)
      const {assignments,...sharedArticle}=b.article
      assert.deepEqual(a.article,sharedArticle)
      for(const field of ['locations','movements','inspections']){
        assert.deepEqual(data[field].filter(byMat),local[field].filter(byMat),field)
      }
    })
}

test('U04 · Bestands- und Prüffälle, Suchbegriffe und Filter',()=>{
  const data=fixture()
  const rows=overview(data)
  const find=id=>rows.find(r=>r.article.id===id)
  assert.ok(!Object.hasOwn(data.scenario.stock,'water'))
  assert.deepEqual(data.scenario.stock.noise,[])
  for(const [id,stock,free,missing,status] of [
    ['water',null,null,null,'Unbekannt'],['noise',0,0,0,'Kein Bestand'],
    ['M',2,1,0,'Defekt (1)'],['wind',1,0,0,'Am Stichtag fällig'],['cable',3,0,0,'Überfällig']
  ]){
    const row=find(id)
    assert.deepEqual([row.stock,row.free,row.missing,row.status],[stock,free,missing,status],id)
  }
  assert.ok(matches(find('M'),'m-02','single'))
  assert.ok(matches(find('mat'),' z-01 ','bulk'))
  assert.ok(matches(find('mat'),'fallschutz','short'))
  assert.ok(matches(find('water'),'','unknown'))
  assert.ok(!matches(find('noise'),'','unknown'))
  assert.ok(matches(find('wind'),'','check'))
  assert.ok(!matches(find('vest'),'','check'))
})

test('U01 · Wechsel des Beispiels erhält Eingaben, neue Fixture setzt sie zurück',()=>{
  const data=fixture()
  data.catalog.articles.find(a=>a.id==='mat').number='MATTEN'
  data.locations[0].place='Halle 3'
  changeCase(data,'R1')
  assert.equal(checkCase(data,'R1').article.number,'MATTEN')
  assert.equal(data.locations[0].place,'Halle 3')
  assert.equal(checkCase(fixture(),'R6').article.number,'Z-01')
})
