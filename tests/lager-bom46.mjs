import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,pack} from '../dev/lager/catalog.mjs'
import {currentBomVersion as version,withCurrentBom} from '../dev/lager/current-bom.mjs'
import {preview} from '../dev/lager/engine.mjs'
import {scenarios} from '../dev/lager/data.mjs'

const data=withCurrentBom(catalog)
const quantities=selection=>Object.fromEntries(pack(data,selection).lines.map(l=>[l.id,l.qty]))

for (const [model,mats] of [['M',5],['P',6],['C',6]]) {
  test('K01 / GA-03 · '+model+' · Westen nur über Sets',()=>{
    assert.deepEqual(quantities({model,version}),{[model]:1})
    for (const set of ['S1','S2']) {
      const selection={model,version,offers:[set]}
      const expected={[model]:1,vest:2,wind:1,mat:mats}
      if (set==='S2') expected.water=null
      assert.deepEqual(quantities(selection),expected)
      assert.equal(pack(data,selection).issues.some(i=>i.includes('Bedarf ungeklärt')),set==='S2')
    }
  })
}

test('K01 · zwei zeitgleiche Sets benötigen zusammen vier Westen',()=>{
  const from=Date.parse('2027-06-10T09:00:00+02:00')
  const to=from+3600000
  const items=pack(data,{model:'M',version,offers:['S1']}).lines
  const request={ref:'P',selection:{model:'P',version,offers:['S2']}}
  const bindings=[{ref:'M',from,to,items}]
  for (const qty of [3,4]) {
    const stock={vest:[{id:'W',qty,state:'ready',bought:'2027-01-01'}]}
    const {rows}=preview({from,to,asOf:'2027-06-10',request,bindings,stock},data)
    const {bound,need,missing}=rows.find(r=>r.id==='vest').segments[0]
    assert.deepEqual([bound,need,missing],[2,2,4-qty])
  }
})

test('K01 · historische Stücklisten und erneutes Laden bleiben stabil',()=>{
  assert.equal(version,3)
  const historical=scenarios.find(s=>s.id==='LAG-07-S')
  const result=preview(historical,data)
  assert.deepEqual(result,preview(historical,catalog))
  assert.equal(result.rows.find(row=>row.id==='vest').need,2)
  assert.deepEqual(withCurrentBom(data),data)
  assert.equal(catalog.models.some(m=>m.version===version),false)
  for (const model of ['M','P','C']) {
    assert.deepEqual(quantities({model,version:1}),{[model]:1,vest:2})
    assert.deepEqual(pack(data,{model}),pack(catalog,{model}))
  }
  assert.equal(quantities({model:'M',version:2,offers:['S1']}).mat,7)
})
