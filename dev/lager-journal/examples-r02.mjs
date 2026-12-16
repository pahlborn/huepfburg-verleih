// Run against a fresh synthetic DEV journal. K04 empty -> wind only -> shortage without mats.
import assert from 'node:assert/strict'
const endpoint=(process.argv[2] ?? 'http://127.0.0.1:8746')+'/api/lager'
const date='2027-06-10'
const scenario={asOf:date,request:{ref:'Probe',selection:{extra:[{id:'wind',qty:2}]}}}
const common={date,articleId:'wind'}
const events=[
  {...common,id:'A1',kind:'article',fields:{number:'W-01',name:'Windmesser',mode:'single',
    kind:'Messgerät',unit:'Stück',inspection:{uses:2,count:'rental'},target:1,minimum:1}},
  {...common,id:'E1',kind:'in',part:'P1',inventory:'INV-777',qty:1,reason:'Beispielzugang'},
  {...common,id:'T1',kind:'inspect',part:'P1',result:'pass'}
]
async function call(action,changes) {
  const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,events:changes,scenario,query:'INV-777'})})
  const data=await res.json()
  console.log(res.status,data.status ?? data.code,data.summary?.wind ?? data.message ?? 'leer')
  return data
}
assert.deepEqual((await call('read')).catalog.articles,[])
assert.equal((await call('preview',events)).status,'preview')
assert.deepEqual((await call('read')).catalog.articles,[])
const saved=await call('write',events)
assert.equal(saved.status,'saved')
assert.equal(saved.summary.wind.ready,1)
assert.equal(saved.preview.rows[0].segments[0].missing,1)
assert.equal((await call('write',events)).status,'duplicate')
assert.equal((await call('write',[{...common,id:'F1',kind:'out',part:'P1',qty:-2,reason:'Probe'}])).code,'INVALID')
const read=await call('read')
assert.deepEqual(read.matches,['wind'])
assert.equal(read.movements.length,1)
