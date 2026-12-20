import assert from 'node:assert/strict'
import {dirname, join} from 'node:path'
import test from 'node:test'
import {received, seed, slot} from '../disposition/examples.mjs'
import {openInnoDesk} from './desk.mjs'
import {connection, startLocal} from './local.mjs'
import {importFixture, install} from './migrate.mjs'

const ref = 'MS2-DEV-MINI'
const parts = ['M-1', 'bag-M', 'fan-2']
const ids = parts.map(part => JSON.stringify([ref, part]))
const rights = ['read', 'plan', 'handover', 'inspect', 'stock']
const warehouse = {site: 'DEV-Halle', place: 'Fach 2', qty: 1}

function success(result) {
  assert.equal(result.ok, true, `${result.code ?? ''} ${result.message ?? ''}`)
  return result.order
}

async function setup(t) {
  const server = await startLocal()
  let db, at = received
  const desks = new Set()
  async function closeDesks() {
    await Promise.all([...desks].map(desk => desk.close()))
    desks.clear()
  }
  t.after(async () => {
    try { await closeDesks() }
    finally {
      db?.destroy()
      await server.close()
    }
  })
  const {socket} = server
  db = await connection(socket)
  t.diagnostic((await db.query('SELECT VERSION() AS version'))[0][0].version)
  await install(db)
  const source = join(dirname(socket), 'ms2-fixture.sqlite')
  seed(source)
  await importFixture(db, source)

  async function open(grants = rights, actor = 'sentinel') {
    const desk = await openInnoDesk({socket, actor, rights: grants, now: () => at})
    desks.add(desk)
    return desk
  }
  const desk = await open()
  await desk.stock({action: 'write', scenario: {asOf: '2027-05-01'},
    events: parts.map((part, index) => ({id: 'ms2-place-' + part,
      articleId: ['M', 'bag', 'fan'][index], kind: 'place', date: '2027-05-01',
      part, locations: [warehouse]}))})
  const held = success(await desk.run({action: 'reserve', ref, key: 'reserve', model: 'M',
    slot, kit: true, surface: 'rasen', reason: 'Synthetische Prüfung'}))
  const booked = success(await desk.run({action: 'confirm', ref, key: 'confirm', version: held.version}))
  assert.equal(booked.status, 'booked')
  assert.deepEqual(booked.lines.map(line => line.positionId).sort(), [...ids].sort())
  async function snapshot() {
    const tables = ['dis_orders', 'dis_keys', 'dis_log', 'lag_line', 'lag_movement', 'lag_stock', 'lag_place', 'events']
    const states = await Promise.all(tables.map(table => db.query(`SELECT * FROM ${table}`)))
    return Object.fromEntries(tables.map((table, i) => [table, states[i][0].map(row => JSON.stringify(row)).sort()]))
  }
  async function line(part) {
    const [[row]] = await db.execute(`SELECT issued, returned, checked, cleared, returned_ms,
      material_ms, material_actor, usage_id, release_seq FROM lag_line WHERE ref=? AND part=?`, [ref, part])
    return row
  }
  return {desk, booked, open, snapshot, line, time: value => { at = value }, async restart() {
    await closeDesks()
    await db.end()
    db = undefined
    await server.restart()
    db = await connection(socket)
    return open()
  }}
}

const command = (order, action, key, extra = {}) => ({action, ref, key, version: order.version, ...extra})
const select = (...positions) => ({positionIds: positions})
const flags = {clean: true, dry: true, passed: true, reason: 'Reinigung, Trocknung und Kontrolle bestätigt'}

async function denied(fixture, desk, input) {
  const before = await fixture.snapshot()
  const result = await desk.run(input)
  assert.equal(result.ok, false, input.key)
  assert.deepEqual(await fixture.snapshot(), before, input.key)
  return result
}

async function material(desk, expected, states) {
  const stock = await desk.stock({action: 'read', scenario: {from: slot.pack, to: slot.ready}})
  const rows = stock.material.filter(row => row.ref === ref)
  assert.equal(rows.length, 3)
  for (const [i, id] of ids.entries()) {
    const row = rows.find(row => row.positionId === id)
    assert.ok(row, id)
    assert.equal(row.part, parts[i])
    assert.equal(row.location, expected[i], id)
    assert.equal(row.state, states[i], id)
    assert.equal(stock.scenario.stock[row.id].find(piece => piece.id === row.part).qty, 1, id)
    assert.ok(stock.locations.some(place => place.articleId === row.id && place.part === row.part &&
      place.site === warehouse.site && place.place === warehouse.place && place.qty === 1), id)
  }
  return rows
}

async function fanUses(desk) {
  const stock = await desk.stock({action: 'read', scenario: {from: slot.pack, to: slot.ready}})
  return stock.scenario.stock.fan.find(piece => piece.id === 'fan-2').uses
}

test('MS2 InnoDB · packen, ausgeben, teilweise zurücknehmen, prüfen und freigeben', async t => {
  const f = await setup(t)
  let {desk, booked: order} = f
  const reader = await f.open(['read'], 'leser')
  const start = await f.snapshot()
  const usesBeforeHandover = await fanUses(desk)
  await denied(f, reader, command(order, 'pack', 'unauthorized-pack', select(ids[0])))
  await denied(f, desk, command(order, 'finishPack', 'early-pack-completion'))
  await denied(f, desk, command(order, 'pack', 'missing-pack-id'))
  await denied(f, desk, command(order, 'pack', 'foreign-id', select(JSON.stringify(['anderer Auftrag', parts[0]]))))
  const pack = command(order, 'pack', 'pack-first', select(ids[0]))
  const rival = await f.open()
  const [first, retry] = await Promise.all([desk.run(pack), rival.run(pack)])
  order = success(first)
  assert.deepEqual(success(retry), order)
  assert.equal((await f.snapshot()).dis_log.length, start.dis_log.length + 1)
  assert.deepEqual(order.lines.filter(line => line.packed).map(line => line.positionId), [ids[0]])
  assert.equal(order.packComplete, false)
  const stale = await denied(f, desk, {...pack, key: 'stale-pack', positionIds: [ids[1]]})
  assert.equal(stale.code, 'VERSION')
  f.time(slot.start)
  await denied(f, desk, command(order, 'issue', 'old-issue-all', {all: true}))
  await denied(f, desk, command(order, 'issue', 'old-issue-items', {items: [{part: parts[0], qty: 1}]}))
  await denied(f, desk, command(order, 'issue', 'issue-before-packing', select(...ids)))
  for (const [i, id] of ids.slice(1).entries()) {
    order = success(await desk.run(command(order, 'pack', `pack-${i + 2}`, select(id))))
  }
  order = success(await desk.run(command(order, 'finishPack', 'finish')))
  assert.equal(order.packComplete, true)
  assert.equal(order.lines.filter(line => line.packed).length, 3)
  await material(desk, ['Lager', 'Lager', 'Lager'], Array(3).fill('Packliste abgeschlossen'))
  const packed = await f.snapshot()
  for (const table of ['lag_movement', 'lag_stock', 'lag_place', 'events']) {
    assert.deepEqual(packed[table], start[table], table)
  }
  assert.ok(order.lines.every(line => line.held === 1 && line.issued === 0))

  const issue = command(order, 'issue', 'issue', select(...ids))
  order = success(await desk.run(issue))
  assert.ok(order.lines.every(line => line.issued === 1 && line.returned === 0))
  assert.equal(await fanUses(desk), usesBeforeHandover)
  const issued = await f.snapshot()
  desk = await f.restart()
  assert.deepEqual(success(await desk.run(issue)), order)
  assert.deepEqual(await f.snapshot(), issued)
  await material(desk, ['Beim Kunden', 'Beim Kunden', 'Beim Kunden'], Array(3).fill('Ausgegeben'))

  f.time(slot.end)
  await denied(f, desk, command(order, 'return', 'old-return', {all: true}))
  const returnTwo = command(order, 'return', 'return-two', select(ids[0], ids[2]))
  order = success(await desk.run(returnTwo))
  assert.deepEqual(order.lines.filter(line => line.returned).map(line => line.positionId).sort(), [ids[0], ids[2]].sort())
  const returned = await f.snapshot()
  assert.deepEqual(success(await desk.run(returnTwo)), order)
  assert.deepEqual(await f.snapshot(), returned)
  assert.equal(returned.events.length, issued.events.length + 1, 'ein Nutzungszähler für das Gebläse')
  assert.equal(await fanUses(desk), usesBeforeHandover + 1)
  const nowInShop = await material(desk, ['Rücknahme', 'Beim Kunden', 'Rücknahme'],
    ['Zurückgegeben', 'Ausgegeben', 'Zurückgegeben'])
  const fan = nowInShop.find(row => row.positionId === ids[2])
  assert.equal(fan.at, slot.end)
  assert.equal(fan.actor, 'sentinel')
  assert.ok(fan.history.length >= 2)

  const handoverAfterRestart = await f.open(['read', 'handover'], 'übergabe')
  await denied(f, handoverAfterRestart, command(order, 'check', 'unauthorized-check', {...select(ids[0]), ...flags}))
  await denied(f, desk, command(order, 'check', 'not-returned', {...select(ids[1]), ...flags}))
  await denied(f, desk, command(order, 'release', 'premature-release', select(ids[0])))
  order = success(await desk.run(command(order, 'check', 'pass', {...select(ids[0]), ...flags})))
  order = success(await desk.run(command(order, 'check', 'fail', {...select(ids[2]), ...flags, passed: false})))
  assert.equal(order.lines.find(line => line.positionId === ids[2]).cleared, 0)
  await denied(f, desk, command(order, 'release', 'defect-release', select(ids[2])))
  order = success(await desk.run(command(order, 'release', 'release-one', select(ids[0]))))
  await material(desk, ['Lager', 'Beim Kunden', 'Rücknahme'], ['Freigegeben', 'Ausgegeben', 'Beanstandet'])
  assert.equal(order.lines.find(line => line.positionId === ids[0]).cleared, 1)
  assert.equal(order.lines.find(line => line.positionId === ids[1]).returned, 0)
  assert.equal((await f.snapshot()).lag_movement.length, start.lag_movement.length)
})

test('MS2 InnoDB · vollständiger Kreislauf und Korrekturen in umgekehrter Reihenfolge', async t => {
  const f = await setup(t)
  const {desk} = f
  let order = f.booked
  const initialUses = await fanUses(desk)
  const perform = async (action, key, extra) => {
    order = success(await desk.run(command(order, action, key, extra)))
  }
  const fanId = ids[2]
  const fix = (step, confirmed = true) => ({step, confirmed, reason: 'Abgleich mit Übergabeprotokoll',
    ...(step === 'finishPack' ? {} : select(fanId))})
  for (const [i, id] of ids.entries()) await perform('pack', `pack-${i + 1}`, select(id))
  await perform('finishPack', 'finish')
  await denied(f, desk, command(order, 'correct', 'closed-pack-list', fix('pack')))
  await perform('correct', 'reopen-pack-list', fix('finishPack'))
  assert.equal(order.packComplete, false)
  await perform('correct', 'undo-fan-pack', fix('pack'))
  assert.equal(order.lines.find(line => line.positionId === fanId).packed, false)
  await perform('pack', 'repack-fan', select(fanId))
  await perform('finishPack', 'finish-again')
  await denied(f, desk, command(order, 'issue', 'too-early', select(...ids)))
  f.time(slot.start)
  await perform('issue', 'issue', select(...ids))
  f.time(slot.end)
  await perform('return', 'return', select(...ids))
  await perform('check', 'check', {...select(...ids), ...flags})
  await perform('release', 'release', select(...ids))
  const released = await material(desk, ['Lager', 'Lager', 'Lager'], Array(3).fill('Freigegeben'))
  assert.ok(order.lines.every(line => line.cleared === 1))
  assert.equal(await fanUses(desk), initialUses + 1)
  assert.ok(released.every(row => row.history.length >= 5))
  const releasedFan = await f.line(parts[2])
  assert.ok(releasedFan.usage_id)
  assert.ok(Number.isSafeInteger(releasedFan.release_seq) && releasedFan.release_seq > 0)

  const followingSlot = {...slot}
  for (const field of ['pack', 'start', 'party', 'end', 'ready']) followingSlot[field] += 7 * 86400000
  const following = success(await desk.run({action: 'reserve', ref: 'MS2-DEV-FOLGE', key: 'following',
    model: 'M', slot: followingSlot, kit: true, reason: 'Synthetische Folgebelegung'}))
  assert.ok(following.lines.some(line => line.part === parts[2]))
  await denied(f, desk, command(order, 'correct', 'following-hold-blocks-correction', fix('release')))
  await perform('delay', 'delay-past-following-pack', {ready: followingSlot.start,
    reason: 'Wiederverwendbarkeit verzögert'})
  assert.equal(order.slot.ready, followingSlot.start)
  const delayedCorrection = await denied(f, desk,
    command(order, 'correct', 'following-hold-after-delay', fix('release')))
  assert.match(delayedCorrection.message, /Folgebelegung/)
  success(await desk.run({action: 'cancel', ref: following.ref, key: 'cancel-following',
    version: following.version, reason: 'Synthetische Folgebelegung aufheben'}))

  f.time(slot.ready)
  await denied(f, desk, command(order, 'correct', 'unconfirmed', fix('release', false)))
  await denied(f, desk, command(order, 'correct', 'wrong-sequence', fix('return')))
  const before = await f.snapshot()
  const correction = command(order, 'correct', 'undo-release', fix('release'))
  order = success(await desk.run(correction))
  const corrected = await f.snapshot()
  assert.deepEqual(success(await desk.run(correction)), order)
  assert.deepEqual(await f.snapshot(), corrected)
  await material(desk, ['Lager', 'Lager', 'Rücknahme'], ['Freigegeben', 'Freigegeben', 'Geprüft'])
  await perform('correct', 'undo-check', fix('check'))
  await perform('correct', 'undo-return', fix('return'))
  await material(desk, ['Lager', 'Lager', 'Beim Kunden'], ['Freigegeben', 'Freigegeben', 'Ausgegeben'])
  const fanLine = order.lines.find(line => line.positionId === fanId)
  assert.equal(fanLine.returned, 0)
  assert.equal(fanLine.issued, 1)
  assert.deepEqual(await f.line(parts[2]), {issued: 1, returned: 0, checked: 0, cleared: 0,
    returned_ms: null, material_ms: slot.ready, material_actor: 'sentinel', usage_id: null, release_seq: null})
  const after = await f.snapshot()
  assert.ok(after.events.length > before.events.length, 'Nutzungskorrektur bleibt im Journal')
  assert.equal(await fanUses(desk), initialUses)
  assert.equal(after.lag_movement.length, before.lag_movement.length)
  assert.ok(order.lines.filter(line => line.positionId !== fanId).every(line => line.cleared === 1))

  const removed = await desk.stock({action: 'write', scenario: {asOf: '2027-06-10'}, events: [
    {kind: 'out', id: 'ms2-out-after-release', articleId: 'M', part: parts[0],
      qty: -1, date: '2027-06-10', reason: 'Synthetische Ausbuchung nach Freigabe'}
  ]})
  assert.equal(removed.status, 'saved')
  assert.ok(!removed.scenario.stock.M?.some(piece => piece.id === parts[0] && piece.qty > 0))
  assert.ok(removed.movements.some(movement => movement.id === 'ms2-out-after-release' &&
    movement.part === parts[0] && movement.qty === -1))
  const missingPiece = await denied(f, desk, command(order, 'correct', 'out-after-release-blocks-correction',
    {...fix('release'), ...select(ids[0])}))
  assert.match(missingPiece.message, /Bestand oder Freigabenachweis/)
})
