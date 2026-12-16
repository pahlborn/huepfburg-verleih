import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../dev/lager/catalog.mjs'
import {scenarios} from '../dev/lager/data.mjs'
import {preview} from '../dev/lager/engine.mjs'
import {instant, midnight} from '../dev/lager/berlin.mjs'

// Hand-calculated oracle for issue #39. 10 June 2027, Europe/Berlin (CEST).
const hour = n => Date.parse('2027-06-10T00:00:00+02:00') + n * 3600000
const sample = id => structuredClone(scenarios.find(s => s.id === id))
const mats = s => preview(s, catalog).rows.find(row => row.id === 'mat')

// [from, to, bound, independent loss, free, missing, affected references]
const expected = {
  R1: [[8,9,5,0,6,0,1],[9,14,11,0,0,0,2],[14,16,6,0,5,0,1],[16,20,0,0,11,0,0]],
  R2: [[8,9,6,0,5,0,1],[9,14,12,0,0,1,2],[14,16,6,0,5,0,1],[16,20,0,0,11,0,0]],
  R3: [[8,14,6,0,5,0,1],[14,15,0,0,11,0,0],[15,20,6,0,5,0,1]],
  R4: [[8,14,6,0,5,0,1],[14,20,6,0,5,0,1]],
  R5: [[8,10,6,0,5,0,1],[10,14,11,0,0,0,2],[14,18,11,0,0,0,2],[18,20,6,0,5,0,1]],
  R6: [[8,9,5,0,6,0,1],[9,11,11,0,0,0,2],[11,14,11,1,0,1,2],[14,16,6,0,5,0,1],[16,20,0,0,11,0,0]],
  R7: [[8,15,6,0,5,0,1],[15,16,12,0,0,1,2],[16,20,6,0,5,0,1]],
}

for (const [id, intervals] of Object.entries(expected)) {
  test(id+' · unabhängige Zeitfenster und Referenzen', () => {
    const s = sample(id)
    const row = mats(s)
    const actual = row.segments
    assert.deepEqual(actual.map(seg => [
      (seg.from-hour(0))/3600000, (seg.to-hour(0))/3600000,
      seg.bound, seg.loss, seg.free, seg.missing, seg.refs.length
    ]), intervals)
    for (const seg of actual) {
      const active = s.bindings.filter(b => b.from <= seg.from && b.to > seg.from)
      assert.deepEqual([...seg.refs].sort(), active.map(b => b.ref).sort())
    }
    const first = intervals.find(i => i[5] > 0)
    assert.equal(row.firstShortage, first ? hour(first[0]) : null)
    assert.equal(row.orderBy, id === 'R7' ? hour(10) : null)
  })
}

test('R4 · eine Millisekunde Überlappung zählt, unmittelbarer Wechsel nicht', () => {
  const s = sample('R4')
  const former = s.bindings.find(b => b.to === hour(14))
  former.to++
  const shortage = mats(s).segments.filter(seg => seg.missing > 0)
  assert.deepEqual(shortage.map(seg => [seg.from,seg.to,seg.missing]), [[hour(14),hour(14)+1,1]])
  former.to--
  assert.equal(mats(s).firstShortage, null)
})

test('R7 · keine Bestellfrist ohne beide Vorlaufzeiten', () => {
  for (const key of ['leadHours','checkHours']) {
    const s = sample('R7')
    delete s[key]
    const row = mats(s)
    assert.equal(row.firstShortage, hour(15))
    assert.equal(row.orderBy, null)
  }
})

test('Änderung · eigenen Bedarf ersetzen, fremde Zusage behalten, keine Schreibwirkung', () => {
  const s = sample('R2')
  const updated = s.bindings.find(b => b.from === hour(9))
  const other = s.bindings.find(b => b.from === hour(8))
  s.request = {ref:updated.ref,selection:{extra:[{id:'mat',qty:5}]}}
  s.from = hour(10)
  s.to = hour(12)
  const before = structuredClone(s)
  const row = mats(s)
  assert.equal(row.segments.length,1)
  const [seg] = row.segments
  assert.deepEqual([seg.bound,seg.free,seg.need,seg.assigned,seg.missing], [6,5,5,5,0])
  assert.ok(seg.refs.includes(other.ref))
  assert.deepEqual(mats(s),row)
  assert.deepEqual(s,before)
})

test('Europe/Berlin · kurze und lange Kalendertage, ungültige und mehrdeutige Lokalzeit', () => {
  assert.equal(midnight('2027-03-29') - midnight('2027-03-28'), 23 * 3600000)
  assert.equal(midnight('2027-11-01') - midnight('2027-10-31'), 25 * 3600000)
  assert.throws(() => instant('2027-03-28T02:30'))
  assert.throws(() => instant('2027-10-31T02:30'))
  assert.equal(instant('2027-06-10T10:00'),hour(10))
})
