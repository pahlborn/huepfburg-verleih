import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {reviewFixture,day,origin} from './fixture.mjs'

// Only synthetic inputs, against the same packaged HTTP boundary as booking.mjs.
const holdsKey='test/holds/mini-zirkus'
const holds=async f=>(await (await f.env.BUCKET.get(holdsKey)).json()).entries
const customer=f=>f.mails.filter(m=>m.to.address===f.order.values.email)
const invitations=f=>customer(f).filter(m=>m.text.includes('/api/einladung#'))
const forbidden=response=>assert.ok([401,403].includes(response.status),'access denied, got '+response.status)

async function request(t) {
  const f=await reviewFixture(t)
  const response=await f.book({...f.order,paymentMethod:'reserve'})
  assert.equal(response.status,200)
  const {reference}=await response.json()
  assert.ok(reference)
  assert.equal(customer(f).length,1)
  assert.deepEqual((await holds(f)).map(h=>h.reference),[reference])
  return {...f,reference}
}

test('A25 · reference, notification and list access grant no decision rights',async t=>{
  const f=await request(t)
  const before=f.orders()
  const ref=f.reference
  for (const key of ['',ref,f.order.key,f.env.REVIEW.trustedEmail]) {
    assert.equal(typeof key,'string')
    const response=await f.admin('list',ref,key)
    forbidden(response)
    assert.ok(!(await response.text()).includes(ref))
    forbidden(await f.admin('approve',ref,key))
  }
  const viewer=await f.admin('list',ref,f.viewerKey)
  assert.equal(viewer.status,200)
  assert.ok((await viewer.json()).items.some(i=>i.reference===ref))
  for (const action of ['claim','approve','reject','replace','replan']) {
    forbidden(await f.admin(action,ref,f.viewerKey,{rights:[action],id:'operator',dueAt:Date.now()+3600000}))
  }
  assert.deepEqual(f.orders(),before)
  assert.equal(customer(f).length,1)
  assert.equal(f.posts.length,0)
  assert.equal((await f.admin('claim',ref)).status,200)
})

test('PK-08 · removing one right takes effect without a restart',async t=>{
  const f=await request(t)
  const actor=f.env.REVIEW.people.find(p=>p.rights.includes('approve'))
  actor.rights=actor.rights.filter(r=>r!=='approve')
  forbidden(await f.admin('approve',f.reference))
  assert.equal(customer(f).length,1)
  assert.equal((await f.admin('reject',f.reference)).status,200)
  assert.deepEqual(await holds(f),[])
})

for (const first of ['approve','reject']) {
  test('PK-08-N · parallel decisions, '+first+' submitted first, then restart',async t=>{
    const f=await request(t)
    const second=first==='approve'?'reject':'approve'
    const results=await Promise.all([first,second].map(a=>f.admin(a,f.reference)))
    assert.equal(results.filter(r=>r.status===200).length,1)
    const approved=results[first==='approve'?0:1].status===200
    await f.restart()
    assert.ok(!(await f.admin(approved?'reject':'approve',f.reference)).ok)
    await f.tick()
    assert.equal(invitations(f).length,approved?1:0)
    assert.equal(customer(f).length,2)
    assert.equal(f.posts.length,0)
    assert.deepEqual((await holds(f)).map(h=>h.reference),approved?[f.reference]:[])
    assert.equal((await f.dates()).days.includes(f.order.selection.date),approved)
  })
}

for(const variant of ['price','calendar','overlap']) {
  test('PK-08 · recheck '+variant+' immediately before approval',async t=>{
    const f=await request(t)
    const store=f.env.BUCKET
    if(variant==='price'){
      const key='test/orders/'+createHash('sha256').update(f.order.key).digest('hex')
      const order=await (await store.get(key)).json()
      order.price.totalCents++
      await store.put(key,JSON.stringify(order))
    } else if(variant==='calendar'){
      const {date}=f.order.selection
      const end=new Date(Date.parse(date)+86400000).toISOString().slice(0,10)
      f.events.push({id:'other',summary:'[ALLE] GESPERRT',start:{date},end:{date:end}})
    } else {
      const entries=await holds(f)
      entries.push({...entries[0],reference:'TEST-'+randomUUID().toUpperCase()})
      await store.put(holdsKey,JSON.stringify({version:2,entries}))
    }
    const before=await holds(f)
    const response=await f.admin('approve',f.reference)
    assert.equal(response.status,409)
    assert.deepEqual(await holds(f),before)
    assert.equal(customer(f).length,1)
    assert.equal(f.posts.length,0)
  })
}

test('TC-007/008/009 · replaced link, simultaneous starts, reopen and delayed payment notice',async t=>{
  const f=await request(t)
  assert.equal((await f.admin('approve',f.reference)).status,200)
  const old=f.token()
  forbidden(await f.admin('replace',f.reference,old))
  const revision=(await (await f.admin()).json()).items[0].revision
  assert.equal((await f.admin('replace',f.reference,f.adminKey,{revision})).status,200)
  assert.equal((await f.admin('replace',f.reference,f.adminKey,{revision})).status,409)
  const current=f.token()
  assert.ok(current && old && old!==current)
  for(const token of [old,f.reference,f.order.key]){
    const response=await f.invite('start',token)
    assert.ok(!(await response.text()).includes('/checkout'))
  }
  for(const r of await Promise.all([f.invite('status',current),f.invite('status',current)])){
    assert.equal(r.status,200)
  }
  assert.equal(f.posts.length,0)
  const starts=await Promise.all([f.invite('start',current),f.invite('start',current)])
  assert.ok(starts.some(r=>r.ok))
  assert.equal(f.payments.length,1)
  const [payment]=f.payments
  assert.equal(payment.metadata.reference,f.reference)
  await f.restart()
  const resumed=await f.invite('start',current)
  assert.equal((await resumed.json()).checkout,payment._links.checkout.href)
  payment.status='paid'
  const sent=f.mails.length
  await Promise.all([f.webhook(),f.invite('status',current)])
  await f.webhook()
  await f.invite('start',old)
  await f.invite('start',current)
  assert.equal(f.posts.length,1)
  assert.equal(f.orders()[0].status,'gebucht')
  assert.equal(f.events.filter(e=>e.summary.includes('GEBUCHT')).length,1)
  assert.deepEqual(f.mails.slice(sent).map(m=>m.to.address).sort(),[f.env.ORDER_RECIPIENT,f.order.values.email].sort())
})

test('PK-09-N · invitation remains bound to its own request and amount',async t=>{
  const f=await request(t)
  const other={...f.order,key:randomUUID(),selection:{...f.order.selection,date:day(35),endDate:day(35)}}
  const foreign=await f.book(other)
  assert.equal(foreign.status,200)
  const {reference}=await foreign.json()
  assert.ok(reference && reference!==f.reference)
  assert.equal((await f.admin('approve',f.reference)).status,200)
  const token=f.token()
  const response=await f.request(new Request(origin+'/api/invite',{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({action:'start',token,reference,key:other.key,totalCents:1})
  }))
  // Reject extraneous fields or ignore them and rely entirely on the signed invitation.
  assert.ok(response.ok || [400,403,409,422].includes(response.status))
  assert.ok(!(await response.text()).includes(reference))
  if (!f.payments.length) assert.equal((await f.invite('start',token)).status,200)
  assert.equal(f.posts.length,1)
  assert.equal(f.payments[0].metadata.reference,f.reference)
  assert.deepEqual(f.payments[0].amount,{currency:'EUR',value:'169.00'})
  assert.equal((await f.admin('reject',reference)).status,200)
  assert.deepEqual((await holds(f)).map(h=>h.reference),[f.reference])
  assert.equal(f.events.length,1)
  assert.equal(f.events[0].extendedProperties.private.reservation,f.reference)
})

for (const paymentMethod of ['reserve','direct']) {
  test('PK-04 · approval retains exclusive hold against '+paymentMethod+' despite stale calendar',async t=>{
    const f=await request(t)
    assert.equal((await f.admin('approve',f.reference)).status,200)
    await f.restart()
    f.faults.stale=true
    const before=f.mails.length
    const duplicate=await f.book({...f.order,key:randomUUID(),paymentMethod})
    assert.equal(duplicate.status,409)
    assert.equal((await duplicate.json()).code,'availability')
    assert.deepEqual((await holds(f)).map(h=>h.reference),[f.reference])
    assert.equal(f.events.length,1)
    assert.equal(f.mails.length,before)
    assert.equal(f.posts.length,0)
  })
}
