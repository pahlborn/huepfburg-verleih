import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {createClock,tickClock}=(await import(resolve('worker/review-clock.js'))).default
const now=Date.parse('2027-06-08T10:00:00+02:00')
for(const [surface,timeSlot,extras,expected] of [
 ['sonstiges','vormittag',[],true],['rasen','absprache',['safety-set-1'],true],['rasen','vormittag',['safety-set-1'],false],['hartflaeche','vormittag',[],true],['hartflaeche','vormittag',['safety-set-2'],false]
])for(const durationHours of [undefined,24]){
 const clock=createClock({s:{date:'2027-06-10',extras},v:{surface,timeSlot}},{handoverHour:10,preparationHours:2,durationHours,phone:'0000'},now)
 const customer=t=>tickClock(clock,t).filter(e=>e.to==='customer')
 assert.equal(clock.short,expected)
 assert.deepEqual(customer(now).map(e=>e.kind),expected?['short']:[])
 assert.deepEqual(customer(now),[])
 const delays=customer(now+86400000)
 assert.deepEqual(delays.map(e=>e.kind),durationHours?['delay']:[])
 assert.deepEqual(customer(clock.prepareAt).map(e=>e.kind),['preparation'])
 console.log(surface,timeSlot,extras.join(',')||'-',durationHours??72,expected,delays[0]?.text??'-')
}
