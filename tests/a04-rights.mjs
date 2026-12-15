import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {day,reviewFixture} from './fixture.mjs'

async function request(t) {
  const f=await reviewFixture(t)
  f.order.values.surface='hartflaeche'
  f.order.values.notes='Eigene Absicherung telefonisch besprochen.'
  const {reference}=await (await f.book(f.order)).json()
  assert.ok(reference)
  const item=async()=> (await (await f.admin()).json()).items.find(i=>i.reference===reference)
  const proof=async()=>{
    const {revision,safety}=await item()
    assert.ok(safety.required && safety.selection)
    return {revision,safetyConfirmed:true,selection:safety.selection}
  }
  const holds=async()=> (await (await f.env.BUCKET.get('test/holds/mini-zirkus')).json()).entries
  const invitations=()=>f.mails.filter(m=>m.text.includes('/api/einladung#'))
  const approve=(extra,key)=>f.admin('approve',reference,key,extra)
  return {...f,reference,item,proof,holds,invitations,approve}
}

test('A04-03 · Kundenhinweis und alter Freigabedialog ersetzen keine Prüfung', async t=>{
  const f=await request(t)
  assert.equal((await f.approve()).status,409)
  const proof=await f.proof()
  for(const extra of [{safetyConfirmed:false},{safetyConfirmed:'true'},{selection:''},
    {selection:randomUUID()},{revision:proof.revision+1}]) {
    assert.equal((await f.approve({...proof,...extra})).status,409)
  }
  const {phase,safety}=await f.item()
  assert.equal(phase,'pending')
  assert.equal(safety.surface,f.order.values.surface)
  assert.equal(safety.notes,f.order.values.notes)
  assert.equal(safety.confirmed,false)
  assert.equal(f.mails.length,2)
  assert.equal(f.posts.length,0)
  assert.deepEqual((await f.holds()).map(h=>h.reference),[f.reference])
})

test('A04-03 · Leserecht, Bearbeiterwechsel und veraltete Bestätigung', async t=>{
  const f=await request(t)
  const old=await f.proof()
  for(const key of [f.viewerKey,f.order.key,'']) assert.equal((await f.approve(old,key)).status,403)
  f.env.REVIEW.people[1].rights.push('claim')
  assert.equal((await f.admin('claim',f.reference,f.viewerKey)).status,200)
  const current=await f.proof()
  assert.equal((await f.approve(current,f.viewerKey)).status,403)
  assert.equal((await f.approve(current)).status,409)
  assert.equal((await f.admin('claim',f.reference)).status,200)
  assert.equal((await f.approve(old)).status,409)
  assert.equal((await f.item()).safety.confirmed,false)
  assert.equal(f.invitations().length,0)
  assert.equal(f.posts.length,0)
})

test('A04-03/07 · serverseitiger Nachweis, eine Einladung und expliziter Zahlungsstart', async t=>{
  const f=await request(t)
  const proof=await f.proof()
  const before=Date.now()
  assert.equal((await f.approve({...proof,actor:'viewer',at:1})).status,200)
  const after=Date.now()
  await f.restart()
  assert.equal((await f.approve(proof)).status,409)
  await f.tick()
  const {safety}=await f.item()
  assert.equal(safety.confirmed,true)
  assert.equal(safety.actor,'admin')
  assert.ok(safety.at>=before && safety.at<=after)
  assert.equal(safety.selection,proof.selection)
  assert.equal(f.invitations().length,1)
  const token=f.token()
  const info=await (await f.invite('status',token)).json()
  assert.equal(info.phase,'approved')
  assert.equal(info.safety,undefined)
  assert.equal(f.posts.length,0)
  assert.ok((await (await f.invite('start',token)).json()).checkout)
  await f.restart()
  await f.invite('start',token)
  assert.equal(f.posts.length,1)
  f.payments[0].status='paid'
  await f.webhook()
  await f.webhook()
  await f.tick()
  assert.equal(f.orders()[0].status,'gebucht')
  assert.equal(f.orders()[0].paymentDone,true)
  assert.equal(f.events.length,1)
  assert.match(f.events[0].summary,/GEBUCHT/)
  assert.equal(f.mails.length,5)
})

test('A04-04 · Ablehnung löst nur eigene Belegung und versendet genau eine Absage', async t=>{
  const f=await request(t)
  const date=day(45)
  const other=await (await f.book({...f.order,key:randomUUID(),selection:{...f.order.selection,date,endDate:date}})).json()
  assert.ok(other.reference && other.reference!==f.reference)
  const kept=(await f.holds()).filter(h=>h.reference===other.reference)
  assert.equal(kept.length,1)
  assert.equal((await f.admin('reject',f.reference,f.viewerKey)).status,403)
  assert.equal((await f.admin('reject',f.reference)).status,200)
  await f.restart()
  assert.equal((await f.admin('reject',f.reference)).status,409)
  await f.tick()
  assert.deepEqual(await f.holds(),kept)
  assert.deepEqual(f.events.map(e=>e.extendedProperties.private.reservation),[other.reference])
  assert.equal(f.mails.filter(m=>m.to.address===f.order.values.email && m.text.includes(f.reference)
    && m.text.includes('nicht anbieten')).length,1)
  assert.equal(f.invitations().length,0)
  assert.equal(f.posts.length,0)
})

test('A04-07 · bestehende Einladung ohne Prüfnachweis nach Neustart', async t=>{
  const f=await request(t)
  assert.equal((await f.approve(await f.proof())).status,200)
  const old=f.token()
  const [{owner,order}]=await f.env.BUCKET.reviews()
  delete order.review.safety
  await f.env.BUCKET.put('test/orders/'+owner,JSON.stringify(order))
  await f.restart()
  const item=await f.item()
  assert.ok(item.safety.required && !item.safety.confirmed)
  assert.ok(!item.actions.includes('replace'))
  assert.ok(!(await f.admin('replace',f.reference,f.adminKey,{revision:item.revision})).ok)
  for(const action of ['status','start']) {
    const info=await (await f.invite(action,old)).json()
    assert.notEqual(info.phase,'approved')
    assert.ok(!info.checkout)
  }
  await f.tick()
  assert.equal(f.invitations().length,1)
  assert.equal(f.posts.length,0)
  assert.deepEqual((await f.holds()).map(h=>h.reference),[f.reference])
})

test('A04-07 · offene Versandwiederholung ohne Prüfnachweis', async t=>{
  const f=await request(t)
  f.faults.smtp={to:f.order.values.email,error:{responseCode:451}}
  assert.equal((await f.approve(await f.proof())).status,200)
  assert.equal(f.invitations().length,0)
  const [{owner,order}]=await f.env.BUCKET.reviews()
  assert.ok(order.review.outbox.some(e=>e.kind==='invite'))
  delete order.review.safety
  await f.env.BUCKET.put('test/orders/'+owner,JSON.stringify(order))
  const attempts=f.attempts.length
  await f.restart()
  await f.tick()
  await f.tick()
  assert.equal(f.attempts.length,attempts)
  assert.equal(f.invitations().length,0)
  assert.equal(f.posts.length,0)
  assert.deepEqual((await f.holds()).map(h=>h.reference),[f.reference])
})
