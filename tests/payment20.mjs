// #66 · Prepare prior bookings with the immutable predecessor package.
// Every status read, repeat and reconciliation below uses the new Worker.
import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,reviewFixture,origin} from './fixture.mjs'

const options=[
  ['hartflaeche','safety-set-2',30100],
  ['rasen','schallschutz',18400],
  ['sonstiges',null,16900]
]

function select(f,surface,extra,totalCents) {
  f.order.values.surface=surface
  f.order.values.notes='Synthetische Altanfrage'
  f.order.selection.extras=extra?[extra]:[]
  f.order.totalCents=totalCents
}

for(const [surface,extra,price] of options) {
  test('HB20 · direkter Altlink, Wiederholung und Abgleich · '+surface, async t=>{
    const f=await fixture(t)
    select(f,surface,extra,price)
    assert.equal((await f.legacyBook(f.order)).status,200)
    assert.equal(f.payments.length,1)
    const [existing]=f.orders()
    assert.equal(existing.status,'reserviert')
    await f.restart()
    const replay=await (await f.book(f.order)).json()
    assert.equal(replay.checkout,origin+'/zahlung/?vorgang='+f.order.key)
    f.faults.timeout=true
    assert.deepEqual(await f.status(),{reference:existing.reference,status:'reserviert',payment:'unknown'})
    f.faults.timeout=false
    assert.deepEqual(await f.status(),{reference:existing.reference,status:'reserviert',payment:'open'})
    assert.equal(f.events.length,1)
    f.payments[0].status='paid'
    await f.status()
    await f.webhook()
    await f.checkPaid()
    assert.equal(f.posts.length,1)
  })

  test('HB20 · Alt-Einladung ohne Zahlungsbeginn bleibt gesperrt · '+surface,async t=>{
    const f=await reviewFixture(t)
    select(f,surface,extra,price)
    const {reference}=await (await f.legacyBook(f.order)).json()
    assert.equal((await f.legacyAdmin('approve',reference)).status,200)
    const old=f.token(),before=f.orders(),sent=f.mails.length
    assert.ok(old)
    await f.restart()
    for(const action of ['status','start']) {
      const response=await f.invite(action,old)
      assert.equal(response.status,409)
      assert.equal((await response.json()).checkout,undefined)
    }
    assert.equal((await f.admin('replace',reference,f.adminKey,{revision:1})).status,409)
    await f.tick()
    assert.deepEqual(f.orders(),before)
    assert.equal(f.events.length,1)
    assert.equal(f.posts.length,0)
    assert.equal(f.mails.length,sent)
  })
}

for(const lost of [false,true]) test('HB20 · S2-Einladung mit bestehendem Zahlungsversuch, ID-Verlust '+lost,async t=>{
  const f=await reviewFixture(t)
  select(f,'hartflaeche','safety-set-2',30100)
  const {reference}=await (await f.legacyBook(f.order)).json()
  assert.equal((await f.legacyAdmin('approve',reference)).status,200)
  const old=f.token()
  if(lost) f.faults.insert='test/checkout/'
  await f.legacyInvite('start',old)
  assert.equal(f.posts.length,1)
  assert.equal(f.orders()[0].review.phase,'paying')
  await f.restart()
  for(const action of ['status','start']) {
    const response=await (await f.invite(action,old)).json()
    assert.equal(response.phase,'paying')
    assert.equal(response.checkout,undefined)
  }
  assert.equal(f.posts.length,1)
  assert.equal(f.events.length,1)
  f.payments[0].status='paid'
  await f.webhook()
  await f.webhook()
  assert.equal((await (await f.invite('status',old)).json()).phase,'booked')
  assert.equal(f.orders()[0].paymentDone,true)
  assert.equal(f.events.length,1)
  assert.equal(f.posts.length,1)
})

test('HB20 · Direktzahlung mit verlorener ID wird nicht erneut erzeugt',async t=>{
  const f=await fixture(t)
  select(f,'hartflaeche','safety-set-2',30100)
  f.faults.insert='test/checkout/'
  await f.legacyBook(f.order)
  assert.equal(f.orders()[0].status,'reserviert')
  await f.restart()
  await f.book(f.order)
  assert.equal((await f.status()).payment,'unknown')
  assert.equal(f.posts.length,1)
  f.payments[0].status='paid'
  await f.webhook()
  await f.checkPaid()
})
