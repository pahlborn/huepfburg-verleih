import {legacyModule} from './legacy20.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openDispatch} from '../dev/disposition/service.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {onlineCommand} from '../dev/disposition/booking.mjs'
import {sample} from '../dev/disposition/online.mjs'

function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'material16-'))
  const path=join(dir,'dev.db')
  seed(path,{mats:12})
  const db=new DatabaseSync(path)
  const {run}=openDispatch(db,{now:()=>received})
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  async function send(model,extras,options={},plan=slot) {
    // Feed the old submission into the current BOM, safety and allocation checks.
    const {submit}=await legacyModule('disposition/online')
    const payload=await sample(model,plan,extras,options)
    db.exec('BEGIN IMMEDIATE')
    try {
      const result=await submit(db,payload,order=>run({...onlineCommand(order,plan),r02:true}),received)
      const current=run({action:'read',ref:result.reference})
      db.exec('COMMIT')
      return current
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return {run,send}
}
const quantities=o=>Object.fromEntries(o.lines.map(l=>[l.id,l.held]))
test('A04 · Eigenabsicherung auf Hartfläche erfordert unabhängige Prüfung und bleibt ohne Set',async t=>{
  const {run,send}=setup(t)
  const order=await send('P',[],{surface:'hartflaeche'})
  const {ref,version}=order
  assert.deepEqual(quantities(order),{P:1,bag:1,fan:1})
  assert.equal(order.safety.verified,false)
  const confirm={action:'confirm',key:'go',ref,version}
  assert.throws(()=>run(confirm),{code:'CONFLICT'})
  assert.throws(()=>run({action:'edit',key:'bad',ref,version,surface:'rasen',reason:'Umgehung'}))
  const verify={action:'verify',key:'check',ref,version,safety:true,site:'DEV',model:'P',reason:'DEV-Beleg'}
  assert.throws(()=>run({...verify,model:'M'}))
  const checked=run(verify)
  assert.equal(checked.safety.verified,true)
  const changed=run({action:'edit',key:'new',ref,version:checked.version,mats:6,reason:'S1'})
  assert.equal(changed.safety.verified,false)
  assert.throws(()=>run({...confirm,version:changed.version}),{code:'CONFLICT'})
  const again=run({...verify,key:'check2',version:changed.version})
  assert.equal(run({...confirm,version:again.version}).status,'booked')
})
test('GA-03 · Schallschutz als Einzelartikel und mit S1, Pool auch bei verschiedenen Burgen',async t=>{
  const {run,send}=setup(t)
  const first=await send('M',['schallschutz'])
  assert.deepEqual(quantities(first),{M:1,bag:1,fan:1,noise:1})
  const together=()=>send('C',['safety-set-1','schallschutz'],{},{...slot,delivery:true,collection:true})
  await assert.rejects(together(),{code:'CONFLICT'})
  assert.deepEqual(run({action:'list'}).map(o=>o.ref),[first.ref])
  run({action:'cancel',ref:first.ref,key:'free',version:1,reason:'Freigabe'})
  const second=await together()
  assert.deepEqual(quantities(second),{C:1,bag:1,fan:1,mat:6,vest:2,wind:1,noise:1})
  assert.deepEqual(second.bom.offers,['S1','noise'])
})
for (const model of ['M','P','C']) test(model+' · ungeklärter Ballast verhindert Teilbindung',async t=>{
  const {run,send}=setup(t)
  await assert.rejects(send(model,['safety-set-2'],{surface:'hartflaeche'}),{code:'BOM',message:/Bedarf ungeklärt/})
  assert.deepEqual(run({action:'list'}),[])
})
test('R02 · S1 alleine ersetzt keine Grundausstattung',t=>{
  const {run}=setup(t)
  const {ref,version}=run({action:'reserve',ref:'P',key:'start',model:'P',slot,mats:6,r02:true,reason:'DEV'})
  assert.throws(()=>run({ref,version,action:'confirm',key:'stop'}),{code:'CONFLICT'})
  const ready=run({ref,version,action:'edit',key:'kit',kit:true,reason:'Grundausstattung'})
  assert.equal(run({ref,version:ready.version,action:'confirm',key:'yes'}).status,'booked')
})
