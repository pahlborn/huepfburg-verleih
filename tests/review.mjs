import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {reviewFixture} from './fixture.mjs'

async function open(t) {
  const f=await reviewFixture(t)
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const {reference}=await (await f.book(f.order)).json()
  assert.ok(reference)
  assert.equal(f.mails.length,2)
  assert.equal(f.events.length,1)
  assert.equal(f.orders()[0].review.phase,'pending')
  return {...f,reference,set:n=>{now=n}}
}

test('TC-005/018 · explicit payment, pending past expiry, then paid once',async t=>{
  const f=await open(t)
  await f.admin('approve',f.reference)
  const token=f.token()
  const info=await (await f.invite('status',token)).json()
  assert.equal(info.phase,'approved')
  assert.equal(f.posts.length,0)
  assert.equal(info.price.totalCents,16900)
  assert.equal(info.price.depositCents,10000)
  f.set(info.expiresAt-1)
  assert.ok((await (await f.invite('start',token)).json()).checkout)
  f.payments[0].status='pending'
  f.set(info.expiresAt+1)
  await f.restart()
  await f.tick()
  assert.equal((await f.dates()).days.length,1)
  assert.equal(f.payments[0].amount.value,'169.00')
  f.payments[0].status='paid'
  await f.webhook()
  await f.tick()
  assert.equal((await (await f.invite('status',token)).json()).phase,'booked')
  assert.equal(f.mails.length,5)
  assert.match(f.events[0].summary,/GEBUCHT/)
})

for (const delta of [0,1]) test('TC-017/019/020/036 · expiry +'+delta+'ms and rebooking',async t=>{
  const f=await open(t)
  await f.admin('approve',f.reference)
  const old=f.token()
  f.set(f.orders()[0].review.expiresAt+delta)
  if(delta) await f.tick()
  assert.equal((await (await f.invite('start',old)).json()).phase,'expired')
  assert.equal(f.mails.length,3)
  assert.equal(f.posts.length,0)
  assert.equal(f.events.length,0)
  const next=await (await f.book({...f.order,key:randomUUID()})).json()
  assert.ok(next.reference && next.reference!==f.reference)
  await f.invite('start',old)
  assert.equal(f.events[0].extendedProperties.private.reservation,next.reference)
  assert.equal(f.posts.length,0)
})

test('TC-006 · failure before calendar deletion, retry after restart',async t=>{
  const f=await open(t)
  f.faults.calendar=true
  await f.admin('reject',f.reference)
  assert.equal((await f.dates()).days.length,1)
  assert.equal((await f.admin('approve',f.reference)).status,409)
  delete f.faults.calendar
  await f.restart()
  await f.tick()
  await f.tick()
  assert.equal(f.mails.length,3)
  assert.equal(f.events.length,0)
  assert.equal((await f.dates()).days.length,0)
  assert.equal(f.posts.length,0)
})

test('A21/24/35/36 · durable stages, concurrent runs and selective calendar retry',async t=>{
  const f=await open(t)
  const {dueAt,prepareAt}=f.orders()[0].review.clock
  assert.equal(f.reminders.size,1)
  f.set(dueAt)
  await Promise.all([f.tick(),f.tick()])
  await f.restart()
  await f.tick()
  assert.equal(f.mails.length,4)
  f.set(dueAt+86400000)
  await f.tick()
  assert.equal(f.mails.length,7)
  f.faults.reminder=true
  f.set(prepareAt)
  await f.tick()
  assert.equal(f.mails.length,10)
  delete f.faults.reminder
  await f.tick()
  assert.equal(f.mails.length,10)
  assert.equal(f.reminders.size,5)
  assert.equal(f.events.length,1)
})

for(const recipient of ['customer','operator']) test('PK-03 · no obsolete '+recipient+' receipt after decision',async t=>{
  const f=await reviewFixture(t)
  const to=recipient==='operator'?f.env.ORDER_RECIPIENT:f.order.values.email
  f.faults.smtp={to,error:{responseCode:451}}
  const {reference}=await (await f.book(f.order)).json()
  assert.equal(f.mails.length,1)
  await f.admin('reject',reference)
  await f.restart()
  await f.tick()
  assert.equal(f.mails.length,2)
  assert.equal(f.mails.at(-1).subject.includes('Ihre Anfrage'),true)
})

test('A25 · separate identities, authorization and scheduler boundary',async t=>{
  const f=await open(t)
  f.env.reviewTick=false
  assert.ok(!(await f.tick()).ok)
  f.env.REVIEW.people[1].id=f.env.REVIEW.people[0].id
  assert.equal((await f.admin('claim',f.reference)).status,403)
  assert.equal(f.orders()[0].review.assigned,null)
})

test('PK-03 · retry only failed operator receipt and keep one booking',async t=>{
  const f=await reviewFixture(t)
  f.faults.smtp={to:f.env.ORDER_RECIPIENT,error:{responseCode:451}}
  const {reference}=await (await f.book(f.order)).json()
  assert.equal(f.mails.length,1)
  assert.equal((await (await f.admin()).json()).items[0].reference,reference)
  await f.restart()
  await f.tick()
  assert.equal((await (await f.book(f.order)).json()).reference,reference)
  assert.equal(f.mails.length,2)
  assert.equal(f.events.length,1)
  assert.ok(f.mails.at(-1).text.includes('/api/pruefen'))
})

test('A25 · authorized handover recovers a case without expanding claim rights',async t=>{
  const f=await open(t)
  f.env.REVIEW.people[1].rights.push('claim')
  assert.equal((await f.admin('claim',f.reference,f.viewerKey)).status,200)
  assert.equal((await f.admin('approve',f.reference,f.viewerKey)).status,403)
  assert.equal((await f.admin('claim',f.reference)).status,200)
  assert.equal((await f.admin('approve',f.reference)).status,200)
  assert.deepEqual(f.orders()[0].review.history.map(h=>h.actor),['viewer','admin','admin'])
})

test('TC-006 · confirmed deletion survives a failed local release',async t=>{
  const f=await open(t)
  f.faults.release=true
  await f.admin('reject',f.reference)
  assert.equal(f.events.length,0)
  assert.equal((await f.dates()).days.length,1)
  await f.restart()
  await f.tick()
  assert.equal((await f.dates()).days.length,0)
  assert.equal(f.mails.length,3)
})

test('TC-006 · lost DELETE response and 404 keep the hold and expose a follow-up',async t=>{
  const f=await open(t)
  f.faults.lostDeleteReply=true
  await f.admin('reject',f.reference)
  await f.restart()
  await f.tick()
  const item=(await (await f.admin()).json()).items[0]
  assert.equal(item.phase,'rejected')
  assert.ok(item.issues.some(i=>i.includes('Belegung')))
  assert.equal(f.events.length,0)
  assert.equal((await f.dates()).days.length,1)
  assert.equal(f.mails.filter(m=>m.subject.includes('Ihre Anfrage')).length,1)
})

test('TC-022 · invitation mail and status have the same Berlin deadline across DST',async t=>{
  const future=new Date().getUTCFullYear()+1
  const lastSunday=new Date(Date.UTC(future,2,31))
  lastSunday.setUTCDate(31-lastSunday.getUTCDay())
  const now=lastSunday.getTime()-12*3600000
  t.mock.timers.enable({apis:['Date'],now})
  const f=await reviewFixture(t)
  f.reference=(await (await f.book(f.order)).json()).reference
  await f.admin('approve',f.reference)
  const item=await (await f.invite('status',f.token())).json()
  assert.equal(item.expiresAt,now+86400000)
  assert.ok(f.mails.at(-1).text.includes('14:00:00'))
})
