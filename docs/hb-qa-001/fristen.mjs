// PK-19 · reine Regelprobe. UTC dient nur als neutrales Raster lokaler Kalenderfelder.
import assert from 'node:assert/strict'
import {siteConfig} from '../../lib/site-config.ts'
const berlin=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',year:'numeric',
  month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',
  fractionalSecondDigits:3,hourCycle:'h23'})
function wall(ms){
  const p=Object.fromEntries(berlin.formatToParts(ms).map(x=>[x.type,x.value]))
  return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second,+p.fractionalSecond)
}
function cost(handover,receipt){
  for(const tier of siteConfig.rentalTerms.cancellationTiers){
    const limit=new Date(wall(handover))
    limit.setUTCDate(limit.getUTCDate()-tier.daysBefore)
    if(wall(receipt)<=limit.valueOf())return (19900+3000)*tier.percent/100
  }
  throw Error('Eingang liegt nach der Übergabe')
}
// Eingabe und Stichtag separat angegeben, kein Herleiten der Erwartung aus dem Ergebnis.
const cases=[
 ['2027-07-10+02','2027-06-26+02','2027-07-07+02'],
 ['2027-03-30+02','2027-03-16+01','2027-03-27+01'],
 ['2027-11-02+01','2027-10-19+02','2027-10-30+02'],
 ['2028-01-02+01','2027-12-19+01','2027-12-30+01'],
 ['2028-03-02+01','2028-02-17+01','2028-02-28+01']
]
const parse=x=>Date.parse(x.replace('+','T09:00:00+')+':00')
let id=0
for(const [date,limit14,limit3] of cases){
 for(const [limit,expected] of [[limit14,[0,0,11450]],[limit3,[11450,11450,16030]]]){
  for(const delta of [-1,0,1]){
    const amount=cost(parse(date),parse(limit)+delta*1000)
    assert.equal(amount,expected[delta+1])
    console.log('K'+String(++id).padStart(2,'0'),date,limit,delta,amount)
  }
 }
}
assert.equal(id,30)
assert.equal(cost(parse('2027-04-03+02'),parse('2027-03-20+01')),0)
assert.equal(cost(parse('2027-11-06+01'),parse('2027-10-23+02')),0)
