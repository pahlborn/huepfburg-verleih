import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../dev/lager/catalog.mjs'
import {scenarios} from '../dev/lager/data.mjs'
import {preview} from '../dev/lager/engine.mjs'
import {midnight} from '../dev/lager/berlin.mjs'

const binding=(ref,part,from,to)=>({ref,from,to,items:[{id:'M',qty:1,part}]})
function sample(second='M-02') {
  const s=structuredClone(scenarios.find(x=>x.id==='LAG-04'))
  s.stock.M[1].state='ready'
  const mid=(s.from+s.to)/2
  s.bindings=[binding('A','M-01',s.from,mid),binding('B',second,mid,s.to)]
  return s
}
const row=(s,c=catalog)=>preview(s,c).rows.find(r=>r.id==='M')
const counts=r=>r.segments.map(x=>[x.free,x.assigned,x.missing])

test('LAG-04-R1 · wechselnde IDs reichen nicht für die Gesamtanfrage',()=>{
  const s=sample()
  const before=structuredClone(s)
  const r=row(s)
  assert.deepEqual(counts(r),[[1,0,1],[1,0,1]])
  assert.deepEqual(r.continuity.ids,[])
  assert.deepEqual(r.continuity.refs,['A','B'])
  assert.equal(r.firstShortage,s.from)
  assert.deepEqual(s,before)
})

test('LAG-04-R1 · beide Bindungen auf M-01 lassen M-02 frei',()=>{
  const r=row(sample('M-01'))
  assert.deepEqual(counts(r),[[1,1,0],[1,1,0]])
  assert.deepEqual(r.continuity.ids,['M-02'])
  assert.equal(r.firstShortage,null)
})

test('LAG-04-R1 · Ausfall, Überlappung mit eigener Bindung und offene Rückgabe',()=>{
  const s=sample()
  const b=s.bindings.pop()
  s.losses=[{id:'M',part:'M-02',qty:1,from:b.from,to:null,reason:'Schaden'}]
  assert.deepEqual(counts(row(s)),[[1,0,1],[1,0,1]])
  s.bindings[0].to=null
  s.losses[0].part='M-01'
  assert.deepEqual(counts(row(s)),[[1,1,0],[1,1,0]])
  assert.deepEqual(row(s).continuity.ids,['M-02'])
})

test('LAG-04-R1 · Fälligkeit im Einsatz, nicht am Anzeigestichtag',()=>{
  const s=sample()
  s.bindings.pop()
  s.stock.M[1].due='2027-06-11'
  s.to=midnight('2027-06-11')
  assert.deepEqual(row(s).continuity.ids,['M-02'])
  s.to++
  assert.deepEqual(row(s).continuity.ids,[])
  assert.equal(row(s).continuity.missing,1)
  s.asOf='2027-06-12'
  s.to--
  assert.deepEqual(row(s).continuity.ids,['M-02'])
})

test('LAG-04-R1 · offene, fremde, mehrdeutige oder doppelte Zuordnung sperrt die Aussage',()=>{
  for (const change of [
    s=>delete s.bindings[1].items[0].part,
    s=>s.bindings[1].items[0].part='unbekannt',
    s=>s.bindings[1].items[0].qty=2,
    s=>s.bindings.push(binding('C','M-01',s.from,s.to)),
    s=>s.losses.push({id:'M',qty:1,from:s.from,to:s.to}),
    s=>s.losses.push({id:'M',part:'fremd',qty:1,from:s.from,to:s.to})
  ]) {
    const s=sample('M-01')
    change(s)
    const r=row(s)
    assert.equal(r.continuity.ids,null)
    assert.ok(r.segments.every(x=>x.assigned===null && x.missing===null && x.issues.length))
    assert.equal(r.firstShortage,null)
  }
})

test('LAG-04-R1 · angrenzende Bindungen und Ausfälle zählen nicht, eigener Bedarf wird ersetzt',()=>{
  const s=sample()
  s.bindings[0].to=s.from
  s.bindings[0].from=s.from-1
  s.bindings[1].from=s.to
  s.bindings[1].to=null
  s.bindings.push(binding(s.request.ref,'M-01',s.from,s.to))
  s.losses.push({id:'M',part:'M-02',from:s.from-1,to:s.from,qty:1})
  assert.deepEqual(row(s).continuity.ids,['M-01','M-02'])
  s.bindings[0].to++
  assert.deepEqual(row(s).continuity.ids,['M-02'])
})

test('LAG-04-R1 · Teildeckung bei mehreren Exemplaren',()=>{
  const s=sample()
  s.stock.M.push({...s.stock.M[0],id:'M-03'})
  s.request.selection.extra=[{id:'M',qty:1}]
  assert.deepEqual(counts(row(s)),[[2,1,1],[2,1,1]])
  assert.deepEqual(row(s).continuity.ids,['M-03'])
})

test('LAG-04-R1 · Mengenführung bleibt abschnittsweise austauschbar',()=>{
  const c=structuredClone(catalog)
  c.articles.find(a=>a.id==='M').mode='bulk'
  const r=row(sample(),c)
  assert.deepEqual(counts(r),[[1,1,0],[1,1,0]])
  assert.equal(r.continuity,null)
})

test('LAG-04-R1 · Prüfwechsel um Mitternacht und eigene Revision',()=>{
  const s=sample()
  const mid=midnight('2027-06-11')
  s.from=mid-6*3600000
  s.to=mid+6*3600000
  s.bindings=[]
  s.stock.M[0].due='2027-06-11'
  s.stock.M[1].last='2027-06-11'
  const ids=x=>row(x).continuity.ids
  assert.deepEqual(ids(s),[])
  assert.deepEqual(ids({...s,to:mid}),['M-01'])
  assert.deepEqual(ids({...s,from:mid}),['M-02'])
  assert.deepEqual(ids({...s,to:mid+1}),[])
  assert.deepEqual(ids({...s,from:mid-1}),[])
  s.bindings=[binding(s.request.ref,'M-01',s.from,null)]
  assert.deepEqual(ids({...s,to:mid}),['M-01'])
  s.bindings[0].ref='ALT'
  assert.deepEqual(ids({...s,to:mid}),[])
})

// Independent per-unit occupancy grid. The production calculation splits
// intervals at event times instead. Flags: 1 bound, 2 damaged, 3 both.
test('LAG-04-R1 · 5.693 Belegungsmuster mit zwei oder drei Exemplaren',()=>{
  const hour=3600000
  let cases=0, switched=0
  for (const [units,hours,states] of [[2,2,4],[3,2,3],[2,3,3],[3,3,2]]) {
    const s=sample()
    s.to=s.from+hours*hour
    if (units===3) s.stock.M.push({...s.stock.M[0],id:'M-03'})
    const slots=Array.from({length:hours},(_,j)=>({from:s.from+j*hour,to:s.from+(j+1)*hour}))
    for (let code=0;code<states**(units*hours);code++) {
      s.bindings=[]
      s.losses=[]
      const matrix=s.stock.M.map((unit,i)=>slots.map(({from,to},j)=>{
        const flag=Math.floor(code/states**(i*hours+j))%states
        if (flag&1) s.bindings.push(binding('V'+i+'-'+j,unit.id,from,to))
        if (flag&2) s.losses.push({from,to,id:'M',part:unit.id,qty:1,reason:'Schaden'})
        return flag===0
      }))
      const eligible=s.stock.M.filter((_,i)=>matrix[i].every(Boolean)).map(p=>p.id)
      const free=slots.map((_,j)=>matrix.filter(unit=>unit[j]).length)
      for (let qty=1;qty<=units;qty++) {
        s.request.selection={extra:[{id:'M',qty}]}
        const r=row(s)
        assert.deepEqual(r.continuity.ids,eligible)
        const assigned=Math.min(qty,eligible.length)
        if (Math.min(...free)>=qty && assigned<qty) switched++
        for (const [j,slot] of slots.entries()) {
          const seg=r.segments.find(x=>x.from<=slot.from && slot.from<x.to)
          assert.deepEqual([seg.free,seg.assigned,seg.missing],[free[j],assigned,qty-assigned])
        }
        cases++
      }
    }
  }
  assert.deepEqual([cases,switched],[5693,474])
})
