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

const refused = to => ({to,error:{code:'EMESSAGE',command:'DATA',responseCode:451}})
async function dayFour(t,kind,mode) {
  const f = await open(t)
  const day4 = f.clock.dueAt + 24*H
  f.set(f.clock.dueAt)
  assert.ok((await f.tick()).ok)
  const to = kind==='trusted' ? f.env.REVIEW.trustedEmail : f.order.values.email
  if(mode==='refused') f.faults.smtp=refused(to)
  if(mode==='unknown') f.faults.smtp={to,accepted:true,error:{code:'ETIMEDOUT',command:'DATA'}}
  f.set(day4)
  assert.ok((await f.tick()).ok)
  const id = f.attempts.find(m=>m.messageId.includes('-'+kind+'-') && m.messageId.includes(String(day4)))?.messageId
  assert.ok(id)
  const deliveries = () => f.mails.filter(m=>m.messageId===id && m.to.address===to).length
  const attempts = () => f.attempts.filter(m=>m.messageId===id).length
  const queued = () => f.orders()[0].review.outbox.some(e=>id.includes(e.id))
  assert.equal(queued(),mode!=='success')
  assert.equal(deliveries(),mode==='refused'?0:1)
  f.set(day4+60000)
  return {...f,day4,to,deliveries,attempts,queued}
}

for(const kind of ['trusted','delay']) {
  for(const mode of ['control','refused','success','unknown']) {
    test('A23/A24-R1 · '+kind+' · '+mode,async t=>{
      const f=await dayFour(t,kind,mode==='control'?'refused':mode)
      const replan=mode!=='control'
      const dueAt=replan ? f.day4+60000+30*H : f.day4+24*H
      if(replan) assert.equal((await f.admin('replan',f.reference,f.adminKey,{dueAt})).status,200)
      await f.restart()
      for(const at of [f.day4+60000,dueAt-24*H,dueAt-6*H,dueAt-H,dueAt,dueAt]) {
        if(at<=f.day4) continue
        f.set(at)
        assert.ok((await f.tick()).ok)
      }
      assert.equal(f.deliveries(),1)
      assert.equal(f.attempts(),['unknown','success'].includes(mode)?1:2)
      assert.equal(f.queued(),mode==='unknown')
      assert.equal(f.mails.filter(m=>m.to.address===f.env.REVIEW.trustedEmail).length,1)
      assert.equal(f.mails.filter(m=>m.messageId.includes('-delay-')).length,3)
      assert.equal(f.events.length,1)
      assert.equal(f.posts.length,0)
    })
  }

  for(const stop of ['preparation','reject']) {
    test('A23/A24-R1 · '+kind+' · retry still refused before '+stop,async t=>{
      const f=await dayFour(t,kind,'refused')
      f.faults.smtp=refused(f.to)
      const dueAt=f.clock.prepareAt
      assert.equal((await f.admin('replan',f.reference,f.adminKey,{dueAt})).status,200)
      assert.equal(f.queued(),true)
      await f.restart()
      if(stop==='reject') {
        f.set(dueAt-60000)
        assert.equal((await f.admin('reject',f.reference)).status,200)
      }
      f.set(dueAt)
      await f.tick()
      await f.tick()
      assert.equal(f.deliveries(),0)
      assert.equal(f.attempts(),2)
      assert.equal(f.queued(),false)
      assert.equal(f.mails.filter(m=>m.messageId.includes('-preparation-')).length,stop==='reject'?0:3)
    })
  }
}

for(const kind of ['reminder','extension']) {
  test('A23/A24-R1 · discard superseded '+kind+' after refusal',async t=>{
    const f=await open(t)
    f.set(f.clock.dueAt-(kind==='reminder'?H:0))
    f.faults.smtp=refused(f.env.ORDER_RECIPIENT)
    await f.tick()
    const [old]=f.orders()[0].review.outbox
    assert.equal(old.kind,kind)
    f.set(Date.now()+60000)
    const dueAt=Date.now()+30*H
    assert.equal((await f.admin('replan',f.reference,f.adminKey,{dueAt})).status,200)
    await f.restart()
    f.set(dueAt-H)
    await f.tick()
    assert.equal(f.attempts.filter(m=>m.messageId.includes(old.id)).length,1)
    assert.equal(f.orders()[0].review.outbox.length,0)
    assert.ok(f.mails.at(-1).messageId.includes('-reminder-'))
  })
}

test('A23/A24-R1 · repeated replan preserves both due notices with original IDs',async t=>{
  const f=await open(t)
  f.set(f.clock.dueAt)
  await f.tick()
  f.set(f.clock.dueAt+24*H)
  const send=f.env.sendBookingMail
  const refusedIds=new Set()
  f.env.sendBookingMail=(id,message)=>{
    if(/-(delay|trusted)-/.test(id)) {
      refusedIds.add(id)
      f.faults.smtp=refused(message.to)
    }
    return send(id,message)
  }
  await f.tick()
  assert.equal(refusedIds.size,2)
  for(const hours of [30,36]) {
    f.set(Date.now()+60000)
    const dueAt=Date.now()+hours*H
    assert.equal((await f.admin('replan',f.reference,f.adminKey,{dueAt})).status,200)
    await f.restart()
  }
  f.env.sendBookingMail=send
  await Promise.all([f.tick(),f.tick()])
  await f.tick()
  assert.equal(f.orders()[0].review.outbox.length,0)
  for(const id of refusedIds) assert.equal(f.mails.filter(m=>m.messageId.startsWith('<'+id+'@')).length,1)
  assert.equal(f.events.length,1)
  assert.equal(f.posts.length,0)
})
