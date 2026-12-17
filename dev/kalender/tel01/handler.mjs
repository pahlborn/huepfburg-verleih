import {assertInquiry} from './inquiry.mjs'
import {mock} from 'node:test'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const {reviewFixture}=await import(resolve('tests/fixture.mjs'))
const now=Date.parse('2027-06-08T10:00:00+02:00')
mock.timers.enable({apis:['Date'],now})
const f=await reviewFixture({mock,after:()=>{}})
const input=JSON.parse(fs.readFileSync(0,'utf8'))
f.env.REVIEW.clock={preparationHours:2,handoverHour:10,durationHours:24,phone:'0000'}
const reply=await f.book(input)
const json=await reply.json()
assert.equal(reply.status,200,JSON.stringify(json))
if(input.paymentMethod==='inquiry'){
  const sent=await assertInquiry(f,json)
  mock.timers.setTime(now+86400000)
  assert.equal((await f.tick()).status,200)
  assert.deepEqual(await assertInquiry(f,json),sent)
  console.log(JSON.stringify({json,short:json.callRequested,callMail:sent.customer.text.includes('Bitte rufen Sie uns unter 0000 an'),delayCall:false}))
} else {
  assert.equal(f.orders()[0].review.phase,'pending')
  assert.equal(f.posts.length,0)
  const clock=f.orders()[0].review.clock
  assert.equal(clock.dueAt,now+86400000)
  const customer=()=>f.mails.filter(m=>m.to.address===input.values.email)
  const call=m=>m.text.includes('Bitte rufen Sie uns unter 0000 an')
  const callMail=customer().some(call)
  assert.equal(customer().filter(call).length,Number(clock.short))
  const count=f.mails.length
  mock.timers.setTime(now+86400000)
  assert.equal((await f.tick()).status,200)
  const follow=f.mails.slice(count).filter(m=>m.to.address===input.values.email)
  assert.equal(follow.length,1)
  assert.equal(call(follow[0]),clock.short)
  assert.equal(follow[0].text.includes('Sie müssen nichts weiter tun'),!clock.short)
  console.log(JSON.stringify({json,short:clock.short,callMail,delayCall:call(follow[0])}))
}
