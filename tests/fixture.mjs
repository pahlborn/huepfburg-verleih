import {legacySite} from './legacy20.mjs'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(process.argv[2])
const require = createRequire(resolve(root, 'app.js'))
export const testCalendar = 'synthetic-only@group.calendar.google.com'
export const origin = 'https://test.invalid'
export const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0,10)

const privateKey = generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'})

// Every test exercises the packaged HTTP handler in isolation. All transports are local doubles.
export async function fixture(t) {
  const faults = {}
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('CREATE TABLE booking_objects (object_key TEXT PRIMARY KEY, body TEXT, etag TEXT)')
  // Run the real storage adapter against an isolated SQLite dialect shim.
  const store = require('./storage.cjs').bookingStore({
    async execute(sql, params) {
      if (faults.insert && sql.startsWith('INSERT') && params[0].startsWith(faults.insert)) {
        delete faults.insert
        throw Error('Simulierter Speicherausfall')
      }
      if (faults.reserveWrite && sql.startsWith('UPDATE') && params[2].startsWith('test/orders/')
          && JSON.parse(params[0]).status==='reserviert') {
        delete faults.reserveWrite
        throw Error('Simulierter Ausfall vor Speicherung der Reservierung')
      }
      if (faults.release && sql.startsWith('UPDATE') && params[2].startsWith('test/holds/')) {
        delete faults.release
        throw Error('Simulierter Ausfall bei interner Freigabe')
      }
      const stmt = db.prepare(sql.replace('ON DUPLICATE KEY UPDATE','ON CONFLICT(object_key) DO UPDATE SET'))
      if (sql.startsWith('SELECT')) return [stmt.all(...params)]
      try { return [{affectedRows:stmt.run(...params).changes}] }
      catch (e) { if (e.errcode === 1555) e.code='ER_DUP_ENTRY'; throw e }
    }
  })
  const mails = [], attempts = [], payments = [], events = [], posts = []
  t.mock.method(require('nodemailer'),'createTransport',()=>({sendMail:async msg=>{
    attempts.push(msg)
    const fault = faults.smtp
    if (fault && fault.to === msg.to.address) {
      delete faults.smtp
      if (fault.accepted) mails.push(msg)
      throw Object.assign(Error('Simulierter SMTP-Fehler'),fault.error)
    }
    mails.push(msg)
    return {accepted:[msg.to.address], rejected:[]}
  }}))
  const env = {
    GOOGLE_TEST_CALENDAR_ID:testCalendar, BUCKET:store, ORDER_RECIPIENT:'team@example.invalid', MOLLIE_TEST_KEY:'test_dummy',
    GOOGLE_CALENDAR_SERVICE_ACCOUNT:JSON.stringify({client_email:'test@example.invalid',private_key:privateKey}),
    sendBookingMail:require('./mailer.cjs').createBookingMailer({SMTP_USER:'mail@example.invalid'},store)
  }
  t.mock.method(globalThis,'fetch',async (target,init={})=>{
    const url=new URL(target)
    if(url.hostname==='oauth2.googleapis.com') return Response.json({access_token:'dummy',expires_in:3600})
    if(url.hostname==='www.googleapis.com'){
      assert.ok(url.pathname.startsWith('/calendar/v3/calendars/'+encodeURIComponent(testCalendar)+'/events'))

      if(init.method==='POST'){
        const event={...JSON.parse(init.body),etag:'v1'}
        if(events.some(e=>event.id===e.id)) return new Response(null,{status:409})
        events.push(event)
        if(faults.lostInsertReply) throw Error('POST ausgeführt, Antwort verloren')
        return Response.json(event)
      }
      if(url.pathname.endsWith('/events')) {
        if(faults.calendarRead) return new Response(null,{status:503})
        return Response.json({accessRole:'writer',items:faults.stale ? [] : events})
      }
      const event=events.find(e=>url.pathname.endsWith('/'+e.id))
      if(!event) return new Response(null,{status:404})
      if(init.method==='PATCH' || init.method==='DELETE'){
        if(faults.calendar) return new Response(null,{status:503})
        if(new Headers(init.headers).get('If-Match')!==event.etag) return new Response(null,{status:412})
        if(init.method==='DELETE'){
          events.splice(events.indexOf(event),1)
          if(faults.lostDeleteReply) throw Error('DELETE ausgeführt, Antwort verloren')
          return new Response(null,{status:204})
        }
        Object.assign(event,JSON.parse(init.body),{etag:'v2'})
      }
      return Response.json(event)
    }
    if(url.href==='https://api.mollie.com/v2/payments' && init.method==='POST'){
      const key=new Headers(init.headers).get('Idempotency-Key')
      const body=JSON.parse(init.body)
      const replay=key && posts.find(p=>p.key===key)
      const index=replay ? replay.index : payments.length
      posts.push({key,body,index})
      if(replay) return Response.json(payments[index])
      const id='tr_test'+index
      const href=origin+'/checkout'+(index || '')
      const payment={...body,mode:'test',id,status:'open',_links:{checkout:{href}}}
      payments.push(payment)
      return Response.json(payment)
    }
    const payment=payments.find(p=>url.href==='https://api.mollie.com/v2/payments/'+p.id)
    if(payment){
      if(faults.timeout) throw new DOMException('Simulierter Timeout','TimeoutError')
      return Response.json(payment)
    }
    throw Error('Unerwarteter Aufruf')
  })
  const workerURL=pathToFileURL(resolve(root,'booking-site.mjs'))
  let {default:site}=await import(workerURL)
  // Recreate the worker module, retaining only the external doubles and backing store.
  async function restart() {
    site=(await import(workerURL.href+'?restart='+randomUUID())).default
  }
  const call=(path,body)=>site.fetch(new Request(origin+path,body===undefined?{}:{
    method:'POST',headers:{Origin:origin},body:JSON.stringify(body)
  }),env)
  assert.equal((await call('/')).status,200)
  for (const name of ['einkauf-eu','zubehoer-eu','merkliste','korb','vergleich','wettbewerb','kalendercodes']) {
    assert.equal((await call('/'+name+'.html')).status,404)
  }
  const dates=async()=> (await call('/api/termine?burg=mini-zirkus')).json()
  assert.deepEqual((await dates()).days,[])
  const values={otherDelivery:false,venueStreet:'',venuePostal:'',venueCity:'',business:false,company:'',
    addressPostal:'85778',firstName:'Test',lastName:'Test',recipient:'',billingEmail:'',billingPhone:'',
    otherRecipient:false,separateBilling:false,deliveryStreet:'Test 1',deliveryCity:'Test',
    email:'test@example.invalid',phone:'00000000',street:'',postalCode:'',city:'',timeSlot:'vormittag',
    surface:'rasen',notes:'',termsAccepted:true,privacyAccepted:true}
  const order={key:randomUUID(),selection:{slug:'mini-zirkus',fulfilment:'pickup',date:day(30),
    endDate:day(30),extras:[]},values,totalCents:16900,paymentMethod:'direct'}
  const legacyRequest=async req=>(await legacySite()).fetch(req,env)
  const legacyBook=data=>legacyRequest(new Request(origin+'/api/bestellen',{method:'POST',headers:{Origin:origin},body:JSON.stringify(data)}))
  const book=data=>call('/api/bestellen',data)
  const status=async (data=order)=>{
    const response=await call('/api/mollie/status?vorgang='+data.key)
    assert.equal(response.status,200)
    return response.json()
  }
  const webhook=(payment=payments[0])=>site.fetch(new Request(origin+'/api/mollie/webhook',{
    method:'POST',body:new URLSearchParams({id:payment.id})
  }),env)
  const orders=()=>db.prepare("SELECT body FROM booking_objects WHERE object_key LIKE 'test/orders/%'").all()
    .map(row=>JSON.parse(row.body))
  const queue=async()=>(await store.get('test/payment-queue')).json()
  const checkPaid=async (payment=payments[0])=>{
    const ref=payment.metadata.reference
    const saved=orders().filter(o=>o.status==='gebucht')
    assert.equal(saved.length,1)
    assert.equal(saved[0].reference,ref)
    assert.equal(saved[0].paymentDone,true)
    assert.equal(saved[0].payment.id,payment.id)
    assert.equal(saved[0].payment.status,'paid')
    assert.equal(events.length,1)
    assert.match(events[0].summary,/GEBUCHT/)
    assert.equal(events[0].extendedProperties.private.reservation,ref)
    assert.deepEqual(mails.map(m=>m.to.address).sort(),[env.ORDER_RECIPIENT,values.email].sort())
    assert.ok(mails.every(m=>m.subject.startsWith('TEST') && m.subject.includes(ref) && m.text.includes(ref)))
    assert.equal(new Set(mails.map(m=>m.messageId)).size,2)
    assert.deepEqual(await queue(),[])
  }
  return {legacyBook,legacyRequest,request:req=>site.fetch(req,env),call,book,order,dates,env,restart,status,webhook,orders,queue,checkPaid,events,payments,posts,mails,attempts,faults}
}

export async function reviewFixture(t) {
  const f=await fixture(t)
  const adminKey=randomUUID(), viewerKey=randomUUID()
  const person=(id,key,rights)=>({id,hash:createHash('sha256').update(key).digest('hex'),rights})
  const reminders=new Map()
  f.env.PUBLIC_ORIGIN=origin
  f.env.REVIEW={
    people:[person('admin',adminKey,['list','claim','approve','reject','replace','replan']),person('viewer',viewerKey,['list'])],
    clock:{preparationHours:8,handoverHour:8}, linkHours:24,
    trustedEmail:'trusted@example.invalid', operatorCalendar:'operator', trustedCalendar:'trusted'
  }
  f.env.reviewCalendar=async(_env,o,e)=>{if(f.faults.reminder) throw Error('Kalender'); reminders.set(o.reference+e.id,e)}
  f.order.paymentMethod='reserve'
  const post=(route,data,key,request=f.request)=>request(new Request(origin+'/api/'+route,{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(key?{'X-Review-Key':key}:{})},body:JSON.stringify(data)
  }))
  const admin=(action='list',reference,key=adminKey,extra={})=>post('review',{action,reference,...extra},key)
  const legacyAdmin=(action='list',reference,key=adminKey,extra={})=>post('review',{action,reference,...extra},key,f.legacyRequest)
  const legacyInvite=(action,token)=>post('invite',{action,token},undefined,f.legacyRequest)
  const invite=(action,token)=>post('invite',{action,token})
  const tick=()=>f.request(new Request(origin+'/api/review-tick',{method:'POST'}))
  f.env.reviewTick=true
  const token=()=>f.mails.findLast(m=>m.text.includes('/api/einladung#'))?.text.match(/einladung#([^\s]+)/)?.[1]
  return {...f,legacyAdmin,legacyInvite,adminKey,viewerKey,admin,invite,tick,token,reminders}
}
