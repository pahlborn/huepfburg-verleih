// #66 · EP-03 R01 · targeted synthetic faults for the #62 read after plan/confirm.
// Run on the unchanged shared source tree by invoking this file from its root.
import {createRequire} from 'node:module'
import {join,dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

const mod=name=>import(pathToFileURL(join(process.cwd(),'dev',name+'.mjs')))
const {startLocal,connection}=await mod('innodb/local')
const {install,importFixture}=await mod('innodb/migrate')
const {openInnoDesk}=await mod('innodb/desk')
const {seed,slot,received}=await mod('disposition/examples')
const {sample}=await mod('disposition/online')
const mysql=createRequire(join(process.env.HB_DEV_PACKAGE,'app.js'))('mysql2/promise')

test('Partyburg · plan/confirm response lost, read interrupted or blocked, independent reconciliation',async t=>{
  const server=await startLocal()
  t.after(()=>server.close())
  const {socket}=server
  const path=join(dirname(socket),'fixture.db')
  seed(path,{mats:12})
  const observer=await connection(socket)
  t.after(()=>observer.destroy())
  await install(observer)
  await importFixture(observer,path)
  const desk=await openInnoDesk({socket,now:()=>received})
  t.after(()=>desk.close())
  const delivery={...slot,delivery:true,collection:true,end:slot.end-7200000}
  const payload=await sample('P',delivery)
  payload.wish={start:'09:00',party:'10:00',end:'17:00'}
  const {order:{ref}}=await desk.run({action:'online',payload})
  const read={action:'read',ref}
  const snapshot=async()=>{
    const result={}
    for(const table of ['business','local_calendar','local_reminders','local_mail','dis_orders',
      'dis_log','dis_keys','events','web_receipts','booking_objects']){
      result[table]=(await observer.query('SELECT * FROM '+table+' ORDER BY 1,2'))[0]
    }
    return result
  }
  const original=mysql.createConnection
  t.after(()=>{mysql.createConnection=original})
  let fault
  mysql.createConnection=async(...args)=>{
    const db=await original(...args)
    if(fault==='drop-ack'){
      const commit=db.commit.bind(db)
      db.commit=async()=>{
        await commit()
        db.destroy()
        throw Error('Simulated lost commit acknowledgement')
      }
    }
    if(fault==='drop-read'){
      const execute=db.execute.bind(db)
      db.execute=async(...params)=>{
        db.destroy()
        return execute(...params)
      }
    }
    return db
  }
  for(const [action,version,status] of [['plan',1,'held'],['confirm',2,'booked']]){
    const cmd={action,version,ref,key:action,...action==='plan'&&{slot:delivery,reason:'DEV'}}
    fault='drop-ack'
    assert.equal((await desk.run(cmd)).code,'UNKNOWN')
    const after=await snapshot()
    assert.equal(after.dis_log.length,version+1)
    assert.equal(after.local_mail.length,version)
    for(const table of ['business','local_calendar','dis_orders']){
      const row=JSON.parse(after[table][0].body)
      assert.deepEqual([row.ref,row.version,row.status],[ref,version+1,status])
    }
    fault='drop-read'
    assert.equal((await desk.run(read)).code,'STORAGE')
    fault=null
    const saved=await desk.run(cmd)
    assert.equal(saved.order.status,status)
    assert.deepEqual((await desk.run(read)).order,saved.order)
    assert.deepEqual(await snapshot(),after)
    if(action==='confirm'){
      await observer.beginTransaction()
      await observer.query('SELECT version FROM hb_gate WHERE id=1 FOR UPDATE')
      try {
        const began=performance.now()
        const timed=await desk.run(read)
        assert.equal(timed.code,'BUSY')
        t.diagnostic('Blocked read returned BUSY in '+Math.round(performance.now()-began)+' ms')
      } finally {await observer.rollback()}
      await observer.beginTransaction()
      await observer.query('SELECT version FROM hb_gate WHERE id=1 FOR UPDATE')
      const readers=Array.from({length:6},()=>desk.run(read))
      try {
        for(let i=0;;i++){
          const [rows]=await observer.query('SHOW FULL PROCESSLIST')
          if(rows.filter(row=>row.Info?.includes('FROM hb_gate WHERE id=1 FOR UPDATE')).length===6)break
          assert.ok(i<90,'Six simultaneous readers did not reach the lock')
          await wait(10)
        }
      } finally {await observer.rollback()}
      for(const row of await Promise.all(readers))assert.deepEqual(row.order,saved.order)
      assert.deepEqual(await snapshot(),after)
    }
  }
})
