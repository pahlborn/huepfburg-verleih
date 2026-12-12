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
const origin = 'https://test.invalid'
const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0,10)

test('Paket · Preis, Belegung, Reservierung, Checkout und Bestätigung', async t => {
  assert.ok(readFileSync(resolve(root,'booking-site.mjs')).equals(readFileSync('dist/server/index.js')))
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('CREATE TABLE booking_objects (object_key TEXT PRIMARY KEY, body TEXT, etag TEXT)')
  // Run the real storage adapter against an isolated SQLite dialect shim.
  const store = require('./storage.cjs').bookingStore({
    async execute(sql, params) {
      const stmt = db.prepare(sql.replace('ON DUPLICATE KEY UPDATE','ON CONFLICT(object_key) DO UPDATE SET'))
      if (sql.startsWith('SELECT')) return [stmt.all(...params)]
      try { return [{affectedRows:stmt.run(...params).changes}] }
      catch (e) { if (e.errcode === 1555) e.code='ER_DUP_ENTRY'; throw e }
    }
  })
  const mails = [], payments = [], events = []
  t.mock.method(require('nodemailer'),'createTransport',()=>({sendMail:async msg=>mails.push(msg)}))
  const env = {
    BUCKET:store, ORDER_RECIPIENT:'team@example.invalid', MOLLIE_TEST_KEY:'test_dummy',
    GOOGLE_CALENDAR_SERVICE_ACCOUNT:JSON.stringify({client_email:'test@example.invalid',
      private_key:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'})}),
    sendBookingMail:require('./mailer.cjs').createBookingMailer({SMTP_USER:'mail@example.invalid'},store)
  }
  t.mock.method(globalThis,'fetch',async (target,init={})=>{
    const url=new URL(target)
    if(url.hostname==='oauth2.googleapis.com') return Response.json({access_token:'dummy',expires_in:3600})
    if(url.hostname==='www.googleapis.com'){
      if(init.method==='POST'){
        const event={...JSON.parse(init.body),etag:'v1'}
        events.push(event)
        return Response.json(event)
      }
      const event=events.find(e=>url.pathname.endsWith('/'+e.id))
      if(init.method==='PATCH') Object.assign(event,JSON.parse(init.body))
      return Response.json(event || {accessRole:'writer',items:events})
    }
    if(url.href==='https://api.mollie.com/v2/payments' && init.method==='POST'){
      payments.push(JSON.parse(init.body))
      return Response.json({mode:'test',id:'tr_test',_links:{checkout:{href:origin+'/checkout'}}})
    }
    if(url.href==='https://api.mollie.com/v2/payments/tr_test')
      return Response.json({...payments[0],mode:'test',id:'tr_test',status:'paid'})
    throw Error('Unerwarteter Aufruf')
  })
  const {default:site}=await import(pathToFileURL(resolve(root,'booking-site.mjs')))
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
  for(let i=0;i<2;i++){
    const result=await (await call('/api/mollie/status?vorgang='+order.key)).json()
    assert.equal(result.status,'gebucht')
    assert.equal(result.payment,'paid')
  }
  assert.equal(events.length,1)
  assert.match(events[0].summary,/GEBUCHT/)
  assert.deepEqual(mails.map(m=>m.to.address).sort(),[env.ORDER_RECIPIENT,values.email].sort())
  assert.ok(mails.every(m=>m.subject.startsWith('TEST')))
  const saved=db.prepare("SELECT body FROM booking_objects WHERE object_key LIKE 'test/orders/%'").all()
    .map(row=>JSON.parse(row.body)).find(o=>o.reference===payments[0].metadata.reference)
  assert.equal(saved.paymentDone,true)
  assert.equal(saved.status,'gebucht')
  assert.deepEqual((await store.get('test/payment-queue')).json(),[])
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
