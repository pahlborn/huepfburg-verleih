import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewFixture,day} from './fixture.mjs'

test('A04-R1 · alter Direktwunsch ohne Set oder Notizen erfordert neue Wahl',async t=>{
  const f=await reviewFixture(t)
  f.order.values.surface='hartflaeche'
  f.order.paymentMethod='direct'
  for(const payload of [f.order,{...f.order,paymentMethod:'reserve'}]) {
    const response=await f.book(payload)
    assert.equal(response.status,409)
    assert.equal((await response.json()).code,'RESELECT')
  }
  assert.equal(f.posts.length+f.orders().length+f.events.length+f.mails.length,0)
  assert.equal(f.token(),undefined)
})

for(const [surface,extras,totalCents] of [
  ['rasen',[],16900],['rasen',['safety-set-1'],22700],['hartflaeche',['safety-set-2'],30100]
]) for(const paymentMethod of ['direct','reserve']) {
  test('A04-01 · '+[surface,extras,paymentMethod].join(' '),async t=>{
    const f=await reviewFixture(t)
    f.order.values.surface=surface
    Object.assign(f.order.selection,{extras})
    const response=await f.book({...f.order,totalCents,paymentMethod})
    const result=await response.json()
    if(surface==='hartflaeche'){
      assert.equal(response.status,409)
      assert.equal(result.code,'RESELECT')
      assert.equal(f.posts.length+f.orders().length+f.events.length+f.mails.length,0)
      return
    }
    assert.equal(f.orders()[0].price.totalCents,totalCents)
    if(paymentMethod==='direct') {
      assert.ok(result.checkout)
      assert.equal(f.posts.length,1)
    } else {
      assert.equal((await f.admin('approve',result.reference)).status,200)
      assert.ok(f.token())
      assert.equal(f.posts.length,0)
    }
  })
}

test('A04-02 · stale set price, no review service and empty notes',async t=>{
  const f=await reviewFixture(t)
  f.order.values.surface='hartflaeche'
  assert.equal((await f.book({...f.order,totalCents:30100,paymentMethod:'inquiry'})).status,400)
  const review=f.env.REVIEW
  delete f.env.REVIEW
  assert.equal((await f.book({...f.order,paymentMethod:'direct'})).status,409)
  assert.equal(f.orders().length,0)
  f.env.REVIEW=review
  const result=await (await f.book({...f.order,paymentMethod:'inquiry'})).json()
  assert.equal(result.inquiry,true)
  assert.equal(f.posts.length+f.events.length+f.orders().length,0)
})

for(const variant of ['surface','extras','notes','date']) {
  test('A04-05 · discard approval after change and return to same '+variant,async t=>{
    const f=await reviewFixture(t)
    f.order.values.surface='hartflaeche'
    const {reference}=await (await f.legacyBook(f.order)).json()
    const item=async()=> (await (await f.admin()).json()).items[0]
    const first=await item()
    const proof={selection:first.safety.selection,revision:first.revision,safetyConfirmed:true}
    const approve=data=>f.admin('approve',reference,f.adminKey,data)
    assert.equal((await f.legacyAdmin('approve',reference,f.adminKey,proof)).status,200)
    const token=f.token()
    const [{owner,order}]=await f.env.BUCKET.reviews()
    const save=o=>f.env.BUCKET.put('test/orders/'+owner,JSON.stringify(o))
    if(variant==='surface') order.v.surface='rasen'
    if(variant==='extras') order.s.extras=['safety-set-2']
    if(variant==='notes') order.v.notes='Andere Lösung'
    if(variant==='date') order.s.date=order.s.endDate=day(31)
    // The booking API refuses in-place edits. Simulate a changed record independently.
    assert.equal((await f.book({...f.order,selection:order.s,values:order.v})).status,409)
    await save(order)
    assert.equal((await item()).safety.confirmed,false)
    assert.equal((await (await f.invite('start',token)).json()).phase,'replaced')
    const [changed]=f.orders()
    assert.equal(changed.review.phase,'pending')
    assert.ok(!changed.review.safety)
    changed.s=f.order.selection
    changed.v=f.order.values
    await save(changed)
    await f.restart()
    assert.equal((await approve(proof)).status,409)
    assert.equal((await (await f.invite('start',token)).json()).phase,'replaced')
    const current=await item()
    assert.equal(current.price.totalCents,16900)
    assert.deepEqual(current.extras,[])
    assert.equal(current.conflict,false)
    assert.equal((await approve({...proof,revision:current.revision})).status,409)
    assert.equal(f.token(),token)
    assert.equal(f.events.length,1)
    assert.equal(f.posts.length,0)
  })
}

for(const delta of [-1,0,1]) test('A04-06 · Berlin handover minus three calendar days '+delta+' ms',async t=>{
  const f=await reviewFixture(t)
  f.order.values.surface='hartflaeche'
  const date=day(3)
  f.order.selection.date=f.order.selection.endDate=date
  const hour=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',hourCycle:'h23'})
  const wall=Date.parse(date+'T08:00:00Z')-3*86400000
  let now=wall-(parseInt(hour.format(wall),10)-8)*3600000+delta
  t.mock.method(Date,'now',()=>now)
  await f.legacyBook(f.order)
  const result=await (await f.book(f.order)).json()
  assert.equal(result.callRequested,delta>0)
  const calls=()=>f.mails.filter(m=>m.text.includes('Bitte rufen Sie uns')).length
  assert.equal(calls(),Number(delta>0))
  now=f.orders()[0].review.clock.prepareAt
  await f.tick()
  await f.tick()
  assert.equal(calls(),Number(delta>0)+1)
  assert.equal(f.orders()[0].review.phase,'pending')
  assert.equal(f.orders()[0].review.clock.personal,true)
  assert.equal(f.events.length,1)
  assert.equal(f.posts.length,0)
})

test('A04-07 · pre-review hold remains visible, read-only and bound',async t=>{
  const f=await reviewFixture(t)
  f.order.values.surface='hartflaeche'
  await f.legacyBook(f.order)
  const [{owner,order}]=await f.env.BUCKET.reviews()
  delete order.review
  await f.env.BUCKET.put('test/orders/'+owner,JSON.stringify(order))
  await f.restart()
  const [item]=(await (await f.admin()).json()).items
  assert.equal(item.phase,'legacy')
  assert.deepEqual(item.actions,[])
  assert.match(item.issues.join(' '),/ohne Prüfnachweis/)
  assert.equal((await f.admin('approve',order.reference)).status,404)
  await f.tick()
  assert.equal(f.events.length,1)
  assert.equal(f.posts.length,0)
})

test('A04-07 · missing proof does not unwind or duplicate a running payment',async t=>{
  const f=await reviewFixture(t)
  f.order.values.surface='hartflaeche'
  const {reference}=await (await f.legacyBook(f.order)).json()
  const [item]=(await (await f.admin()).json()).items
  await f.legacyAdmin('approve',reference,f.adminKey,{safetyConfirmed:true,selection:item.safety.selection,revision:item.revision})
  const token=f.token()
  assert.ok((await (await f.legacyInvite('start',token)).json()).checkout)
  const [{owner,order}]=await f.env.BUCKET.reviews()
  delete order.review.safety
  await f.env.BUCKET.put('test/orders/'+owner,JSON.stringify(order))
  f.payments[0].status='pending'
  await f.restart()
  await f.tick()
  await f.invite('start',token)
  assert.equal((await f.admin('reject',reference)).status,409)
  assert.equal(f.orders()[0].review.phase,'paying')
  assert.equal(f.posts.length,1)
  assert.equal(f.events.length,1)
  assert.deepEqual((await f.dates()).days,[f.order.selection.date])
  f.payments[0].status='paid'
  await f.webhook()
  assert.equal(f.orders()[0].status,'gebucht')
})
