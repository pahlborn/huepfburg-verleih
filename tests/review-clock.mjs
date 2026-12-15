import test from 'node:test'
import assert from 'node:assert/strict'
import clock from '../worker/review-clock.js'

const {createClock, tickClock, replanClock} = clock
const H = 3600000
const monday = Date.parse('2026-12-14T10:00:00+01:00')
const config = {preparationHours: 2, handoverHour: 10} // synthetic only
const order = {s:{date:'2027-01-03', extras:[]}, v:{timeSlot:'vormittag', surface:'rasen'}}
const init = () => createClock(order, config, monday)
const at = (c,hours) => tickClock(c, monday + hours * H)
const kinds = events => events.map(e => e.kind)

test('A21 A22 A24 D4: one plan per deadline, repeatable after JSON restart', () => {
  let c = init()
  assert.equal(c.dueAt, monday + 72*H)
  const log = []
  for (const h of [0,48,66,71,72,90,95,96,114,119,120,138,143]) {
    const parallel = structuredClone(c)
    const events = at(c,h)
    assert.deepEqual(events,at(parallel,h)) // stable outbox keys under optimistic retry
    c = JSON.parse(JSON.stringify(c))
    assert.deepEqual(at(c,h),[])
    log.push(...events)
  }
  assert.equal(new Set(log.map(e=>e.id)).size,log.length)
  assert.deepEqual(log.filter(e=>e.to==='operator' && e.calendar).map(e=>(e.at-monday)/H),
    [0,48,66,71,72,90,95,96,114,119,120,138,143])
  assert.deepEqual(kinds(log.filter(e=>e.to==='customer')),['delay','delay','delay'])
  assert.deepEqual(log.filter(e=>e.to==='trusted').map(e=>e.at),[monday+96*H])
  assert.equal(c.dueAt,monday+144*H)
  assert.equal(log.some(e=>e.to==='customer' && (e.calendar || /https?:|Zahlung/.test(e.text))),false)
})

test('A23: snapshot, new due date supersedes old plan, no new receipt', () => {
  const options = {...config, reminders:[24,6,1]}
  const a = createClock(order,options,monday)
  at(a,0)
  options.durationHours=24
  options.reminders[0]=12
  const b = createClock(order,options,monday+H)
  assert.equal(b.dueAt,monday+25*H)
  replanClock(a,monday+80*H,monday+2*H)
  assert.deepEqual(at(a,48),[])
  for (const h of [56,74,79]) assert.deepEqual(kinds(at(a,h)),['reminder'])
  assert.deepEqual(kinds(at(b,1)),['entry'])
  assert.deepEqual(kinds(at(b,13)),['reminder'])
})

test('PK-07-N A35 A36: preparation supersedes extension, trust and stale notices', () => {
  for (const hours of [80,96]) {
    const c = createClock({...order,v:{timeSlot:'mittag'},s:{...order.s,date:'2026-12-18'}},
      {...config,preparationHours:96-hours+2},monday)
    at(c,0)
    assert.equal(at(c,72).length,2)
    const notes = at(c,hours)
    assert.deepEqual(notes.map(e=>e.to).sort(),['customer','operator','trusted'])
    assert.ok(notes.every(e=>e.kind==='preparation'))
    assert.equal(c.personal,true)
    assert.deepEqual(at(c,120),[])
  }
})

test('A26: short notice only for actual questions, three days excluded', () => {
  for (const fulfilment of ['delivery','pickup']) {
    for (const days of [2,3]) {
      for (const extras of [[],['safety-set-2']]) {
        const c = createClock({s:{date:'2026-12-'+(14+days),fulfilment,extras},
          v:{surface:'hartflaeche',timeSlot:'mittag'}},config,monday)
        const events = tickClock(c,monday)
        assert.equal(events.some(e=>e.kind==='short'),days===2 && !extras.length)
      }
    }
  }
})

test('TC-022: Berlin handover and three calendar days across both transitions', () => {
  for(const [date,start,hours] of [['2027-03-29','2027-03-26T08:00:00+01:00',71],
    ['2027-11-01','2027-10-29T08:00:00+02:00',73]]) {
    const t=Date.parse(start)
    const c=createClock({s:{date,extras:[]},v:{timeSlot:'vormittag',surface:'hartflaeche'}},config,t)
    assert.equal(c.dueAt,t+hours*H)
    assert.equal(c.prepareAt,c.dueAt-2*H)
    assert.deepEqual(kinds(tickClock(c,t)),['entry'])
    assert.deepEqual(tickClock(c,c.prepareAt-1).filter(e=>e.kind==='preparation'),[])
    assert.equal(tickClock(c,c.prepareAt).length,3)
  }
})

test('missing operational preparation lead does not create an implicit default', () => {
  assert.throws(()=>createClock(order,{},monday))
})

test('A24: delayed tick catches up all elapsed days once, anchored at original deadline', () => {
  const c=init()
  at(c,0)
  const batch=at(c,122)
  assert.equal(batch.filter(e=>e.kind==='delay').length,3)
  assert.equal(batch.filter(e=>e.kind==='trusted').length,1)
  assert.deepEqual(batch.filter(e=>e.kind==='extension').map(e=>(e.at-monday)/H),[72,96,120])
  assert.equal(c.dueAt,monday+144*H)
  assert.deepEqual(at(c,122),[])
})

test('A26: personal question at exact 3-day boundary, then one millisecond later', () => {
  const exact=Date.parse('2026-12-14T08:00:00+01:00')
  const rental={s:{date:'2026-12-17',extras:[]},v:{surface:'sonstiges',timeSlot:'vormittag'}}
  for(const delta of [-1,0,1]) {
    const c=createClock(rental,config,exact+delta)
    assert.equal(c.short,delta>0)
  }
  const eve=createClock({...rental,v:{timeSlot:'vortag'}},config,exact)
  assert.equal(eve.prepareAt,exact+48*H)
})
