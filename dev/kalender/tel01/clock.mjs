import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {createClock,tickClock}=(await import(resolve('worker/review-clock.js'))).default
const now=Date.parse('2027-06-08T10:00:00+02:00')
for(const [surface,timeSlot,extras,expected] of [
 ['sonstiges','vormittag',[],true],['rasen','absprache',['safety-set-1'],true],['rasen','vormittag',['safety-set-1'],false],['hartflaeche','vormittag',[],true],['hartflaeche','vormittag',['safety-set-2'],false]
])for(const durationHours of [undefined,24]){
 const clock=createClock({s:{date:'2027-06-10',extras},v:{surface,timeSlot}},{handoverHour:10,preparationHours:2,durationHours,phone:'0000'},now)
 const customer=t=>tickClock(clock,t).filter(e=>e.to==='customer')
 assert.equal(clock.dueAt,now+(durationHours??72)*3600000)
 assert.equal(clock.short,expected)
 assert.deepEqual(customer(now).map(e=>e.kind),expected?['short']:[])
 assert.deepEqual(customer(now),[])
 const delays=customer(now+86400000)
 assert.deepEqual(delays.map(e=>e.kind),durationHours?['delay']:[])
 if (delays.length) {
   assert.equal(delays[0].text.includes('Bitte rufen Sie uns unter 0000 an'),expected)
   assert.equal(delays[0].text.includes('Sie müssen nichts weiter tun'),!expected)
   assert.equal(clock.dueAt,now+2*86400000)
 }
 assert.deepEqual(customer(now+86400000),[])
 assert.deepEqual(customer(clock.prepareAt).map(e=>e.kind),['preparation'])
 console.log(surface,timeSlot,extras.join(',')||'-',durationHours??72,expected,delays[0]?.text??'-')
}

// Exactly three Berlin days is not short. The minute after the threshold is.
for (const [timeSlot,date] of [['absprache','2027-06-10'],['vormittag','2027-06-10'],['vortag','2027-06-11']]) {
  const data={s:{date,extras:[]},v:{surface:'sonstiges',timeSlot}}
  const config={handoverHour:10,wishStart:'09:15',preparationHours:2}
  const limit=Date.parse('2027-06-07T09:15:00+02:00')
  for (const delta of [-60000,0,60000]) {
    const clock=createClock(data,config,limit+delta)
    assert.equal(clock.short,delta>0)
    assert.equal(clock.prepareAt,Date.parse('2027-06-10T07:15:00+02:00'))
    assert.equal(clock.dueAt,limit+delta+72*3600000)
  }
  assert.throws(()=>createClock(data,{...config,wishStart:'24:00'},limit))
}
