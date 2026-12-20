import {packOrder} from './pack-order.mjs'
// HB-DEV-022 · isolated InnoDB only. No inherited socket, DSN or real customer.
import test from 'node:test'
import assert from 'node:assert/strict'
import {dirname,join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {readFileSync} from 'node:fs'
import {upgrade22} from '../dev/innodb/upgrade22.mjs'
import {importFixture} from '../dev/innodb/migrate.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'
import {generateKeyPairSync} from 'node:crypto'
import {bookingStore} from '../deploy/netcup/storage.cjs'
import {openPersistent} from '../dev/innodb/persistent.mjs'
import site from '../dist/server/index.js'

const tables=['events','batch_members','dis_orders','dis_blocks','dis_keys','dis_log',
  'business','local_calendar','local_reminders','local_mail','web_receipts','booking_objects']

async function snapshot(db) {
  const data={}
  for(const name of tables) data[name]=(await db.query('SELECT * FROM '+name+' ORDER BY 1,2'))[0]
  return data
}

// Only the account's own threads on the isolated disposable server are visible.
async function blocked(db,expression,count) {
  const deadline=performance.now()+8000
  while(performance.now()<deadline) {
    const [rows]=await db.query('SHOW FULL PROCESSLIST')
    const waiting=rows.filter(r=>expression.test(r.Info))
    if(waiting.length===count) return waiting.map(r=>r.Id)
    await wait(15)
  }
  assert.fail('SQL-Sperre nicht beobachtet: '+expression)
}

async function race(db,first,second) {
  await db.beginTransaction()
  let pending
  try {
    await db.query('SELECT version FROM hb_gate WHERE id=1 FOR UPDATE')
    pending=Promise.all([first(),second()])
    await blocked(db,/hb_gate.*FOR UPDATE/i,2)
  } finally {await db.rollback()}
  return pending
}

function success(result) {
  assert.equal(result.ok,true,result.code+' '+result.message)
  return result
}

async function setup(t) {
  const server=await startLocal(),{socket}=server
  let db,at=received
  const desks=[]
  t.after(async()=>{
    try {
      await Promise.all(desks.map(d=>d.close()))
      db?.destroy()
    } finally {await server.close()}
  })
  db=await connection(socket)
  t.diagnostic((await db.query('SELECT VERSION() AS version'))[0][0].version)
  await db.query(readFileSync(new URL('../deploy/netcup/schema.sql',import.meta.url),'utf8'))
  await upgrade22(db,{database:'hb_dev18'})
  const path=join(dirname(socket),'source.db')
  seed(path,{mats:6})
  await importFixture(db,path)
  async function open(){
    const d=await openAdapter(socket,()=>at)
    desks.push(d)
    return d
  }
  return {open,monitor:()=>connection(socket),get db(){return db},time:value=>{at=value},async restart(){
    await Promise.all(desks.splice(0).map(d=>d.close()))
    await db.end()
    await server.restart()
    db=await connection(socket)
    return open()
  }}
}

async function openAdapter(socket,now) {
  const service=await openPersistent({connect:()=>connection(socket),now})
  const desk=await service.desk({actor:'sentinel',rights:['read','plan','handover','inspect','stock']})
  return {run:cmd=>desk.run(cmd),stock:cmd=>desk.stock(cmd),
    beforeReservation:(...args)=>service.beforeReservation(...args),
    releaseReservation:(...args)=>service.releaseReservation(...args),
    async close(){await desk.close();await service.close()}}
}

const origin='https://sentinel.invalid'
const account=JSON.stringify({client_email:'sentinel@example.invalid',private_key:
  generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'})})

// Replace only external transports. Request validation, storage CAS, application
// adapter and the entire order path are exercised by the built booking Worker.
function customer(t,f,{loseCalendarReply=false}={}) {
  t.mock.timers.enable({apis:['Date'],now:received})
  const events=[],payments=[],calls=[],mails=[],faults={}
  t.mock.method(globalThis,'fetch',async (target,init={})=>{
    const url=new URL(target)
    if(url.href==='https://oauth2.googleapis.com/token') return Response.json({access_token:'dummy',expires_in:3600})
    if(url.origin==='https://www.googleapis.com'){
      if(init.method==='POST') {
        const event={...JSON.parse(init.body),etag:'v1'}
        events.push(event)
        if(loseCalendarReply) {
          loseCalendarReply=false
          throw Error('Simulierter Antwortverlust nach Kalendereintrag')
        }
        return Response.json(event)
      }
      const event=events.find(e=>url.pathname.endsWith('/'+e.id))
      if(event) {
        if(init.method==='DELETE') {
          assert.equal(new Headers(init.headers).get('If-Match'),event.etag)
          events.splice(events.indexOf(event),1)
          return new Response(null,{status:204})
        }
        return Response.json(event)
      }
      if(faults.calendarRead) return new Response(null,{status:503})
      return Response.json({accessRole:'writer',items:faults.stale?[]:events})
    }
    if(url.href==='https://api.mollie.com/v2/payments' && init.method==='POST'){
      const body=JSON.parse(init.body)
      payments.push(body)
      return Response.json({...body,id:'tr_test22',mode:'test',status:'open',_links:{checkout:{href:origin+'/checkout'}}})
    }
    if(url.href==='https://api.mollie.com/v2/payments/tr_test22' && payments.length===1)
      return Response.json({...payments[0],id:'tr_test22',mode:'test',status:'canceled'})
    throw Error('Unerwarteter externer Dienst')
  })
  function environment(adapter) {
    return {GOOGLE_TEST_CALENDAR_ID:'synthetic-only@group.calendar.google.com',
      GOOGLE_CALENDAR_SERVICE_ACCOUNT:account,PUBLIC_ORIGIN:origin,ORDER_RECIPIENT:'team@example.invalid',
      MOLLIE_TEST_KEY:'test_dummy',BUCKET:bookingStore(f.db),sendBookingMail:async id=>{mails.push(id);return 'angenommen'},
      releaseReservation:adapter.releaseReservation,
      beforeReservation:async(...args)=>{
        const result=await adapter.beforeReservation(...args)
        calls.push(result)
        return result
      }}
  }
  async function webhook(adapter) {
    return site.fetch(new Request(origin+'/api/mollie/webhook',{
      method:'POST',body:new URLSearchParams({id:'tr_test22'})
    }),environment(adapter))
  }
  async function book(adapter,payload) {
    const response=await site.fetch(new Request(origin+'/api/bestellen',{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)
    }),environment(adapter))
    return {status:response.status,body:await response.json()}
  }
  return {events,payments,calls,book,webhook,mails,faults}
}

const phone={action:'reserve',ref:'P22',model:'P',slot,key:'phone22',kit:true,mats:6,reason:'TEST'}
const stock=(d,from=slot.pack,to=slot.ready)=>d.stock({action:'read',scenario:{from,to}})

test('22 · Zwei Instanzen konkurrieren nachweislich um die letzte Partyburg',async t=>{
  const f=await setup(t),a=await f.open(),b=await f.open()
  const results=await race(f.db,()=>a.run(phone),()=>b.run({...phone,key:'other',ref:'OTHER'}))
  assert.equal(results.filter(r=>r.ok).length,1)
  assert.equal(results.find(r=>!r.ok).code,'CONFLICT')
  const saved=await snapshot(f.db)
  for(const name of ['dis_orders','business','local_calendar','dis_log','dis_keys'])
    assert.equal(saved[name].length,1,name)
  const {summary}=await stock(b)
  assert.equal(summary.P.free,0)
  assert.equal(summary.mat.free,0)
})

test('22 · Verbindungsabbruch während der Projektion lässt keinen Teilstand zurück',async t=>{
  const f=await setup(t),a=await f.open(),db=f.db
  const prior=await snapshot(db)
  await db.beginTransaction()
  try {
    await db.query('SELECT * FROM local_calendar FOR UPDATE')
    const result=a.run(phone)
    const [id]=await blocked(db,/INSERT.*local_calendar/i,1)
    assert.ok(Number.isSafeInteger(id))
    await db.query('KILL CONNECTION '+id)
    assert.equal((await result).ok,false)
  } finally {await db.rollback()}
  const b=await f.restart()
  assert.deepEqual(await snapshot(f.db),prior)
  success(await b.run(phone))
  assert.equal((await snapshot(f.db)).dis_orders.length,1)
})

test('22 · Ausgabe, Rückgabe und Freigabe mit dauerhaftem Journal und Neustart',async t=>{
  const f=await setup(t),a=await f.open()
  success(await a.run(phone))
  success(await a.run({action:'confirm',ref:phone.ref,key:'confirm',version:1}))
  f.time(slot.start)
  const {version,positionIds}=await packOrder(input=>a.run(input),phone.ref)
  const issue={action:'issue',ref:phone.ref,key:'issue',version,positionIds}
  const out=success(await a.run(issue)).order
  assert.ok(out.lines.length>0 && out.lines.every(l=>l.issued===l.held))
  const state=await snapshot(f.db)
  const b=await f.restart()
  assert.deepEqual(success(await b.run(issue)).order,out)
  assert.deepEqual(await snapshot(f.db),state)
  f.time(slot.end)
  const back={action:'return',ref:phone.ref,key:'back',version:version+1,positionIds}
  const returned=success(await b.run(back)).order
  assert.ok(returned.lines.every(l=>l.returned===l.issued && l.toCheck===l.held))
  const after=await snapshot(f.db)
  assert.equal(after.dis_log.length,version+2)
  assert.deepEqual(after.events.slice(state.events.length).map(e=>JSON.parse(e.body).kind),['hireUse','hireUse'])
  const c=await f.restart()
  assert.deepEqual(success(await c.run(back)).order,returned)
  assert.deepEqual(await snapshot(f.db),after)
  f.time(slot.ready)
  const free=async()=> (await stock(c,slot.ready,slot.ready+3600000)).summary.P.free
  assert.equal(await free(),0)
  success(await c.run({action:'check',clean:true,dry:true,passed:true,ref:phone.ref,key:'check',version:version+2,positionIds,reason:'Prüfung'}))
  assert.equal(await free(),0)
  success(await c.run({action:'release',ref:phone.ref,key:'release',version:version+3,positionIds}))
  assert.equal(await free(),1)
})

test('22 · Set 2 bleibt nach Neustart eine einzige Anfrage ohne Zahlung und Bindung',async t=>{
  const f=await setup(t),a=await f.open(),web=customer(t,f)
  const payload=await sample('P',slot,['safety-set-2'],{surface:'hartflaeche',paymentMethod:'inquiry'})
  const prior=await snapshot(f.db)
  const denied=await web.book(a,{...payload,paymentMethod:'direct'})
  assert.equal(denied.status,409)
  assert.equal(denied.body.code,'RESELECT')
  assert.deepEqual(await snapshot(f.db),prior)
  const first=await web.book(a,payload)
  assert.equal(first.status,200,JSON.stringify(first.body))
  assert.equal(first.body.inquiry,true)
  assert.ok(first.body.reference && !first.body.checkout)
  const b=await f.restart()
  assert.deepEqual(await web.book(b,payload),first)
  const {inquiries}=success(await b.run({action:'inquiries'}))
  assert.deepEqual(inquiries.map(x=>x.ref),[first.body.reference])
  const after=await snapshot(f.db)
  for(const name of tables.filter(name=>name!=='booking_objects')) assert.deepEqual(after[name],prior[name],name)
  assert.ok(after.booking_objects.every(row=>!/(payment|orders|holds|checkout)\//.test(String(row.object_key))))
  assert.equal(web.events.length+web.payments.length+web.calls.length,0)
})

test('22 · Doppelklick auf Set 1, gleicher Schlüssel nach Neustart, keine zweite Zahlung',async t=>{
  const f=await setup(t),a=await f.open(),b=await f.open(),web=customer(t,f)
  const payload=await sample('P',slot,['safety-set-1'],{paymentMethod:'direct'})
  const replies=await Promise.all([web.book(a,payload),web.book(b,payload)])
  assert.ok(replies.some(r=>r.status===200 && r.body.checkout),JSON.stringify(replies))
  assert.ok(replies.every(r=>r.status===200 || (r.status===503 && r.body.code==='availability')))
  assert.equal(web.calls.length,1)
  const {ref}=success(web.calls[0]).order
  const c=await f.restart()
  const retry=await web.book(c,payload)
  assert.equal(retry.status,200)
  assert.ok(retry.body.checkout)
  assert.equal(web.payments.length,1)
  assert.equal(web.payments[0].metadata.reference,ref)
  assert.equal(web.events.length,1)
  assert.equal(web.events[0].extendedProperties.private.reservation,ref)
  const {orders}=success(await c.run({action:'list'}))
  assert.deepEqual(orders.map(o=>o.ref),[ref])
  const saved=await snapshot(f.db)
  for(const name of ['dis_orders','business','local_calendar','dis_log']) assert.equal(saved[name].length,1,name)
  assert.equal((await stock(c)).summary.mat.free,0)
  assert.equal((await c.run(phone)).code,'CONFLICT')
})

test('22 · Webseite und Disposition konkurrieren, keine Zahlung bei fehlendem Bestand',async t=>{
  const f=await setup(t),a=await f.open(),b=await f.open(),web=customer(t,f)
  const payload=await sample('P',slot,[],{paymentMethod:'direct'})
  const db=await f.monitor()
  // Keep the web store outside the control transaction. Both application
  // connections must reach InnoDB before either is allowed to allocate.
  let internal,external
  try {
    await db.beginTransaction()
    await db.query('SELECT version FROM hb_gate WHERE id=1 FOR UPDATE')
    internal=a.run(phone)
    await blocked(db,/hb_gate.*FOR UPDATE/i,1)
    external=web.book(b,payload)
    await blocked(db,/hb_gate.*FOR UPDATE/i,2)
  } finally {await db.rollback();await db.end()}
  const [office,customerReply]=await Promise.all([internal,external])
  const orders=success(await a.run({action:'list'})).orders
  assert.equal(orders.length,1)
  assert.equal(web.calls.length,1)
  if(office.ok) {
    assert.equal(orders[0].ref,phone.ref)
    assert.equal(customerReply.status,409,JSON.stringify(customerReply.body))
    assert.equal(web.events.length+web.payments.length,0)
  } else {
    assert.equal(office.code,'CONFLICT')
    assert.equal(customerReply.status,200)
    assert.equal(web.payments.length,1)
    assert.equal(web.payments[0].metadata.reference,orders[0].ref)
  }
})

test('22 · Antwortverlust nach Kalendereintrag, Wiederanlauf mit identischem Wunsch',async t=>{
  const f=await setup(t),a=await f.open(),web=customer(t,f,{loseCalendarReply:true})
  const payload=await sample('P',slot,[],{paymentMethod:'direct'})
  payload.wish={start:'09:00',party:'10:00',end:'19:00'}
  const first=await web.book(a,payload)
  assert.equal(first.status,503)
  assert.equal(web.events.length,1)
  assert.equal(web.payments.length,0)
  const ref=web.events[0].extendedProperties.private.reservation
  const b=await f.restart()
  assert.equal((await stock(b)).summary.P.free,0)
  const changed=await web.book(b,{...payload,wish:{...payload.wish,start:'09:15'}})
  assert.equal(changed.status,409)
  assert.equal(changed.body.code,'KEY')
  const retry=await web.book(b,payload)
  assert.equal(retry.status,200,JSON.stringify(retry))
  assert.ok(retry.body.checkout)
  assert.equal(web.events.length,1)
  assert.equal(web.payments.length,1)
  assert.equal(web.payments[0].metadata.reference,ref)
  const data=await snapshot(f.db)
  assert.equal(data.dis_orders.length,1)
  assert.equal(data.dis_log.length,1)
  assert.equal(String(data.dis_orders[0].ref),ref)
})

test('22 · Zahlungsabbruch gibt Bestand genau einmal frei, auch bei erneutem Webhook',async t=>{
  const f=await setup(t),a=await f.open(),web=customer(t,f)
  const payload=await sample('P',slot,['safety-set-1'],{paymentMethod:'direct'})
  assert.equal((await web.book(a,payload)).status,200)
  assert.equal(web.payments.length,1)
  assert.equal((await stock(a)).summary.P.free,0)
  assert.equal((await web.webhook(a)).status,200)
  assert.equal(web.events.length,0)
  const b=await f.restart()
  assert.equal((await web.webhook(b)).status,200)
  const {summary}=await stock(b)
  assert.equal(summary.P.free,1)
  assert.equal(summary.mat.free,6)
  const data=await snapshot(f.db)
  assert.equal(data.dis_log.length,2)
  assert.equal(JSON.parse(data.dis_orders[0].body).status,'cancelled')
  const order=JSON.parse(data.booking_objects.find(r=>String(r.object_key).startsWith('test/orders/')).body)
  assert.equal(order.status,'aufgehoben')
  assert.equal(order.paymentDone,true)
  assert.ok(!order.releasePending)
  assert.equal(web.payments.length,1)
  success(await b.run(phone))
})

test('22 · Burg ohne Set, Terminplanung und geschützte Umbuchung auf demselben Bestand',async t=>{
  const f=await setup(t),a=await f.open(),web=customer(t,f)
  const payload=await sample('P',slot,[])
  const receipt=await web.book(a,payload)
  assert.equal(receipt.status,200,JSON.stringify(receipt.body))
  assert.equal(web.payments.length,0)
  const ref=receipt.body.reference
  const b=await f.restart()
  const held=success(await b.run({action:'read',ref})).order
  assert.ok(held.pendingPlan)
  assert.equal(held.lines.find(line=>line.id==='P').held,1)
  assert.equal((await stock(b)).summary.mat.free,6)
  const plan=success(await b.run({action:'plan',ref,slot,version:1,key:'plan22',reason:'Abgestimmt',agreed:true})).order
  const booked=success(await b.run({action:'confirm',ref,version:plan.version,key:'confirm22'})).order
  const before=await snapshot(f.db)
  const moved={...slot}
  for(const field of ['pack','start','party','end','ready']) moved[field]+=7*86400000
  success(await b.run({action:'block',ref:'conflict22',key:'block22',from:moved.pack,to:moved.ready,
    type:'full',reason:'Prüfsperre'}))
  const cmd={action:'move',ref,version:booked.version,key:'move22',slot:moved,logisticsChecked:true}
  assert.equal((await b.run(cmd)).code,'CONFLICT')
  const after=await snapshot(f.db)
  for(const table of ['business','booking_objects','local_calendar','dis_orders']) assert.deepEqual(after[table],before[table])
  success(await b.run({action:'unblock',ref:'conflict22',key:'undo22',blockKey:'block22',reason:'Geprüft'}))
  success(await b.run(cmd))
  assert.equal((await stock(b)).summary.P.free,1)
  assert.equal((await stock(b,moved.pack,moved.ready)).summary.P.free,0)
  const records=(await snapshot(f.db)).booking_objects
  const claim=JSON.parse(records.find(r=>String(r.object_key)==='test/holds/partyburg').body)
  assert.equal(claim.entries.length,1)
  assert.equal(claim.entries[0].reference,ref)
  assert.equal(claim.entries[0].date,new Date(moved.party).toISOString().slice(0,10))
})

test('PK04-R04 · Fremdtermin sperrt vor dem InnoDB-Aufruf bis zur bestätigten Absage',async t=>{
  const f=await setup(t),a=await f.open(),web=customer(t,f)
  const payload=await sample('P',slot,[],{paymentMethod:'direct'})
  const prior=await snapshot(f.db)
  web.faults.calendarRead=true
  assert.equal((await web.book(a,payload)).status,503)
  web.faults.calendarRead=false
  const row=(await snapshot(f.db)).booking_objects.find(r=>String(r.object_key).startsWith('test/orders/'))
  const {reference}=JSON.parse(row.body)
  const manual={id:'manual',description:reference,summary:'[PARTY] RESERVIERT · Test',
    start:{date:payload.selection.date},end:{date:'2027-06-11'}}
  web.events.push(structuredClone(manual))
  assert.equal((await web.book(a,payload)).status,409)
  const b=await f.restart()
  web.faults.stale=true
  const next=await sample('P',slot,[],{paymentMethod:'reserve'})
  assert.equal((await web.book(b,next)).status,409)
  assert.deepEqual(web.events,[manual])
  assert.equal(web.calls.length+web.payments.length+web.mails.length,0)
  const after=await snapshot(f.db)
  for(const table of tables.filter(name=>name!=='booking_objects')) assert.deepEqual(after[table],prior[table],table)
  assert.ok(after.booking_objects.every(row=>!/(google-events|holds|checkout|payment|mail)\//.test(String(row.object_key))))
  assert.equal((await stock(b)).summary.P.free,1)
  web.events[0].status='cancelled'
  assert.equal((await web.book(b,next)).status,200)
  assert.equal((await web.book(b,next)).status,200)
  assert.equal(web.calls.length,1)
  assert.equal(web.events.length,2)
  assert.deepEqual(web.events[0],{...manual,status:'cancelled'})
  assert.equal((await snapshot(f.db)).dis_orders.length,1)
})
