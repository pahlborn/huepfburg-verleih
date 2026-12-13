// Probe der im Quellstand hinterlegten Werte. Keine Anwendung der Wetterregel.
import assert from 'node:assert/strict'
import {siteConfig} from '../../lib/site-config.ts'
const tiers=siteConfig.rentalTerms.cancellationTiers
function calc(seconds){
 const t=tiers.find(t=>seconds>=t.daysBefore*86400)
 return (19900+3000)*t.percent/100
}
assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone,'Europe/Berlin')
let i=0
for(const [days,expected] of [[14,[0,0,11450]],[3,[11450,11450,16030]]]){
 const handover=new Date(2027,6,10,9)
 for(const delta of [-1,0,1]){
  const receipt=new Date(2027,6,10-days,9,0,delta)
  const amount=calc((handover-receipt)/1000)
  assert.equal(amount,expected[delta+1])
  console.log('T0'+(++i),days,delta,amount)
 }
}
for(const [month,day,hours] of [[3,3,335],[10,6,337]]){
 const handover=new Date(2027,month,day,9)
 const receipt=new Date(2027,month,day-14,9)
 const h=(handover-receipt)/3600000
 assert.equal(h,hours)
 const delta=(d)=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours())
 const local=calc((delta(handover)-delta(receipt))/1000)
 assert.equal(local,0)
 console.log('T0'+(++i),h,'Stunden. Cent nach Dauer',calc(h*3600),'nach Ortszeit',local)
}
