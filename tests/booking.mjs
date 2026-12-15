import { runInNewContext } from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

const root = resolve(process.argv[2])
const require = createRequire(resolve(root, 'app.js'))
const testCalendar = 'synthetic-only@group.calendar.google.com'
const origin = 'https://test.invalid'
const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0,10)

const privateKey = generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'})

// Every test exercises the packaged HTTP handler in isolation. All transports are local doubles.
async function fixture(t) {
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
  return {call,book,order,dates,env,restart,status,webhook,orders,queue,checkPaid,events,payments,posts,mails,attempts,faults}
}

async function start(t) {
  const f=await fixture(t)
  assert.deepEqual(await (await f.book(f.order)).json(),{checkout:origin+'/checkout'})
  return {...f,payment:f.payments[0]}
}

test('Paket · Preis, Belegung, Reservierung, Checkout und Bestätigung', async t => {
  assert.ok(readFileSync(resolve(root,'booking-site.mjs')).equals(readFileSync('dist/server/index.js')))
  const {book,order,events,dates,payments,mails,status,checkPaid,webhook,posts}=await fixture(t)
  assert.equal((await book({...order,totalCents:1})).status,400)
  assert.equal(events.length,0)
  assert.deepEqual(await (await book(order)).json(),{checkout:origin+'/checkout'})
  assert.deepEqual((await dates()).days,[order.selection.date])
  assert.equal((await book({...order,key:randomUUID()})).status,409)
  assert.equal((await book(order)).status,200)
  assert.equal(payments.length,1)
  assert.equal(Object.hasOwn(payments[0],'method'),false)
  assert.deepEqual(payments[0].amount,{currency:'EUR',value:'169.00'})
  assert.equal(mails.length,0)
  assert.equal(posts.length,1)
  assert.equal(events.length,1)
  assert.match(events[0].summary,/MINI.*RESERVIERT/)
  assert.equal(events[0].start.date,order.selection.date)
  assert.equal(payments[0].redirectUrl,origin+'/zahlung/?vorgang='+order.key)
  assert.equal(payments[0].webhookUrl,origin+'/api/mollie/webhook')
  payments[0].status='paid'
  for(let i=0;i<2;i++){
    const result=await status()
    assert.equal(result.status,'gebucht')
    assert.equal(result.payment,'paid')
  }
  assert.equal((await webhook()).status,200)
  await checkPaid()
})

test('Netcup-Startdatei verlangt MySQL mit Zertifikats- und Hostnamenprüfung', async () => {
  // Replace only the module load in the isolated copy. No socket or database is opened.
  const source = readFileSync(resolve(root,'app.js'),'utf8')
  const config = Promise.withResolvers()
  const env = {PUBLIC_ORIGIN:origin, DB_HOST:'db.example.invalid', DB_NAME:'test', DB_USER:'test', DB_PASSWORD:'dummy'}
  runInNewContext(source.replace("await import('./website.mjs')", "({default:{}})"), {
    URL, process:{env}, console,
    require(name) {
      if(name==='mysql2/promise') return {createPool(options){config.resolve(options);return {}}}
      if(name==='node:http') return {createServer:()=>({listen(){}})}
      return require(name)
    }
  })
  const options = await config.promise
  assert.equal(options.host,env.DB_HOST)
  assert.equal(options.ssl.rejectUnauthorized,true)
  assert.equal(options.ssl.verifyIdentity,true)
})

test('TC-003/004 · parallele Buchungen und erneute Prüfung nach Belegung',async t=>{
  const {book,order,events,posts,orders}=await fixture(t)
  const other={...order,key:randomUUID(),values:{...order.values,email:'other@example.invalid'}}
  const requests=[order,other]
  const results=await Promise.all(requests.map(book))
  const loser=results.findIndex(r=>r.status!==200)
  assert.equal(results.filter(r=>r.status===200).length,1)
  assert.ok([409,503].includes(results[loser].status))
  assert.equal((await results[loser].json()).code,'availability')
  const retry=await book(requests[loser])
  assert.equal(retry.status,409)
  assert.equal((await retry.json()).code,'availability')
  assert.equal(events.length,1)
  assert.equal(orders().filter(o=>o.status==='reserviert').length,1)
  assert.equal(posts.length,1)
})

test('TC-005 · Eingang der Anfrage ohne Direktzahlung',async t=>{
  const {book,order,events,posts,mails,env}=await fixture(t)
  const receipt=await (await book({...order,paymentMethod:undefined})).json()
  assert.match(receipt.reference,/^TEST-/)
  assert.equal(posts.length,0)
  assert.equal(events.length,1)
  assert.match(events[0].summary,/RESERVIERT/)
  assert.deepEqual(mails.map(m=>m.to.address).sort(),[env.ORDER_RECIPIENT,order.values.email].sort())
  assert.ok(mails.every(m=>m.subject.includes(receipt.reference)))
})

test('TC-009/012 · offener Gesamtstatus trotz Fehlversuch, danach bezahlt',async t=>{
  const {status,payment,dates,order,posts,mails,webhook,checkPaid}=await start(t)
  payment.details={failureReason:'card_declined'}
  assert.equal((await webhook()).status,200)
  const result=await status()
  assert.equal(result.status,'reserviert')
  assert.equal(result.payment,'open')
  assert.equal(result.checkout,payment._links.checkout.href)
  assert.deepEqual((await dates()).days,[order.selection.date])
  assert.equal(posts.length,1)
  assert.equal(mails.length,0)
  payment.status='paid'
  await status()
  await checkPaid()
})

for(const [state,next] of [['pending','paid'],['pending','expired'],['timeout','paid'],
    ['authorized','paid'],['authorized','canceled'],['unexpected','paid']]){
  test('TC-014/015/035 · '+state+' sperrt zweiten Start bis '+next,async t=>{
    const {book,order,payment,posts,mails,dates,status,queue,faults,webhook,checkPaid}=await start(t)
    if(state==='timeout') faults.timeout=true
    else payment.status=state
    const result=await status()
    assert.equal(result.payment,['timeout','unexpected'].includes(state)?'unknown':state)
    assert.equal(result.reference,payment.metadata.reference)
    assert.equal(result.status,'reserviert')
    assert.equal(result.checkout,undefined)
    assert.deepEqual(await queue(),[payment.id])
    assert.deepEqual((await dates()).days,[order.selection.date])
    assert.deepEqual(await (await book(order)).json(),{checkout:payment.redirectUrl})
    assert.equal((await book({...order,key:randomUUID()})).status,409)
    assert.equal(posts.length,1)
    assert.equal(mails.length,0)
    faults.timeout=false
    payment.status=next
    assert.equal((await webhook()).status,200)
    if(next==='paid') await checkPaid()
    else {
      assert.equal((await status()).payment,next)
      assert.deepEqual((await dates()).days,[])
      assert.equal(mails.length,0)
    }
  })
}

for(const state of ['failed','canceled','expired']){
  test('TC-011/013/019/020/021/029/036 · '+state+', Neubuchung, spätes Ereignis',async t=>{
    const {status,payment,payments,posts,webhook,order,dates,book,orders,mails,checkPaid}=await start(t)
    payment.status=state
    const result=await status()
    assert.equal(result.payment,state)
    assert.equal(result.status,'aufgehoben')
    assert.equal(result.checkout,undefined)
    assert.equal(mails.length,0)
    assert.deepEqual((await dates()).days,[])
    const replacement={...order,key:randomUUID()}
    assert.equal((await book(replacement)).status,200)
    assert.notEqual(payments[1].metadata.reference,payment.metadata.reference)
    payments[1].status='paid'
    assert.equal((await webhook(payments[1])).status,200)
    assert.equal((await webhook(payment)).status,200)
    await checkPaid(payments[1])
    assert.deepEqual(await (await book(order)).json(),{checkout:payment.redirectUrl})
    assert.equal(posts.length,2)
    assert.equal((await book({...order,key:randomUUID()})).status,409)
    payment.status='paid'
    await webhook(payment)
    assert.equal((await status()).payment,'unknown')
    const released=orders().find(o=>o.reference===result.reference)
    assert.equal(released.status,'aufgehoben')
    assert.equal(released.paymentIssue,'conflict-after-release')
    await checkPaid(payments[1])
  })
}

test('TC-016 · nur Webhook ohne Browserrückkehr, dann Statusaufruf',async t=>{
  const {payment,webhook,status,checkPaid}=await start(t)
  payment.status='paid'
  assert.equal((await webhook()).status,200)
  await checkPaid()
  assert.equal((await status()).payment,'paid')
  await checkPaid()
})

test('TC-027 · zwei Webhooks und Rückkehr gleichzeitig',async t=>{
  const {payment,webhook,status,checkPaid,attempts}=await start(t)
  payment.status='paid'
  await Promise.all([webhook(),webhook(),status()])
  assert.equal(attempts.length,2)
  await checkPaid()
})

for(const [prefix,expectedPosts] of [['test/checkout/',2],['test/mollie/',1]]){
  test('TC-028 · Ausfall nach Zahlungsanlage bei Speicherung von '+prefix,async t=>{
    const {faults,book,order,payments,posts,events,status,checkPaid}=await fixture(t)
    faults.insert=prefix
    const first=await book(order)
    assert.equal(faults.insert,undefined)
    assert.deepEqual(await first.json(),{checkout:payments[0].redirectUrl})
    assert.equal((await book(order)).status,200)
    assert.ok(posts[0].key)
    assert.equal(posts.length,expectedPosts)
    if(expectedPosts===2) assert.deepEqual(posts[1],posts[0])
    assert.equal(payments.length,1)
    assert.equal(events.length,1)
    payments[0].status='paid'
    assert.equal((await status()).payment,'paid')
    await checkPaid()
  })
}

test('TC-028 · Webhook allein ordnet die Zahlung nach fehlgeschlagenem Checkout-Insert zu',async t=>{
  const {faults,book,order,orders,payments,posts,webhook,checkPaid}=await fixture(t)
  faults.insert='test/checkout/'
  await book(order)
  assert.equal(faults.insert,undefined)
  assert.equal(orders().length,1)
  assert.equal(orders()[0].reference,payments[0].metadata.reference)
  payments[0].status='paid'
  assert.equal((await webhook()).status,200)
  assert.equal(posts.length,1)
  await checkPaid()
})

// A bounded replay window for payment creation, never a rental expiry time.
for(const offset of [-1,0,1]){
  test('TC-028 · Idempotenzgrenze 59 Minuten, Versatz '+offset+' ms',async t=>{
    const {faults,book,order,orders,payments,posts,events,status,mails}=await fixture(t)
    faults.insert='test/checkout/'
    const first=await book(order)
    assert.deepEqual(await first.json(),{checkout:payments[0].redirectUrl})
    const now=orders()[0].checkoutStartedAt+59*60000+offset
    t.mock.method(Date,'now',()=>now)
    assert.equal((await book(order)).status,200)
    assert.equal(posts.length,offset<0?2:1)
    assert.equal((await status()).payment,offset<0?'open':'unknown')
    assert.equal(payments.length,1)
    assert.equal(events.length,1)
    assert.match(events[0].summary,/RESERVIERT/)
    assert.equal(mails.length,0)
  })
}

for(const [field,change] of Object.entries({
  Betrag:{amount:{value:'170.00',currency:'EUR'}},
  Währung:{amount:{value:'169.00',currency:'USD'}},
  Referenz:{metadata:{reference:'TEST-ANDERE'}},
  Modus:{mode:'live'}
})){
  test('TC-030 · Abweichung bei '+field+' verhindert Bestätigung',async t=>{
    const {status,payment,queue,mails,events,orders}=await start(t)
    const ref=payment.metadata.reference
    Object.assign(payment,change,{status:'paid'})
    const result=await status()
    assert.equal(result.reference,ref)
    assert.equal(orders()[0].paymentIssue,'mismatch')
    assert.equal(result.payment,'unknown')
    assert.equal(result.status,'reserviert')
    assert.equal(result.checkout,undefined)
    assert.equal(mails.length,0)
    assert.match(events[0].summary,/RESERVIERT/)
    assert.deepEqual(await queue(),[payment.id])
  })
}

test('TC-031 · Kalenderänderung bei paid vorübergehend nicht möglich',async t=>{
  const {payment,webhook,dates,order,book,queue,checkPaid,faults,orders,mails}=await start(t)
  payment.status='paid'
  faults.calendar=true
  assert.equal((await webhook()).status,503)
  assert.equal(orders()[0].payment.status,'paid')
  assert.equal(mails.length,0)
  assert.deepEqual(await queue(),[payment.id])
  assert.deepEqual((await dates()).days,[order.selection.date])
  assert.equal((await book({...order,key:randomUUID()})).status,409)
  faults.calendar=false
  faults.timeout=true // Already verified paid must survive a provider outage.
  assert.equal((await webhook()).status,200)
  await checkPaid()
})

async function checkHeld(f) {
  assert.equal(f.attempts.length,0)
  assert.equal(f.orders().filter(o=>o.status==='gebucht').length,0)
  assert.deepEqual(await f.queue(),[f.payment.id])
  assert.deepEqual((await f.dates()).days,[f.order.selection.date])
  assert.equal((await f.book({...f.order,key:randomUUID()})).status,409)
  assert.equal(f.posts.length,1)
}

for(const change of ['verschwunden','transparent','andere Burg']){
  test('TC-031 · bezahlte Reservierung im Kalender '+change+', dann wiederhergestellt',async t=>{
    const f=await start(t)
    const original=structuredClone(f.events[0])
    if(change==='verschwunden') f.events.pop()
    if(change==='transparent') f.events[0].transparency='transparent'
    if(change==='andere Burg') f.events[0].summary=original.summary.replace('[MINI]','[PARTY]')
    const before=structuredClone(f.events)
    f.payment.status='paid'
    await f.webhook()
    await checkHeld(f)
    assert.deepEqual(f.events,before)
    f.events[0]=original
    assert.equal((await f.webhook()).status,200)
    await f.checkPaid()
  })
}

for(const lost of [false,true]){
  test('TC-021/031 · paid nach DELETE mit '+(lost?'verlorener Antwort':'HTTP 503'),async t=>{
    const f=await start(t)
    f.payment.status='expired'
    f.faults.calendar=!lost
    f.faults.lostDeleteReply=lost
    assert.equal((await f.webhook()).status,503)
    assert.equal(f.events.length,lost?0:1)
    assert.deepEqual(await f.queue(),[f.payment.id])
    f.faults.calendar=false
    f.faults.lostDeleteReply=false
    f.payment.status='paid'
    await f.webhook()
    if(lost){
      await f.webhook()
      await checkHeld(f)
      assert.equal(f.events.length,0)
    } else await f.checkPaid()
  })
}

for(const error of [{code:'EDNS',command:'CONN'},{code:'EMESSAGE',command:'DATA',responseCode:451}]){
  test('TC-032/033 · nur abgelehnten SMTP-Auftrag wiederholen ('+error.code+')',async t=>{
    const {payment,webhook,order,attempts,mails,queue,faults,env,checkPaid}=await start(t)
    payment.status='paid'
    faults.smtp={to:order.values.email,error}
    await webhook()
    assert.deepEqual(mails.map(m=>m.to.address),[env.ORDER_RECIPIENT])
    assert.deepEqual(await queue(),[payment.id])
    assert.equal((await webhook()).status,200)
    assert.equal(attempts.length,3)
    const retries=attempts.filter(m=>m.to.address===order.values.email)
    assert.equal(retries[0].messageId,retries[1].messageId)
    await checkPaid()
  })
}

for(const error of [{code:'ETIMEDOUT',command:'DATA'},{code:'ETIMEDOUT',command:'CONN'},
    {code:'ECONNECTION',command:'CONN'}]){
  test('TC-034 · fehlende SMTP-Antwort nach Übergabe ('+error.code+' '+error.command+')',async t=>{
    const {payment,webhook,status,order,orders,attempts,mails,faults}=await start(t)
    payment.status='paid'
    faults.smtp={to:order.values.email,accepted:true,error}
    await webhook()
    await webhook()
    assert.equal((await status()).payment,'paid')
    assert.equal(attempts.length,2)
    assert.equal(mails.length,2)
    assert.equal(orders()[0].status,'gebucht')
    assert.equal(orders()[0].paymentDone,false)
  })
}

for (const late of [false,true]) {
  test('TC-021/031 · interne Freigabe scheitert, danach ' + (late ? 'paid' : 'expired'),async t=>{
    const f=await start(t)
    f.payment.status='expired'
    f.faults.release=true
    assert.equal((await f.webhook()).status,503)
    assert.equal(f.orders()[0].releasePending,true)
    assert.equal(f.events.length,0)
    if (late) f.payment.status='paid'
    await f.webhook()
    if (late) {
      assert.equal((await f.status()).payment,'unknown')
      assert.equal(f.orders()[0].paymentIssue,'conflict-after-release')
      assert.equal(f.orders()[0].releasePending,true)
      await checkHeld(f)
    } else {
      assert.equal(f.orders()[0].releasePending,undefined)
      assert.deepEqual(await f.queue(),[])
      assert.deepEqual((await f.dates()).days,[])
    }
  })
}

test('Testkalender · ungültige oder gemischte Konfiguration blockiert vor jedem externen Aufruf',async t=>{
  const f=await fixture(t)
  const existing=readFileSync('worker/google-calendar.js','utf8').match(/const calendarId = '([^']+)'/)[1]
  const before=fetch.mock.callCount()
  for (const id of [undefined,'','primary',existing,existing.toUpperCase(),'other@example.invalid']) {
    f.env.GOOGLE_TEST_CALENDAR_ID=id
    assert.equal((await f.call('/api/termine?burg=mini-zirkus')).status,503)
    assert.equal((await f.book(f.order)).status,503)
    assert.equal((await f.webhook({id:'tr_synthetic'})).status,503)
  }
  f.env.GOOGLE_TEST_CALENDAR_ID=testCalendar
  f.env.BOOKING_LIVE='yes'
  assert.equal((await f.book(f.order)).status,503)
  Object.assign(f.env,{INVOICE_TAX_ID:'synthetic',BOOKING_TAX_MODE:'small-business'})
  assert.equal((await f.book({...f.order,paymentMethod:'reserve'})).status,503)
  f.env.GOOGLE_TEST_CALENDAR_ID=''
  assert.equal((await f.book({...f.order,paymentMethod:'reserve'})).status,503)
  assert.equal(fetch.mock.callCount(),before)
  assert.deepEqual(f.orders(),[])
})

function effects(f) {
  return {
    reservations:f.orders().filter(o=>o.status==='reserviert').length,
    events:f.events.length, attempts:f.attempts.length, mails:f.mails.length,
    checkouts:f.posts.length
  }
}

for (const [id,paymentMethod] of [['D05','reserve'],['D06','direct']]) {
  test(id+' · Anfrage vor weiterem Auftrag bei veralteter Kalenderliste',async t=>{
    const f=await fixture(t)
    const first={...f.order,paymentMethod:'reserve'}
    assert.equal((await f.book(first)).status,200)
    f.faults.stale=true
    const second=await f.book({...first,key:randomUUID(),paymentMethod})
    const actual={status:second.status,...effects(f)}
    t.diagnostic(JSON.stringify(actual))
    assert.deepEqual(actual,{status:409,reservations:1,events:1,attempts:2,mails:2,checkouts:0})
  })
}

const routes=['reserve','direct']
function submission(f,paymentMethod,from=30,to=from,slug='mini-zirkus') {
  const daily=slug==='partyburg'?19900:16900
  return {...f.order,key:randomUUID(),paymentMethod,
    selection:{...f.order.selection,slug,date:day(from),endDate:day(to)},
    totalCents:daily+(to-from)*daily*7/10}
}

function singleWinner(f,method) {
  const direct=method==='direct'
  assert.deepEqual(effects(f),{reservations:1,events:1,attempts:direct?0:2,mails:direct?0:2,checkouts:direct?1:0})
  const ref=f.orders().find(o=>o.status==='reserviert').reference
  assert.equal(f.events[0].extendedProperties.private.reservation,ref)
  if(direct) assert.equal(f.payments[0].metadata.reference,ref)
  else assert.ok(f.mails.every(m=>m.subject.includes(ref)))
  return ref
}

for(const first of routes) for(const second of routes) {
  for(const parallel of [false,true]) for(const stale of [false,true]) {
    const variant=[first,second,parallel?'parallel':'versetzt',stale?'veraltet':'aktuell']
    test('PK04-R01 · '+variant.join(' · '),async t=>{
      const f=await fixture(t)
      f.faults.stale=stale
      const orders=[submission(f,first),submission(f,second)]
      const results=parallel ? await Promise.all(orders.map(f.book))
        : [await f.book(orders[0]),await f.book(orders[1])]
      const codes=results.map(r=>r.status)
      assert.deepEqual([...codes].sort(),[200,409])
      if(!parallel) assert.equal(codes[0],200)
      singleWinner(f,orders[codes.indexOf(200)].paymentMethod)
      assert.deepEqual((await f.dates()).days,[orders[0].selection.date])
    })
  }
}

for(const method of routes) {
  test('PK04-R02 · '+method+' · Randtage, Einschluss, Nachbarn und andere Burg',async t=>{
    const f=await fixture(t)
    f.faults.stale=true
    const other=method==='direct'?'reserve':'direct'
    assert.equal((await f.book(submission(f,method,30,32))).status,200)
    for(const [a,b] of [[29,30],[32,33],[31,31],[29,33]]) {
      assert.equal((await f.book(submission(f,other,a,b))).status,409)
      singleWinner(f,method)
    }
    assert.deepEqual((await f.dates()).days,[day(30),day(31),day(32)])
    for(const n of [29,33]) assert.equal((await f.book(submission(f,other,n))).status,200)
    assert.equal((await f.book(submission(f,other,30,32,'partyburg'))).status,200)
    assert.equal(f.events.length,4)
  })

  test('PK04-R03 · '+method+' · Antwort verloren und identischer Wiederanlauf',async t=>{
    const f=await fixture(t)
    const order=submission(f,method)
    assert.equal((await f.book(order)).status,200)
    const reference=singleWinner(f,method)
    await f.restart()
    f.faults.stale=true
    const retry=await f.book(order)
    assert.equal(retry.status,200)
    const receipt=method==='direct'?await f.status(order):await retry.json()
    assert.equal(receipt.reference,reference)
    assert.equal((await f.book({...order,values:{...order.values,notes:'geändert'}})).status,409)
    assert.equal(f.orders().length,1)
    assert.equal(singleWinner(f,method),reference)
  })

  test('PK04-R03 · '+method+' · identischer Doppelstart',async t=>{
    const f=await fixture(t)
    f.faults.stale=true
    const order=submission(f,method)
    const replies=await Promise.all([f.book(order),f.book(order)])
    assert.ok(replies.some(r=>r.status===200))
    assert.ok(replies.every(r=>[200,503].includes(r.status)))
    assert.equal((await f.book(order)).status,200)
    assert.equal(f.orders().length,1)
    singleWinner(f,method)
  })

  for(const fault of ['insert','calendarRead','lostInsertReply']) {
    test('PK04-R04 · '+method+' · '+fault+' und Neustart',async t=>{
      const f=await fixture(t)
      const order=submission(f,method)
      f.faults[fault]=fault==='insert'?'test/holds/':true
      assert.equal((await f.book(order)).status,503)
      const lost=fault==='lostInsertReply'
      assert.equal(f.events.length,lost?1:0)
      assert.equal(f.posts.length,0)
      assert.equal(f.attempts.length,0)
      delete f.faults[fault]
      await f.restart()
      if(lost) {
        f.faults.stale=true
        assert.equal((await f.book(submission(f,'direct'))).status,409)
        assert.deepEqual((await f.dates()).days,[order.selection.date])
        f.faults.stale=false
      }
      assert.equal((await f.book(order)).status,200)
      singleWinner(f,method)
    })
  }

  for(const changed of [false,true]) {
    const markerCase=changed?'fremde Referenz':'eigene Referenz'
    test('PK04-R04 · '+method+' · Statusausfall nach Kalendereintrag, veraltete Liste, '+markerCase,async t=>{
      const f=await fixture(t)
      const order=submission(f,method)
      f.faults.reserveWrite=true
      assert.equal((await f.book(order)).status,503)
      assert.equal(f.faults.reserveWrite,undefined)
      const [saved]=f.orders()
      assert.equal(saved.status,'ausstehend')
      assert.ok(await f.env.BUCKET.head('google-events/'+saved.reference))
      assert.deepEqual(effects(f),{reservations:0,events:1,attempts:0,mails:0,checkouts:0})
      await f.restart()
      f.faults.stale=true
      assert.equal((await f.book(submission(f,'reserve'))).status,409)
      if(changed) {
        f.events[0].extendedProperties.private.reservation='TEST-'+randomUUID().toUpperCase()
        assert.ok([409,503].includes((await f.book(order)).status))
        assert.deepEqual(effects(f),{reservations:0,events:1,attempts:0,mails:0,checkouts:0})
        assert.deepEqual((await f.dates()).days,[order.selection.date])
        f.events[0].extendedProperties.private.reservation=saved.reference
      }
      assert.equal((await f.book(order)).status,200)
      assert.equal(singleWinner(f,method),saved.reference)
    })
  }

  test('PK04-R04 · '+method+' · externe Kalendersperre ohne lokalen Auftrag',async t=>{
    const f=await fixture(t)
    f.events.push({summary:'[ALLE] GESPERRT',start:{date:day(30)},end:{date:day(31)}})
    assert.equal((await f.book(submission(f,method))).status,409)
    assert.deepEqual(effects(f),{reservations:0,events:1,attempts:0,mails:0,checkouts:0})
  })

  for(const state of ['expired','failed','canceled']) {
    test('PK04-R05 · '+state+' · Ersatz per '+method+' und verspätete Rückmeldung',async t=>{
      const f=await start(t)
      f.faults.timeout=true
      assert.equal((await f.status()).payment,'unknown')
      await f.restart()
      f.faults.stale=true
      assert.equal((await f.book(submission(f,method))).status,409)
      const old=singleWinner(f,'direct')
      f.faults.timeout=false
      f.payment.status=state
      assert.equal((await f.status()).status,'aufgehoben')
      assert.deepEqual((await f.dates()).days,[])
      assert.equal((await f.book(submission(f,method))).status,200)
      const replacement=f.events[0].extendedProperties.private.reservation
      assert.notEqual(replacement,old)
      const before=effects(f)
      assert.equal((await f.webhook()).status,200)
      f.payment.status='paid'
      await f.webhook()
      assert.equal((await f.status()).payment,'unknown')
      assert.equal((await f.book(submission(f,'reserve'))).status,409)
      assert.deepEqual(effects(f),before)
      assert.equal(f.events[0].extendedProperties.private.reservation,replacement)
      assert.deepEqual((await f.dates()).days,[f.order.selection.date])
    })
  }
}

for(const legacyArray of [false,true]) {
  test('PK04-R04 · Altanfrage '+(legacyArray?'mit zusätzlicher Altsperre':'ohne Sperrliste'),async t=>{
    const f=await fixture(t)
    const store=f.env.BUCKET
    const reference='TEST-'+randomUUID().toUpperCase()
    const {selection:s,values:v}=f.order
    await store.put('test/orders/'+'a'.repeat(64),JSON.stringify({reference,s,v,test:true,status:'reserviert'}))
    if(legacyArray) await store.put('test/holds/'+s.slug,JSON.stringify([
      {reference:'TEST-'+randomUUID().toUpperCase(),date:day(31),endDate:day(31)}
    ]))
    f.faults.stale=true
    assert.equal((await f.book(submission(f,'direct'))).status,409)
    if(legacyArray) assert.equal((await f.book(submission(f,'reserve',31))).status,409)
    assert.deepEqual(effects(f),{reservations:1,events:0,attempts:0,mails:0,checkouts:0})
    assert.equal((await f.book(submission(f,'reserve',32))).status,200)
    await f.restart()
    assert.deepEqual((await f.dates()).days,legacyArray?[day(30),day(31),day(32)]:[day(30),day(32)])
  })
}

for (const variant of ['zusätzliche Sperre','GESPERRT','GESPERRT bei veralteter Liste','transparent']) {
  test('PK04-R04 · Wiederanlauf nach POST mit '+variant,async t=>{
    const f=await fixture(t)
    f.faults.lostInsertReply=true
    assert.equal((await f.book(f.order)).status,503)
    f.faults.lostInsertReply=false
    const saved=structuredClone(f.events[0])
    if (variant==='zusätzliche Sperre') {
      f.events.push({id:'other',summary:'[ALLE] GESPERRT',start:saved.start,end:saved.end})
    } else if (variant==='transparent') f.events[0].transparency='transparent'
    else f.events[0].summary='[MINI] GESPERRT'
    f.faults.stale=variant.endsWith('Liste')
    await f.restart()
    const before=effects(f)
    assert.ok([409,503].includes((await f.book(f.order)).status))
    assert.deepEqual(effects(f),before)
    f.faults.stale=true
    assert.equal((await f.book(submission(f,'reserve'))).status,409)
    f.events.splice(0,f.events.length,saved)
    f.faults.stale=false
    assert.equal((await f.book(f.order)).status,200)
    singleWinner(f,'direct')
  })
}

test('PK04-R04 · Manuelle Fremd-ID ist kein automatisch lösbarer Checkout-Termin',async t=>{
  const f=await fixture(t)
  f.faults.calendarRead=true
  assert.equal((await f.book(f.order)).status,503)
  f.faults.calendarRead=false
  const [{reference}]=f.orders()
  f.events.push({id:'manual',summary:'[MINI] RESERVIERT · Test',description:reference,
    start:{date:day(30)},end:{date:day(31)}})
  assert.equal((await f.book(f.order)).status,409)
  f.faults.stale=true
  assert.equal((await f.book(submission(f,'reserve'))).status,409)
  assert.deepEqual(effects(f),{reservations:0,events:1,attempts:0,mails:0,checkouts:0})
})

test('PK04-R05 · Fehlende Leseberechtigung oder verschwundener Termin ist keine sichere Löschung',async t=>{
  const f=await start(t)
  const saved=f.events.pop()
  f.payment.status='expired'
  assert.equal((await f.webhook()).status,503)
  await f.restart()
  assert.equal((await f.book(submission(f,'reserve'))).status,409)
  f.events.push(saved)
  assert.equal((await f.webhook()).status,200)
  assert.equal((await f.book(submission(f,'reserve'))).status,200)
})
