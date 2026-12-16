// HB-DEV-016 · run after build:booking. Each case gets one new DEV database.
// The browser fixture is deliberately not involved. The packaged Worker
// handles the online request, including the price and idempotency checks.
import test from 'node:test'
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {openDesk} from '../dev/disposition/desk.mjs'
import {sample} from '../dev/disposition/online.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'

const options={actor:'dev',rights:['read','plan','handover','inspect','stock'],now:()=>received}
const calendar={action:'calendar',from:slot.pack,to:slot.ready}
const online=async()=>({action:'online',payload:await sample('P',slot),slot})
const phone=shared=>({action:'reserve',ref:'TEL-16',key:'phone',model:shared?'M':'P',slot,
  ...shared && {kit:true,mats:5,reason:'Telefonische Anfrage'}})

function setup(t,mats=6) {
  const dir=mkdtempSync(join(tmpdir(),'hb16-race-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'dev.db')
  seed(path,{mats})
  function query(read){
    const db=new DatabaseSync(path)
    try {return read(db)} finally {db.close()}
  }
  async function run(cmd) {
    const desk=openDesk(path,options)
    try {return await desk.run(cmd)} finally {desk.close()}
  }
  const journal=()=>query(db=>db.prepare('SELECT * FROM events ORDER BY seq').all())
  const before=journal()
  const checkJournal=()=>assert.deepEqual(journal(),before)
  return {path,run,query,checkJournal}
}

// Children signal readiness after opening their own connections. A third
// connection holds the writer lock while both competitors start their calls.
async function compete(path,commands) {
  const lock=new DatabaseSync(path)
  const children=commands.map(()=>fork(import.meta.filename,['writer',path],{
    execArgv:[],stdio:['ignore','inherit','inherit','ipc'],timeout:30000}))
  const exits=children.map(child=>once(child,'exit'))
  const receive=()=>Promise.all(children.map(async (child,i)=>{
    const [msg]=await Promise.race([once(child,'message'),exits[i].then(status=>{
      throw Error('Process ended before reply '+JSON.stringify(status))
    })])
    return msg
  }))
  try {
    assert.deepEqual(await receive(),['ready','ready'])
    lock.exec('BEGIN IMMEDIATE')
    const starts=receive()
    children.forEach((child,i)=>child.send(commands[i]))
    assert.deepEqual(await starts,['start','start'])
    const results=receive()
    children.forEach(child=>child.send('go'))
    lock.exec('COMMIT')
    const responses=await results
    children.forEach(child=>child.send('done'))
    for(const exit of await Promise.all(exits)) assert.deepEqual(exit,[0,null])
    return responses
  } finally {
    lock.close()
    for(const child of children) if (child.connected) child.kill()
    await Promise.all(exits)
  }
}

function assertEmpty(db) {
  for (const table of ['dis_orders','dis_log','dis_keys','booking_objects','web_receipts',
    'business','local_calendar','local_mail','local_reminders'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0,table)
}

async function onlyWinner(f,winner,web) {
  assert.equal(winner.ok,true,JSON.stringify(winner))
  const {orders}=await f.run(calendar)
  assert.deepEqual(orders.map(o=>o.ref),[winner.order.ref])
  assert.equal(orders[0].status,'held')
  assert.equal(orders[0].version,1)
  if (web) assert.equal(winner.receipt.reference,winner.order.ref)
  else assert.equal(winner.order.ref,'TEL-16')
  f.query(db=>{
    const refs=table=>db.prepare('SELECT ref FROM '+table).all().map(row=>row.ref)
    for (const table of ['dis_orders','dis_log']) assert.deepEqual(refs(table),[winner.order.ref])
    for(const table of ['business','local_calendar']) {
      const records=db.prepare('SELECT body FROM '+table).all()
      assert.equal(records.length,1,table)
      const record=JSON.parse(records[0].body)
      for(const field of ['ref','source','version','slot','status','model','dueAt'])
        assert.deepEqual(record[field],winner.order[field],field)
      if(table==='business') assert.deepEqual(record.items.map(i=>[i.part,i.held]),
        winner.order.lines.map(i=>[i.part,i.held]))
    }
    // The operator's entry reminder goes to the calendar. The original
    // receipt already covers the notification (worker/review-clock.js).
    for(const table of ['local_mail','local_reminders'])
      assert.deepEqual(refs(table),web?[]:[winner.order.ref])
    if(!web) {
      const mail=JSON.parse(db.prepare('SELECT body FROM local_mail').get().body)
      assert.equal(mail.action,'reserve')
      assert.equal(mail.version,1)
      const reminder=JSON.parse(db.prepare('SELECT body FROM local_reminders').get().body)
      assert.deepEqual(reminder,{ref:winner.order.ref,kind:'entry',to:'operator',at:received})
    }
    assert.equal(db.prepare('SELECT count(*) n FROM web_receipts').get().n,web?1:0)
    const keys=db.prepare('SELECT object_key FROM booking_objects').all().map(r=>r.object_key)
    if(!web) assert.deepEqual(keys,[])
    const onlineOrders=keys.filter(k=>k.startsWith('test/orders/'))
    assert.equal(onlineOrders.length,web?1:0)
    if(web) {
      const row=db.prepare('SELECT body FROM booking_objects WHERE object_key=?').get(onlineOrders[0])
      assert.equal(JSON.parse(row.body).reference,winner.order.ref)
      assert.ok(keys.includes('dev/calendar/'+winner.order.ref))
      assert.equal(keys.filter(k=>k.startsWith('dev/mail/'+winner.order.ref)).length,2)
      const reminders=keys.filter(k=>k.startsWith('dev/reminder/'+winner.order.ref+'/'))
      assert.equal(reminders.length,1)
      const reminder=db.prepare('SELECT body FROM booking_objects WHERE object_key=?').get(reminders[0])
      assert.deepEqual(JSON.parse(reminder.body),{at:received,kind:'entry'})
    }
  })
  f.checkJournal()
}

if(process.argv[2]==='writer') {
  const desk=openDesk(process.argv[3],options)
  process.once('message',async cmd=>{
    const pending=desk.run(cmd)
    if (process.argv[4]!=='drop') {
      // Let the queued writer try BEGIN IMMEDIATE before releasing the barrier.
      await Promise.resolve()
      const go=once(process,'message')
      process.send('start')
      await go
    }
    const result=await pending
    if(process.argv[4]==='drop') process.exit(result.ok?73:74)
    desk.close()
    process.once('message',()=>process.disconnect())
    process.send(result)
  })
  process.send('ready')
} else {
  for (const shared of [false,true]) for (const first of ['web','phone','both']) {
    test('HB16 · '+(shared?'P und M, gemeinsamer Mattenbestand':'dieselbe Partyburg')+' · '+first,async t=>{
      const f=setup(t)
      const commands=[await online(),phone(shared)]
      for(const cmd of commands) {
        const preview=await f.run({...cmd,preview:true})
        assert.equal(preview.ok,true,JSON.stringify(preview))
        assert.deepEqual((await f.run(calendar)).orders,[])
        f.query(assertEmpty)
      }
      const result=[]
      if(first==='both') result.push(...await compete(f.path,commands))
      else for(const i of first==='web'?[0,1]:[1,0]) result[i]=await f.run(commands[i])
      const index=result.findIndex(r=>r.ok)
      assert.ok(index>=0,JSON.stringify(result))
      if (first!=='both') assert.equal(index,first==='web'?0:1)
      assert.equal(result[1-index].ok,false)
      assert.equal(result[1-index].code,'CONFLICT',JSON.stringify(result[1-index]))
      if(shared) {
        assert.equal(result[index].order.mat.held,index===0?6:5)
        assert.equal(result[index].order.mat.free,index===0?0:1)
      }
      await onlyWinner(f,result[index],index===0)
    })
  }

  test('HB16 · positive Gegenprobe mit elf Matten und zwei verschiedenen Gebläsen',async t=>{
    const f=setup(t,11)
    const results=await compete(f.path,[await online(),phone(true)])
    assert.ok(results.every(r=>r.ok),JSON.stringify(results))
    const {orders}=await f.run(calendar)
    assert.equal(orders.length,2)
    assert.equal(orders.reduce((sum,o)=>sum+o.mat.held,0),11)
    assert.deepEqual(orders.map(o=>o.fan).sort(),['fan-1','fan-2'])
    f.checkJournal()
  })

  test('HB16 · gleichzeitiger Online-Doppelklick speichert genau einen Auftrag',async t=>{
    const f=setup(t),cmd=await online()
    const [a,b]=await compete(f.path,[cmd,cmd])
    assert.equal(b.ok,true,JSON.stringify(b))
    await onlyWinner(f,a,true)
    assert.equal(a.order.ref,b.order.ref)
  })

  test('HB16 · zwei Bearbeiter ändern Stand 1 gleichzeitig, nur eine Änderung erhält Stand 2',async t=>{
    const f=setup(t)
    const {order}=await f.run(phone(false))
    const edits=[4,5].map(mats=>({action:'edit',ref:order.ref,version:order.version,key:'edit-'+mats,
      mats,kit:true,reason:'Mattenbedarf telefonisch geklärt'}))
    const results=await compete(f.path,edits)
    const index=results.findIndex(r=>r.ok)
    assert.ok(index>=0,JSON.stringify(results))
    assert.equal(results[1-index].code,'VERSION')
    const repeat=await f.run(edits[index])
    assert.deepEqual(repeat.order,results[index].order)
    const [persisted]=(await f.run(calendar)).orders
    assert.equal(persisted.version,2)
    assert.equal(persisted.mat.held,edits[index].mats)
    assert.equal(persisted.mat.free,6-edits[index].mats)
    assert.equal((await f.run({action:'history',ref:order.ref})).history.length,2)
    f.checkJournal()
  })

  test('HB16 · Antwortverlust unmittelbar nach Commit und Neustart',async t=>{
    const f=setup(t),cmd=await online()
    const child=fork(import.meta.filename,['writer',f.path,'drop'],{
      execArgv:[],stdio:['ignore','inherit','inherit','ipc'],timeout:30000})
    const done=once(child,'exit')
    assert.equal((await once(child,'message'))[0],'ready')
    child.send(cmd)
    assert.deepEqual(await done,[73,null])
    const [persisted]=(await f.run(calendar)).orders
    const repeated=await f.run(cmd)
    await onlyWinner(f,repeated,true)
    assert.equal(repeated.order.ref,persisted.ref)
  })

  test('HB16 · SQLite-Abbruch der Onlinebindung hinterlässt weder Vormerkung noch Kundenauftrag',async t=>{
    const f=setup(t),cmd=await online()
    assert.deepEqual((await f.run(calendar)).orders,[])
    f.query(db=>db.exec("CREATE TRIGGER refuse AFTER INSERT ON local_calendar BEGIN SELECT RAISE(ABORT,'HB16 probe'); END"))
    assert.equal((await f.run(cmd)).ok,false)
    f.query(db=>{
      assertEmpty(db)
      db.exec('DROP TRIGGER refuse')
    })
    f.checkJournal()
    await onlyWinner(f,await f.run(cmd),true)
  })
}
