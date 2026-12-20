import {packOrder} from './pack-order.mjs'
// HB-DEV-018. Each test owns a disposable MariaDB, independent of HB_DEV_SOCKET.
// Writers open their own connections. Observe actual SQL waits before acting.
import test from 'node:test'
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {dirname,join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {install,importFixture} from '../dev/innodb/migrate.mjs'
import {openInnoDesk} from '../dev/innodb/desk.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'

const web=async()=>({action:'online',payload:await sample('P',slot)})
const phone=shared=>({action:'reserve',ref:'TEL-18',key:'tel',slot,model:shared?'M':'P',
  ...shared && {kit:true,mats:5,reason:'Bedarf telefonisch geklärt'}})
const gate='SELECT version FROM hb_gate WHERE id=1 FOR UPDATE'
const calendarLock='SELECT * FROM local_calendar FOR UPDATE'
const tables=['lag_line','lag_reservation','events','batch_members','hb_gate','dis_blocks','dis_log','dis_keys','dis_orders',
  'business','local_calendar','local_reminders','local_mail','web_receipts','booking_objects']

async function snapshot(db){
  const state={}
  for(const name of tables) {
    const order=['lag_line','local_reminders','local_mail'].includes(name)?'1,2':'1'
    state[name]=(await db.query('SELECT * FROM '+name+' ORDER BY '+order))[0]
  }
  return state
}

function writer(socket,cmd,mode='regular',at=received) {
  const child=fork(import.meta.filename,['writer',socket,mode,String(at)],{
    execArgv:[],stdio:['ignore','inherit','inherit','ipc']})
  let result
  child.once('message',msg=>{result=msg})
  const done=once(child,'exit')
  child.send(cmd)
  return {
    child,done,
    async reply(){
      assert.deepEqual(await done,[0,null])
      assert.ok(result)
      return result
    }
  }
}

async function observe(db,writers,pattern){
  for(let i=0;i<500;i++){
    const [rows]=await db.query('SHOW FULL PROCESSLIST')
    if(rows.filter(row=>pattern.test(row.Info)).length===writers.length) return
    assert.ok(writers.every(w=>w.child.exitCode===null),'Schreiber vor Sperre beendet')
    await wait(20)
  }
  assert.fail('SQL-Sperre nicht beobachtet '+pattern)
}

async function locked(db,sql,fn){
  await db.beginTransaction()
  try {
    await db.query(sql)
    return await fn()
  } finally {await db.rollback()}
}

async function setup(t,mats=6){
  const server=await startLocal()
  const {socket}=server
  const children=[]
  let db
  t.after(async()=>{
    for(const {child} of children) if(child.exitCode===null && !child.signalCode) child.kill()
    await Promise.allSettled(children.map(w=>w.done))
    try {await db?.end()} finally {await server.close()}
  })
  db=await connection(socket)
  await install(db)
  const path=join(dirname(socket),'fixture.db')
  seed(path,{mats})
  await importFixture(db,path)
  function start(...args){
    const w=writer(socket,...args)
    children.push(w)
    return w
  }
  return {
    get db(){return db},
    initial:await snapshot(db),
    start,
    run:(...args)=>start(...args).reply(),
    async race(...commands){
      const writers=await locked(db,gate,async()=>{
        const group=commands.map(c=>start(c))
        await observe(db,group,/hb_gate.*FOR UPDATE/i)
        return group
      })
      return Promise.all(writers.map(w=>w.reply()))
    },
    async restart(){
      await db.end()
      await server.restart()
      db=await connection(socket)
    }
  }
}

function success(result) {
  assert.equal(result.ok,true,JSON.stringify(result))
  return result.order
}

async function reconcile(f,results) {
  const orders=results.map(success)
  const refs=orders.map(o=>o.ref).sort()
  const view=await f.run({action:'calendar',from:slot.pack,to:slot.ready})
  assert.deepEqual(view.orders.map(o=>o.ref).sort(),refs)
  const state=await snapshot(f.db)
  for(const table of ['events','batch_members','hb_gate','dis_blocks'])
    assert.deepEqual(state[table],f.initial[table],table)
  for(const table of ['dis_log','dis_orders','business','local_calendar'])
    assert.deepEqual(state[table].map(r=>String(r.ref)).sort(),refs,table)
  assert.equal(state.dis_keys.length,refs.length)
  const online=results.find(r=>r.receipt)
  const tel=refs.filter(ref=>ref==='TEL-18')
  for(const table of ['local_mail','local_reminders'])
    assert.deepEqual(state[table].map(r=>String(r.ref)),tel,table)
  for(const o of orders){
    const row=name=>state[name].find(r=>String(r.ref)===o.ref)
    const body=name=>JSON.parse(row(name).body)
    assert.equal(o.status,'held')
    assert.equal(o.version,1)
    assert.equal(o.originalClock.receivedAt,received)
    assert.equal(o.dueAt,received+72*3600000)
    const {lines,...header}=JSON.parse(row('dis_log').after)
    assert.deepEqual(header,body('dis_orders'))
    const reservation=row('lag_reservation')
    assert.equal(String(reservation.model),o.model)
    assert.equal(reservation.enabled,1)
    assert.deepEqual(state.lag_line.filter(l=>String(l.ref)===o.ref).sort((a,b)=>a.idx-b.idx)
      .map(l=>[String(l.article),String(l.part),l.held,l.issued,l.returned,l.checked,l.cleared]),
      lines.map(l=>[l.id,l.part,l.held,l.issued,l.returned,l.checked,l.cleared]))
    assert.equal(JSON.parse(row('dis_log').before),null)
    for(const record of [body('business'),body('local_calendar'),view.orders.find(v=>v.ref===o.ref)])
      for(const field of ['ref','source','version','slot','model','status','dueAt','pendingPlan'])
        assert.deepEqual(record[field],o[field],field)
    assert.deepEqual(body('business').items.map(i=>[i.part,i.held]),o.lines.map(i=>[i.part,i.held]))
    if(o.ref==='TEL-18'){
      assert.equal(body('local_mail').action,'reserve')
      assert.deepEqual(body('local_reminders'),{ref:o.ref,kind:'entry',to:'operator',at:received})
    }
  }
  assert.equal(state.web_receipts.length,online?1:0)
  if(!online) return assert.deepEqual(state.booking_objects,[])
  const {order,receipt}=online
  assert.equal(order.slot,null)
  assert.equal(order.pendingPlan,true)
  assert.equal(receipt.reference,order.ref)
  assert.deepEqual(JSON.parse(state.web_receipts[0].body),receipt)
  const objects=Object.fromEntries(state.booking_objects
    .filter(r=>['test/orders/','test/holds/','dev/'].some(k=>String(r.object_key).startsWith(k)))
    .map(r=>[String(r.object_key),JSON.parse(r.body)]))
  const keys=prefix=>Object.keys(objects).filter(k=>k.startsWith(prefix))
  assert.equal(keys('test/orders/').length,1)
  const saved=objects[keys('test/orders/')[0]]
  assert.equal(saved.reference,order.ref)
  assert.deepEqual(saved.review.clock,order.originalClock)
  assert.deepEqual(saved.disposition,JSON.parse(state.business.find(r=>String(r.ref)===order.ref).body))
  assert.deepEqual(objects['test/holds/partyburg'].entries.map(e=>e.reference),[order.ref])
  assert.equal(objects['dev/calendar/'+order.ref].version,1)
  assert.equal(keys('dev/mail/'+order.ref).length,2)
  const reminders=keys('dev/reminder/'+order.ref+'/')
  assert.equal(reminders.length,1)
  assert.deepEqual(objects[reminders[0]],{at:received,kind:'entry'})
  assert.equal(keys('dev/').length,4)
}

if(process.argv[2]==='writer'){
  const [socket,mode,at]=process.argv.slice(3)
  const [command]=await once(process,'message')
  const desk=await openInnoDesk({socket,now:()=>Number(at),lockTimeout:mode==='timeout'?1:15,
    rights:['read','plan','handover','inspect','stock']})
  const result=await desk.run(command)
  if(mode==='drop') process.exit(result.ok?73:74)
  await desk.close()
  process.send(result,()=>process.disconnect())
} else {
  for(const shared of [false,true]) test('HB18 · Online und Telefon · '+(shared?'knappe Matten':'gleiche Burg'),async t=>{
    const f=await setup(t)
    const cmds=[await web(),phone(shared)]
    for(const cmd of cmds) success(await f.run({...cmd,preview:true}))
    assert.deepEqual(await snapshot(f.db),f.initial)
    const results=await f.race(...cmds)
    const i=results.findIndex(r=>r.ok)
    assert.ok(i>=0)
    assert.equal(results[1-i].code,'CONFLICT')
    if(shared) assert.equal(results[i].order.mat.held,i===0?6:5)
    await reconcile(f,[results[i]])
  })

  test('HB18 · beide Aufträge bei elf Matten und zwei Gebläsen',async t=>{
    const f=await setup(t,11)
    const results=await f.race(await web(),phone(true))
    await reconcile(f,results)
    assert.deepEqual(results.map(r=>r.order.fan).sort(),['fan-1','fan-2'])
    assert.equal(results.reduce((n,r)=>n+r.order.mat.held,0),11)
  })

  test('HB18 · Doppelklick, konkurrierende Planung und unveränderte Wiederholung',async t=>{
    const f=await setup(t),cmd=await web()
    const [a,b]=await f.race(cmd,cmd)
    assert.deepEqual(success(a),success(b))
    await reconcile(f,[a])
    const plans=['plan-a','plan-b'].map(key=>({action:'plan',ref:a.order.ref,key,version:1,slot,reason:'DEV-Test'}))
    const result=await f.race(...plans)
    const index=result.findIndex(r=>r.ok)
    assert.ok(index>=0,JSON.stringify(result))
    assert.equal(result[1-index].code,'VERSION')
    const state=await snapshot(f.db)
    assert.equal(state.dis_log.length,2)
    assert.equal(state.local_mail.length,1)
    assert.equal(state.business[0].version,2)
    assert.equal(state.local_calendar[0].version,2)
    assert.deepEqual(success(await f.run(plans[index])),result[index].order)
    assert.deepEqual(await snapshot(f.db),state)
  })

  test('HB18 · Antwortverlust nach Commit, MariaDB-Neustart und abweichender Schlüsselinhalt',async t=>{
    const f=await setup(t),cmd=await web()
    assert.deepEqual(await f.start(cmd,'drop').done,[73,null])
    const state=await snapshot(f.db)
    assert.equal(state.dis_orders.length,1)
    await f.restart()
    assert.deepEqual(await snapshot(f.db),state)
    await reconcile(f,[await f.run(cmd)])
    cmd.payload.values.firstName='Geändert'
    assert.equal((await f.run(cmd)).code,'KEY')
    assert.deepEqual(await snapshot(f.db),state)
  })

  for(const mode of ['deadlock','abort']) test('HB18 · '+mode+' beim Schreiben des Kalenders',async t=>{
    const f=await setup(t),cmd=await web()
    const counter=async()=>{
      const sql=process.env.HB_MYSQL_BASE
        ? "SELECT SUM_ERROR_RAISED AS n FROM performance_schema.events_errors_summary_global_by_error WHERE ERROR_NAME='ER_LOCK_DEADLOCK'"
        : "SHOW GLOBAL STATUS LIKE 'Innodb_deadlocks'"
      const [[row]]=await f.db.query(sql)
      return Number(row.n??row.Value)
    }
    const before=await counter()
    await locked(f.db,calendarLock,async()=>{
      // Make this transaction heavier so InnoDB chooses the service as victim.
      if(mode==='deadlock') {
        // The extra FK locks make the relational writer heavier than v1.
        // Add isolated rollback-only rows without touching inventory or audit.
        for(let i=0;i<256;i++)
          await f.db.execute("INSERT INTO dis_blocks VALUES (?,?)",['probe-'+i,'{}'])
      }
      const writer=f.start(cmd)
      await observe(f.db,[writer],/INSERT.*local_calendar/i)
      if(mode==='abort'){
        writer.child.kill('SIGKILL')
        assert.deepEqual(await writer.done,[null,'SIGKILL'])
      } else {
        await f.db.query(gate)
        assert.equal((await writer.reply()).code,'BUSY')
      }
    })
    await locked(f.db,gate,async()=>{})
    assert.equal(await counter(),before+Number(mode==='deadlock'))
    assert.deepEqual(await snapshot(f.db),f.initial)
    await reconcile(f,[await f.run(cmd)])
  })

  test('HB18 · echter Lock-Timeout bei Rücknahme, Journal und Folgeaufträge genau einmal',async t=>{
    const f=await setup(t)
    const {ref}=success(await f.run(await web()))
    success(await f.run({action:'plan',ref,slot,key:'plan',reason:'DEV-Test',version:1}))
    success(await f.run({action:'confirm',ref,key:'confirm',version:2}))
    const {version,positionIds}=await packOrder(input=>f.run(input,'regular',slot.start),ref)
    success(await f.run({action:'issue',ref,key:'issue',version,positionIds},'regular',slot.start))
    const state=await snapshot(f.db)
    const cmd={action:'return',ref,key:'return',positionIds,version:version+1}
    await locked(f.db,calendarLock,async()=>{
      const writer=f.start(cmd,'timeout',slot.end)
      await observe(f.db,[writer],/INSERT.*local_calendar/i)
      assert.equal((await writer.reply()).code,'BUSY')
    })
    assert.deepEqual(await snapshot(f.db),state)
    const order=success(await f.run(cmd,'regular',slot.end))
    assert.ok(order.lines.every(l=>l.issued===l.returned))
    const after=await snapshot(f.db)
    assert.equal(after.dis_log.length,version+2)
    assert.equal(after.business[0].version,version+2)
    assert.equal(after.local_calendar[0].version,version+2)
    assert.deepEqual(after.events.slice(state.events.length).map(e=>JSON.parse(e.body).kind),['hireUse','hireUse'])
    assert.deepEqual(success(await f.run(cmd,'regular',slot.end)),order)
    assert.deepEqual(await snapshot(f.db),after)
  })
}
