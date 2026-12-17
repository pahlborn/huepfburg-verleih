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
assert.equal(f.orders()[0].review.phase,'pending')
assert.equal(f.posts.length,0)
const clock=f.orders()[0].review.clock
assert.equal(clock.dueAt,now+86400000)
const first=f.mails.map(m=>m.subject)
const count=f.mails.length
mock.timers.setTime(now+86400000)
assert.equal((await f.tick()).status,200)
console.log(JSON.stringify({json,first,short:clock.short,callMail:f.mails.slice(0,count).some(m=>m.text.includes('Bitte rufen Sie uns')),delay:f.mails.slice(count).some(m=>m.text.includes('Sie müssen nichts weiter tun')),follow:f.mails.slice(count).map(m=>m.subject)}))
