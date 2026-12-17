import safety from '../worker/safety.js'
import ts from 'typescript'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

// Payment boundary only. The caller has already checked the invitation,
// serialized first start and stored the order. No real network in this VM.
const source = readFileSync(new URL('../worker/direct-payment.js',import.meta.url),'utf8')
// Use the same rule as the packaged Worker in this provider-only VM.
function compile(name,require) {
  const text=readFileSync(new URL('../lib/'+name+'.ts',import.meta.url),'utf8')
  const source=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const exports={}
  runInNewContext(source,{exports,require})
  return exports
}
const validation=compile('booking-validation',()=>compile('site-config'))
function setup() {
  const origin='https://example.invalid'
  const order={test:true,reference:'TEST-'+crypto.randomUUID().toUpperCase(),castle:'Mini',
    paymentMethod:'invitation',review:{phase:'paying'},status:'reserviert',
    price:{totalCents:16900,depositCents:10000},s:{date:'2027-06-01',endDate:'2027-06-01',extras:[]},
    v:{email:'a@example.invalid',surface:'rasen'},checkoutStartedAt:Date.now(),checkoutOrigin:origin}
  order.digest=createHash('sha256').update(JSON.stringify([order.s,order.v,order.price.totalCents])).digest('hex')
  const owner='a'.repeat(64), key='test/orders/'+owner
  const records=new Map()
  const store={
    async get(k) { return records.get(k) },
    async put(k,text,{onlyIf}={}) {
      const current=records.get(k)
      if (onlyIf?.has('If-None-Match') && current) return null
      if (onlyIf?.has('If-Match') && onlyIf.get('If-Match')!=='"'+current?.etag+'"') return null
      const record={etag:crypto.randomUUID(),json:()=>JSON.parse(text)}
      records.set(k,record)
      return record
    }
  }
  store.put(key,JSON.stringify(order))
  const env={BUCKET:store,MOLLIE_TEST_KEY:'test_dummy',ORDER_RECIPIENT:'team@example.invalid'}
  const posts=[], mails=[], calendar=[], releases=[], faults={}
  const payment={id:'tr_A',mode:'test',status:'open',_links:{checkout:{href:origin+'/checkout'}}}
  async function fetch(url,options) {
    if (options.method==='POST') {
      assert.equal(url,'https://api.mollie.com/v2/payments')
      assert.equal(options.headers['Idempotency-Key'],order.reference)
      const body=JSON.parse(options.body)
      assert.deepEqual(body.amount,{value:'169.00',currency:'EUR'})
      assert.equal(body.redirectUrl,origin+'/api/einladung#demo')
      if (posts.length) assert.deepEqual(body,posts[0])
      posts.push(body)
      Object.assign(payment,body)
      if (faults.lost) throw Error('Antwortverlust')
    } else assert.equal(url,'https://api.mollie.com/v2/payments/'+payment.id)
    return Response.json(payment)
  }
  const updateCalendar=async(e,o,paid)=>{calendar.push(paid)}
  const sendNotice=async(e,o,kind)=>{mails.push(kind);return 'zum Versand angenommen'}
  function worker() {
    const module={exports:{}}
    runInNewContext(source,{module,Date,fetch,URL,Headers,AbortSignal,
      require:name=>name==='@/lib/booking-validation'?validation:name==='safety'?safety:({changeHold:async(s,o,add)=>releases.push([o.reference,add])})})
    return module.exports
  }
  const check=(start=false)=>worker().invitationPayment(env,records.get(key).json(),owner,'demo',origin,updateCalendar,sendNotice,start)
  const webhook=()=>worker().reconcile(env,payment.id,updateCalendar,sendNotice)
  return {env,check,webhook,posts,mails,calendar,releases,payment,faults,order,
    saved:()=>records.get(key).json(),queue:()=>records.get('test/payment-queue')?.json()}
}

test('TC-005/007/009/018 · Wiederaufnahme, später Erfolg und parallele Webhooks',async()=>{
  const f=setup()
  assert.equal((await f.check()).payment,'unknown')
  assert.equal(f.posts.length,0)
  assert.equal((await f.check(true)).checkout,'https://example.invalid/checkout')
  assert.equal((await f.check()).checkout,'https://example.invalid/checkout')
  await Promise.all([f.check(true),f.check(true)])
  assert.equal(f.posts.length,1)
  assert.deepEqual(f.queue(),[f.payment.id])
  for (const status of ['pending','authorized','unbekannt']) {
    f.payment.status=status
    assert.equal((await f.check()).checkout,undefined)
    assert.equal(f.saved().status,'reserviert')
    assert.equal(f.calendar.length+f.mails.length+f.releases.length,0)
  }
  f.payment.status='paid'
  await Promise.all([f.webhook(),f.webhook(),f.check()])
  assert.equal((await f.check(true)).status,'gebucht')
  assert.deepEqual(f.calendar,[true])
  assert.deepEqual(f.mails,['bezahlt-kunde','bezahlt-vermieter'])
  assert.deepEqual(f.queue(),[])
  assert.equal(f.posts.length,1)
})

test('TC-018 · Antwortverlust, Neustart und authentifizierter Webhook ohne gespeicherte ID',async()=>{
  const f=setup()
  f.faults.lost=true
  await assert.rejects(f.check(true),/Antwortverlust/)
  assert.equal((await f.check()).payment,'unknown')
  f.payment.status='paid'
  await f.webhook()
  assert.equal(f.saved().status,'gebucht')
  assert.equal(f.posts.length,1)
  assert.equal(f.mails.length,2)
})

test('TC-019/020/036 · Abweichung hält, erst endgültig abgelaufene Zahlung löst, späte Gutschrift verdrängt niemanden',async()=>{
  const f=setup()
  await f.check(true)
  f.payment.status='expired'
  f.payment.amount.value='1.00'
  await assert.rejects(f.webhook(),/stimmen nicht/)
  assert.equal(f.releases.length,0)
  f.payment.amount.value='169.00'
  await f.webhook()
  assert.deepEqual(f.releases,[[f.order.reference,false]])
  f.payment.status='paid'
  await f.webhook()
  assert.equal((await f.check(true)).payment,'unknown')
  assert.equal(f.saved().status,'aufgehoben')
  assert.equal(f.mails.length,0)
  assert.deepEqual(f.calendar,[false])
  assert.equal(f.posts.length,1)
})

test('TC-007 · Auch bei zwei Erststarts bleibt derselbe Idempotenzschlüssel und Checkout wirksam',async()=>{
  const f=setup()
  // Stress the provider boundary directly without the outer submission lease.
  const results=await Promise.all([f.check(true),f.check(true)])
  assert.ok(results.some(result=>result.checkout))
  assert.equal(new Set(results.flatMap(result=>result.checkout?[result.checkout]:[])).size,1)
  assert.deepEqual(f.queue(),[f.payment.id])
  assert.equal(f.saved().payment.id,f.payment.id)
  assert.equal(f.mails.length,0)
})

test('TC-009 · Bei Antwortverlust nur explizite Wiederholung mit gleicher Zahlungsanforderung',async()=>{
  const f=setup()
  f.faults.lost=true
  await assert.rejects(f.check(true),/Antwortverlust/)
  f.faults.lost=false
  assert.equal((await f.check()).payment,'unknown')
  assert.equal(f.posts.length,1)
  assert.equal((await f.check(true)).payment,'open')
  assert.equal(f.posts.length,2)
  assert.deepEqual(f.posts[0],f.posts[1])
  assert.deepEqual(f.queue(),[f.payment.id])
})

test('TC-018 · Kein erneuter POST bei ungeklärtem Versuch außerhalb des Replayfensters',async t=>{
  const f=setup()
  f.faults.lost=true
  await assert.rejects(f.check(true),/Antwortverlust/)
  f.faults.lost=false
  t.mock.method(Date,'now',()=>f.order.checkoutStartedAt+59*60000)
  await assert.rejects(f.check(true),/manuell prüfen/)
  assert.equal(f.posts.length,1)
  assert.equal(f.saved().status,'reserviert')
  assert.equal(f.releases.length,0)
})
