// #62 R1. Inject only in this test process, with real local InnoDB for all SQL.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {join,dirname} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {openInnoDesk} from '../dev/innodb/desk.mjs'
import {install,importFixture} from '../dev/innodb/migrate.mjs'
import {seed,slot,received} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'

const mysql=createRequire(join(process.env.HB_DEV_PACKAGE,'app.js'))('mysql2/promise')
const original=mysql.createConnection
const timeout=(syscall='connect')=>Object.assign(Error('connect ETIMEDOUT'),{code:'ETIMEDOUT',syscall})

test('R1 · Start erholt sich einmal, zweiter Verbindungsfehler bleibt sichtbar',async t=>{
  let faults=1
  const mock=t.mock.method(mysql,'createConnection',opts=>{
    if(faults>0) {faults--;throw timeout()}
    return original(opts)
  })
  const instance=await startLocal()
  try {
    assert.equal(faults,0)
    mock.mock.resetCalls()
    faults=2
    await assert.rejects(instance.restart(),{code:'STORAGE'})
    assert.equal(mock.mock.callCount(),2)
  } finally {await instance.close()}
})

test('R1 · nur Leseverbindung, gemeinsames Budget, keine Wiederholung von SQL oder Schreiben',async t=>{
  const instance=await startLocal()
  const {socket}=instance
  t.after(()=>instance.close())
  const db=await connection(socket)
  t.after(()=>db.destroy())
  const path=join(dirname(socket),'initial.db')
  seed(path,{mats:12})
  await install(db)
  await importFixture(db,path)
  const desk=await openInnoDesk({socket,now:()=>received})
  t.after(()=>desk.close())
  const {order:{ref}}=await desk.run({action:'online',payload:await sample('P',slot)})
  const read={action:'read',ref}
  const plan={action:'plan',ref,key:'plan1',version:1,slot,reason:'DEV'}
  let mode
  const calls=[]
  let begins=0
  t.mock.method(mysql,'createConnection',async opts=>{
    calls.push(opts.connectTimeout)
    if(mode==='retry' && calls.length===1){await wait(50);throw timeout()}
    if(mode==='spent'){await wait(3010);throw timeout()}
    if(mode==='double') throw timeout()
    if(mode==='other') throw timeout('read')
    const c=await original(opts)
    const begin=c.beginTransaction.bind(c)
    c.beginTransaction=async()=>{begins++;return begin()}
    if(mode==='isolation') c.query=async()=>{throw timeout()}
    if(mode==='lost') {
      const commit=c.commit.bind(c)
      c.commit=async()=>{await commit();throw timeout()}
    }
    return c
  })
  async function run(fault,cmd,attempts,started,code){
    calls.length=0
    begins=0
    mode=fault
    const result=await desk.run(cmd)
    assert.equal(result.code,code,result.message)
    assert.equal(calls.length,attempts)
    assert.equal(begins,started)
    if(code) assert.equal(result.ref,ref)
    return result
  }
  assert.equal((await run('retry',read,2,1)).order.version,1)
  assert.ok(calls[0]<=1500 && calls[1]>0 && calls[1]<2970)
  assert.match((await run('double',read,2,0,'STORAGE')).message,/erneut lesen/)
  const mutable={...read}
  const pending=desk.run(mutable)
  mutable.ref='changed-after-submit'
  assert.equal((await pending).ref,ref)
  for(const mode of ['spent','other','isolation']) await run(mode,read,1,0,'STORAGE')
  for(const cmd of [plan,{...plan,preview:true}]) await run('double',cmd,1,0,'STORAGE')
  await run('lost',plan,1,1,'UNKNOWN')
  await run('double',read,2,0,'STORAGE')
  const saved=await run('retry',read,2,1)
  assert.equal(saved.order.version,2)
  assert.equal(saved.order.ref,ref)
  assert.deepEqual((await run(null,plan,1,1)).order,saved.order)
  assert.equal((await desk.run({action:'history',ref})).history.length,2)
  assert.equal((await db.query('SELECT * FROM local_mail'))[0].length,1)
})
