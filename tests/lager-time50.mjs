import test from 'node:test'
import assert from 'node:assert/strict'
import {instant,local} from '../dev/lager/berlin.mjs'
import {validateSlot,newClock,tick,checkMove,checkWeekend} from '../dev/disposition/time.mjs'

const hour=3600000
function slot(date,delivery=false) {
  const at=t=>instant(date+'T'+t)
  return {pack:at('07:30'),start:at(delivery?'08:00':'10:00'),party:at('10:00'),
    end:at('19:00'),ready:at('21:00'),delivery}
}

test('D4 · interne Frist bleibt an Vorbereitung mit Minuten gebunden',()=>{
  const plan=slot('2026-12-18')
  const clock=newClock(plan,instant('2026-12-14T10:00'))
  assert.equal(clock.prepareAt,plan.pack)
  assert.equal(local(clock.dueAt),'2026-12-17T10:00')
  assert.deepEqual(tick(clock,clock.receivedAt).map(e=>e.kind),['entry'])
  for (const h of [24,6,1]) {
    const at=clock.dueAt-h*hour
    assert.deepEqual(tick(clock,at).map(e=>e.kind),['reminder'])
    assert.deepEqual(tick(clock,at),[])
  }
  assert.deepEqual(tick(clock,clock.dueAt).map(e=>e.kind),['extension','delay'])
  assert.deepEqual(tick(clock,plan.pack).map(e=>e.kind),Array(3).fill('preparation'))
  assert.equal(clock.personal,true)
  assert.deepEqual(tick(clock,clock.dueAt),[])
})

test('D4 · drei Berliner Kalendertage und anschließend je 24 Stunden',()=>{
  const clock=newClock(slot('2027-04-03'),instant('2027-03-24T10:00'))
  const first=clock.dueAt
  assert.equal(local(first),'2027-03-27T10:00')
  const events=tick(clock,first+48*hour)
  assert.equal(clock.extensions,3)
  assert.equal(local(clock.dueAt),'2027-03-30T11:00')
  assert.equal(events.filter(e=>e.kind==='delay').length,3)
  assert.equal(events.filter(e=>e.kind==='trusted').length,1)
  assert.deepEqual(tick(clock,first+48*hour),[])
  const fall=newClock(slot('2027-11-12'),instant('2027-10-29T10:00'))
  assert.equal(local(fall.dueAt),'2027-11-01T10:00')
  assert.equal(fall.dueAt-fall.receivedAt,73*hour)
})

for (const delivery of [true,false]) test('PK-18 · Sieben Tage über Zeitwechsel, Lieferung '+delivery,()=>{
  const old=slot('2027-04-03',delivery)
  if (!delivery) old.start=instant('2027-04-03T09:30')
  const next=slot('2027-04-04')
  const limit=instant('2027-03-27T'+(delivery?'07:00':'09:30'))
  checkMove(old,next,limit)
  assert.throws(()=>checkMove(old,next,limit+60000),/Umbuchungsfrist/)
})

test('PK-18 · 90 Tage ab ursprünglichem Mietdatum',()=>{
  const old=slot('2027-05-15')
  const limit=instant('2027-05-08T10:00')
  checkMove(old,slot('2027-08-13'),limit)
  assert.throws(()=>checkMove(old,slot('2027-08-14'),limit),/90 Tage/)
  assert.throws(()=>checkMove(old,slot('2027-05-14'),limit),/90 Tage/)
})

for (const reverse of [true,false]) test('A06 · Anschluss mit Einzelprüfung, umgekehrt '+reverse,()=>{
  const proof={checked:true,personAvailable:true,by:'DEV'}
  const sat=slot('2027-04-03')
  const sun=slot('2027-04-04',true)
  const check=(a,b,p)=>reverse?checkWeekend(b,a,p):checkWeekend(a,b,p)
  for (const when of ['18:00','20:00'])
    check({...sat,end:instant('2027-04-03T'+when)},sun,proof)
  for (const when of ['17:59','20:01'])
    assert.throws(()=>check({...sat,end:instant('2027-04-03T'+when)},sun,proof),/Anschluss/)
  for (const p of [undefined,{}, {...proof,by:''},{...proof,personAvailable:false},{...proof,checked:false}])
    assert.throws(()=>check(sat,sun,p),/Einzelprüfung/)
  assert.throws(()=>check(sat,{...sun,party:sun.party-60000},proof),/Anschluss/)
  assert.throws(()=>check(sat,{...sun,pack:sat.ready,start:sat.ready+hour},proof),/Anschluss/)
  assert.throws(()=>check({...sat,ready:instant('2027-04-04T09:00')},sun,proof),/Aufbereitung/)
  check(sat,slot('2027-04-05'))
})

test('D01 · ungültige Zeiteingaben abweisen',()=>{
  const plan=slot('2027-04-03')
  for (const patch of [{pack:null},{ready:NaN},{delivery:'false'},{party:plan.end},{end:plan.ready+1},{pack:plan.start+1}])
    assert.throws(()=>validateSlot({...plan,...patch}))
})
