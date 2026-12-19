// WEB01-B-R2 · isolated InnoDB only. No inherited socket, DSN or real customer.
import test from 'node:test'
import assert from 'node:assert/strict'
import {dirname,join} from 'node:path'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {readFileSync} from 'node:fs'
import {upgrade22} from '../dev/innodb/upgrade22.mjs'
import {importFixture} from '../dev/innodb/migrate.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {reviewFixture,origin} from './fixture.mjs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const root=resolve(process.argv[2])
const require=createRequire(resolve(root,'app.js'))
const {bookingStore}=require('./storage.cjs')
const {createRoutes}=await import(resolve(root,'routes.mjs'))
const {openPersistent}=await import(resolve(root,'runtime/dev/innodb/persistent.mjs'))
const {default:site}=await import(resolve(root,'booking-site.mjs'))

function success(result) {
  assert.equal(result.ok,true,result.code+' '+result.message)
  return result
}

async function setup(t) {
  const server=await startLocal(),{socket}=server
  let db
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
    const d=await openAdapter(socket,()=>received)
    desks.push(d)
    return d
  }
  return {open,get db(){return db},async restart(){
    await Promise.all(desks.splice(0).map(d=>d.close()))
    await db.end()
    await server.restart()
    db=await connection(socket)
    return open()
  }}
}

async function openAdapter(socket,now) {
  const service=await openPersistent({connect:()=>connection(socket),now})
  const desk=await service.desk({actor:'vermietung',rights:['read','plan','handover','inspect','stock']})
  return {run:cmd=>desk.run(cmd),
    async submit(command,role){
      const session=service.desk(role)
      try{return await session.run(command)}finally{await session.close()}
    },
    confirmPaid:service.confirmPaid,
    beforeReservation:(...args)=>service.beforeReservation(...args),
    releaseReservation:(...args)=>service.releaseReservation(...args),
    async close(){await desk.close();await service.close()}}
}
for(const delivery of [true,false])test(delivery?'M':'D',async t=>{
  t.mock.method(Date,'now',()=>received)
  const f=await setup(t),w=await reviewFixture(t)
  let d=await f.open()
  const store=bookingStore({execute:(...a)=>f.db.execute(...a)})
  w.env.BUCKET=store
  w.env.sendBookingMail=require('./mailer.cjs').createBookingMailer({SMTP_USER:'mail@example.invalid'},store)
  store.inventory=d
  const key=randomBytes(32).toString('base64url')
  Object.assign(w.env,{OWNER_RIGHTS:'read,plan',OWNER_KEY_SHA256:createHash('sha256').update(key).digest('hex')})
  const route=createRoutes(w.env,{
    availability:slug=>d.run({action:'availability',slug}),
    submit:(_,command,role)=>d.submit(command,role),
    offers:{read:()=>({times:{pickup:[],back:[],collection:[],delivery:[]}})}
  },{fetch:w.request,dispatch:site.dispatch})
  const login=await route(new Request(origin+'/intern/login',{method:'POST',headers:{origin},body:new URLSearchParams({key})}))
  const cookie=login.headers.get('set-cookie').split(';')[0]
  const html=await (await route(new Request(origin+'/intern/',{headers:{cookie}}))).text()
  const csrf=html.match(/name="csrf" value="([^"]+)"/)[1]
  async function submit(command) {
    const response=await route(new Request(origin+'/api/dispo',{method:'POST',
      headers:{origin,cookie,'X-HB-CSRF':csrf,'Content-Type':'application/json'},body:JSON.stringify(command)}))
    return response.json()
  }
  async function restart(){
    store.inventory=d=await f.restart()
    await w.restart()
  }
  const first={...slot,delivery,collection:delivery},next={...first}
  for(const k of ['start','party','pack','end','ready'])next[k]+=604800000
  const p=await sample('P',first,undefined,{paymentMethod:delivery?'reserve':'direct'})
  const response=await w.book(p),body=await response.json()
  assert.equal(response.status,200,JSON.stringify(body))
  if(!delivery){
    w.payments[0].status='paid'
    w.faults.timeout=true
    assert.equal((await w.webhook()).status,503)
    w.faults.timeout=false
    assert.equal((await w.webhook()).status,200)
  }
  const [o]=await store.legacyOrders(true),ref=o.reference
  const old='2027-06-10',replacement='2027-06-17'
  const tag=createHash('sha256').update(ref).digest('hex').slice(0,10)
  async function verify(status,date,count){
    const a=success(await d.run({action:'read',ref})).order
    const [order]=await store.legacyOrders(true)
    const cancelled=status==='cancelled'
    assert.equal(order.reference,ref)
    assert.equal(a.status,status)
    assert.equal(order.status,{booked:'gebucht',held:'reserviert',cancelled:'aufgehoben'}[status])
    assert.equal(order.s.date,date)
    assert.equal(order.s.endDate,date)
    if(status!=='held')assert.equal(a.dueAt,null)
    if(!delivery){
      assert.equal(order.payment.status,'paid')
      assert.equal(order.paymentDone,true)
      assert.equal(w.payments.length,1)
      assert.equal(w.payments[0].metadata.reference,ref)
      assert.deepEqual(await (await store.get('test/payment-queue')).json(),[])
    }
    const [[local]]=await f.db.query('SELECT body FROM local_calendar WHERE ref=?',[ref])
    const event=JSON.parse(local.body)
    assert.equal(event.status,status)
    assert.equal(event.version,a.version)
    if(a.slot)assert.equal(event.slot.party,date===old?first.party:next.party)
    const [[{n}]]=await f.db.query('SELECT COUNT(*) AS n FROM lag_reservation WHERE ref=? AND enabled=1',[ref])
    assert.equal(Number(n),cancelled?0:1)
    const holds=await (await store.get('test/holds/partyburg')).json()
    assert.deepEqual(holds.entries,cancelled?[]:[{reference:ref,date,endDate:date}])
    const days=(await (await route(new Request(origin+'/api/termine?burg=partyburg'))).json()).days
    assert.deepEqual(days.filter(x=>[old,replacement].includes(x)),cancelled?[]:[date])
    assert.equal(w.events.length,cancelled?0:1)
    if(!cancelled){
      assert.equal(w.events[0].extendedProperties.private.reservation,ref)
      assert.equal(w.events[0].start.date,date)
      assert.match(w.events[0].summary,status==='held'?/RESERVIERT/:/GEBUCHT/)
    }
    assert.equal(w.mails.length,count)
    assert.equal(new Set(w.mails.map(m=>m.messageId)).size,count)
    for(const to of [p.values.email,w.env.ORDER_RECIPIENT]){
      const messages=w.mails.filter(m=>m.to.address===to)
      assert.equal(messages.length,count/2)
      assert.ok(messages.every(m=>m.subject.includes(ref)))
      if(cancelled)assert.match(messages.at(-1).subject,/Stornierung/)
      else if(date===replacement)assert.match(messages.at(-1).subject,/Umbuchung/)
      else if(status==='booked')assert.match(messages.at(-1).subject,/Buchungsbestätigung|Verbindliche Buchung/)
    }
    t.diagnostic([tag,status,date,count].join(' '))
    return a
  }
  await restart()
  let a=await verify(delivery?'held':'booked',old,2)
  const command=(action,fields)=>({action,ref,version:a.version,key:'web01-'+action,...fields})
  if(!delivery){
    assert.equal((await w.webhook()).status,200)
    assert.equal((await w.status(p)).payment,'paid')
    assert.equal((await submit(command('move',{slot:next,logisticsChecked:true}))).code,'CONFLICT')
    assert.equal((await submit(command('issue',{all:true}))).code,'DENIED')
    assert.equal((await d.run(command('issue',{all:true}))).code,'CONFLICT')
  }
  a=success(await submit(command('plan',{slot:first,reason:'Abgestimmt',agreed:true}))).order
  const booked=delivery?4:2
  if(delivery){
    const confirm=command('confirm')
    // Lose the response after commit, before any external call.
    const reservation=w.events[0].extendedProperties.private
    reservation.reservation='foreign'
    assert.equal((await submit(confirm)).code,'CONFLICT')
    reservation.reservation=ref
    success(await d.run(confirm))
    assert.equal(w.mails.length,2)
    await restart()
    const preview={...command('move',{slot:next,logisticsChecked:true}),version:a.version+1,preview:true}
    success(await submit(preview))
    assert.equal(w.mails.length,2)
    assert.match(w.events[0].summary,/RESERVIERT/)
    assert.equal((await w.tick()).status,200)
    success(await submit(confirm))
  }
  a=await verify('booked',old,booked)
  const move=command('move',{slot:next,logisticsChecked:true})
  const reservation=w.events[0].extendedProperties.private
  reservation.reservation='foreign'
  assert.equal((await submit(move)).code,'CONFLICT')
  assert.equal((await submit(command('cancel',{reason:'Test'}))).code,'CONFLICT')
  reservation.reservation=ref
  const other={summary:'[PARTY] GESPERRT',id:'other',start:{date:replacement},end:{date:'2027-06-18'}}
  w.events.push(other)
  assert.equal((await submit(move)).code,'CONFLICT')
  w.events.pop()
  assert.equal((await submit({...move,logisticsChecked:false})).ok,false)
  await verify('booked',old,booked)
  w.faults.calendar=true
  assert.equal(success(await submit(move)).deliveryPending,true)
  assert.equal(w.mails.length,booked)
  await restart()
  w.faults.calendar=false
  w.events.push(other)
  assert.equal((await w.tick()).status,503)
  assert.equal(w.events[0].start.date,old)
  assert.equal(w.mails.length,booked)
  w.events.pop()
  success(await submit(move))
  a=await verify('booked',replacement,booked+2)
  const cancel=command('cancel',{reason:'Kundenwunsch'})
  w.faults.smtp={to:p.values.email,error:{responseCode:450}}
  assert.equal(success(await submit(cancel)).deliveryPending,true)
  assert.equal(w.mails.length,booked+3)
  await restart()
  assert.equal((await w.tick()).status,200)
  success(await submit(cancel))
  if(!delivery){
    assert.equal((await w.webhook()).status,200)
    assert.equal((await w.status(p)).status,'aufgehoben')
  }
  await verify('cancelled',replacement,booked+4)
  assert.equal(w.attempts.length,booked+5)
})

// A definite, retryable refusal differs from a missing final SMTP response.
// Preserve each recipient's sequence independently across recovery ticks.
test('WEB01 · SMTP 450 vor Storno, Reihenfolge je Empfänger',async t=>{
  const w=await reviewFixture(t)
  const store=w.env.BUCKET
  const to=w.order.values.email
  const {date,endDate}=w.order.selection
  const order={test:true,reference:'TEST-RECOVERY',castle:'Test',v:{email:to},status:'aufgehoben',
    dispatchEffects:['confirm','cancel'].map((action,i)=>({action,version:i+1,date,endDate,calendar:true}))}
  await store.put('test/orders/recovery',JSON.stringify(order))
  store.inventory={beforeReservation:assert.fail,releaseReservation:assert.fail}
  for(let i=0;i<2;i++){
    w.faults.smtp={to,error:{responseCode:450}}
    assert.equal((await w.tick()).status,503)
    assert.deepEqual(w.mails.map(m=>m.to.address),[w.env.ORDER_RECIPIENT,w.env.ORDER_RECIPIENT])
    await w.restart()
  }
  assert.equal((await w.tick()).status,200)
  assert.equal((await w.tick()).status,200)
  assert.equal(w.mails.length,4)
  assert.match(w.mails[2].subject,/Buchungsbestätigung/)
  assert.match(w.mails[3].subject,/Stornierung/)
})
