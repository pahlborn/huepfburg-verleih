import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewFixture} from './fixture.mjs'

const H = 3600000
async function open(t) {
  const f = await reviewFixture(t)
  let now = Date.now()
  t.mock.method(Date,'now',()=>now)
  const {reference} = await (await f.book(f.order)).json()
  assert.ok(reference)
  assert.equal(f.mails.length,2)
  const clock = f.orders()[0].review.clock
  return {...f, reference, clock, set:value=>{now=value}}
}

for (const stage of ['day4','preparation']) {
  test('A23 A36 · decision one minute before '+stage+' suppresses stale jobs',async t=>{
    const f = await open(t)
    f.set(f.clock.dueAt)
    await f.tick()
    assert.equal(f.mails.length,4)
    const boundary = stage==='day4' ? f.clock.dueAt + 24*H : f.clock.prepareAt
    f.set(boundary-60000)
    assert.equal((await f.admin('reject',f.reference)).status,200)
    const sent = f.mails.length
    const calendar = f.reminders.size
    f.set(boundary)
    await f.restart()
    await f.tick()
    f.set(boundary+H)
    await f.tick()
    assert.equal(f.mails.length,sent)
    assert.equal(f.reminders.size,calendar)
    assert.equal(f.events.length,0)
    assert.deepEqual((await f.dates()).days,[])
  })
}

test('A23 · replacement of deadline invalidates old reminders after restart',async t=>{
  const f = await open(t)
  const dueAt = f.clock.dueAt+8*H
  assert.equal((await f.admin('replan',f.reference,f.adminKey,{dueAt})).status,200)
  const sent = f.mails.length
  await f.restart()
  f.set(f.clock.dueAt-24*H)
  await f.tick()
  assert.equal(f.mails.length,sent)
  f.set(dueAt-24*H)
  await f.tick()
  await f.tick()
  assert.equal(f.mails.length,sent+1)
  assert.equal(f.mails.at(-1).to.address,f.env.ORDER_RECIPIENT)
})

for (const lost of [false,true]) {
  test('A21 A35 A36 · preparation SMTP '+(lost?'response lost':'refused before acceptance'),async t=>{
    const f = await open(t)
    const trusted = f.env.REVIEW.trustedEmail
    f.faults.smtp = {to:trusted,accepted:lost,error:lost
      ? {code:'ETIMEDOUT',command:'DATA'}
      : {code:'EMESSAGE',command:'DATA',responseCode:451}}
    f.set(f.clock.prepareAt)
    await f.tick()
    assert.equal(f.mails.length,lost?5:4)
    await f.restart()
    await f.tick()
    await f.tick()
    const attempts = f.attempts.filter(m=>m.to.address===trusted)
    assert.equal(attempts.length,lost?1:2)
    assert.equal(new Set(attempts.map(m=>m.messageId)).size,1)
    assert.deepEqual(f.mails.slice(2).map(m=>m.to.address).sort(),
      [f.order.values.email,f.env.ORDER_RECIPIENT,trusted].sort())
    const message = f.mails.slice(2).find(m=>m.to.address===f.order.values.email)
    assert.match(message.text,/rufen Sie uns/i)
    assert.doesNotMatch(message.text,/dringend|Zahlung|https?:/i)
    assert.equal(f.events.length,1)
    assert.equal(f.posts.length,0)
    assert.equal((await f.dates()).days.length,1)
  })
}
