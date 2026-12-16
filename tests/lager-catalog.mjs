import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,pack} from '../dev/lager/catalog.mjs'

const counts=result=>Object.fromEntries(result.lines.map(({id,qty})=>[id,qty]))

for (const [model,qty] of [['M',5],['P',6],['C',6]]) {
  test('A03 · '+model+' · Setwechsel, zwei Miettage, verschachtelte Sets',()=>{
    for (const offers of [['S1'],['S2'],['S1','S2','S1'],['S2','S1']]) {
      const result=pack(catalog,{model,offers,version:1,days:2})
      assert.deepEqual(counts(result),{[model]:1,vest:2,wind:1,mat:qty,...(offers.includes('S2')?{water:null}:{})})
      assert.equal(result.issues.some(x=>x.includes('Bedarf ungeklärt')),offers.includes('S2'))
    }
  })
}

test('A03 · fehlende Zuordnung ist kein Nullbedarf',()=>{
  const data=structuredClone(catalog)
  delete data.models[0].quantities.entrance
  const gap=pack(data,{model:'M',offers:['S1']})
  assert.equal(counts(gap).mat,null)
  assert.ok(gap.issues.length)
  assert.ok(pack(data,{model:'M',version:99}).issues.length)
  assert.ok(pack(data,{model:'P',offers:['unbekannt']}).issues.length)
})

test('A04 · Abwahl und Wiederwahl ohne Veränderung fremder Entscheidungen',()=>{
  const selected={model:'P',surface:'hartflaeche',offers:['S2'],safety:{confirmed:false}}
  const original=structuredClone(selected)
  const before=pack(catalog,selected)
  const without=pack(catalog,{...selected,offers:[]})
  assert.deepEqual(counts(without),{P:1,vest:2})
  assert.equal(without.ownSafety,true)
  assert.equal(pack(catalog,{...selected,offers:['S1']}).ownSafety,true)
  assert.equal(before.ownSafety,false)
  assert.deepEqual(pack(catalog,selected),before)
  assert.deepEqual(selected,original)
})

test('LAG-02 · neues Modell nur aus Daten, neue Version, Umbenennung und Ausmusterung',()=>{
  const data=structuredClone(catalog)
  const old={model:'X',version:1,offers:['S1']}
  const original=pack(data,old)
  assert.equal(counts(original).mat,3)
  assert.equal(counts(pack(data,{...old,version:2})).mat,4)
  const mat=data.articles.find(a=>a.id==='mat')
  mat.name='Neue Bezeichnung'
  mat.retiredAt='2027-07-01'
  assert.deepEqual(pack(data,old),original)
  const model=structuredClone(data.models[0])
  model.id='Y'
  model.items[0].id='Y'
  model.quantities.entrance=9
  data.models.push(model)
  data.articles.push({...data.articles[0],id:'Y',number:'TEST-Y'})
  const result=pack(data,{model:'Y',offers:['S1']})
  assert.deepEqual(counts(result),{Y:1,vest:2,wind:1,mat:9})
  assert.deepEqual(result.issues,[])
})

test('LAG-07 · Kompatibilität, mehrere Sets, Grundausstattung und Zusatzbedarf',()=>{
  const data=structuredClone(catalog)
  const before=structuredClone(data)
  for(const model of ['M','P','C']) {
    const base=pack(data,{model,offers:['S1','S2']})
    assert.equal(counts(base).vest,2)
    assert.equal(counts(base).cable,undefined)
    const result=pack(data,{model,offers:['pair'],extra:[{id:'cable',qty:2},{id:'vest',qty:1}]})
    assert.deepEqual(counts(result),{[model]:1,vest:3,cable:4})
    assert.ok(data.articles.find(a=>a.id==='cable').rentCents>0)
    assert.ok(!JSON.stringify(result).includes('Cents'))
  }
  assert.deepEqual(data,before)
  data.articles.push({...data.articles[0],id:'other'})
  assert.throws(()=>pack(data,{}),/eindeutig/)
})
