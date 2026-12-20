// HB-QA-001 E2E V1.0.0 · local HTTP/material development evidence.
// From the repo root after build:booking, with ESBUILD and the local InnoDB fixture environment:
// node --test dev/disposition/r03-variants.test.mjs
// HB_R03_CASES=01,02 and HB_R03_ENGINES=sqlite,innodb select smaller runs.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {connection, startLocal} from '../innodb/local.mjs'
import {install, importFixture} from '../innodb/migrate.mjs'
import {seed} from './examples.mjs'
import {openJournal} from '../lager-journal/journal.mjs'

const now = '2027-05-01T10:00:00+02:00'
const expiry = '2027-05-03T08:00:00Z'
const at = (date, time) => Date.parse(`${date}T${time}:00+02:00`)
const iso = value => new Date(value).toISOString()
const models = {M: 'mini-zirkus', P: 'partyburg', C: 'clown-standard'}
const cases = [
  // ID, model, pickup/delivery postcode, set, start, end, business, rental cents
  ['01', 'M', null, false, '2027-06-10', '2027-06-10', false, 16900],
  ['02', 'P', '85778', true, '2027-06-10', '2027-06-10', false, 32600],
  ['03', 'C', null, true, '2027-06-10', '2027-06-10', true, 27700],
  ['04', 'M', '85757', true, '2027-06-10', '2027-06-11', false, 47490],
  ['05', 'P', null, false, '2027-06-10', '2027-06-11', false, 33830],
  ['06', 'C', '85591', false, '2027-06-10', '2027-06-10', true, 31800],
  ['07', 'M', null, true, '2027-06-10', '2027-06-10', false, 22700],
  ['08', 'P', '85757', false, '2027-06-10', '2027-06-11', true, 48700],
  ['09', 'C', null, false, '2027-06-10', '2027-06-11', false, 35530],
  ['10', 'M', '85778', false, '2027-06-10', '2027-06-10', false, 22800],
  ['11', 'P', null, true, '2027-06-10', '2027-06-10', true, 26700],
  ['12', 'C', '85591', true, '2027-06-12', '2027-06-13', true, 66300],
]
const cities = {'85778': 'Haimhausen', '85757': 'Karlsfeld', '85591': 'Vaterstetten'}
const engines = (process.env.HB_R03_ENGINES ?? 'sqlite,innodb').split(',')
const selection = (process.env.HB_R03_CASES ?? cases.map(([id]) => id).join(',')).split(',')
assert(engines.length && engines.every(engine => ['sqlite', 'innodb'].includes(engine)), 'HB_R03_ENGINES')
assert(selection.length && selection.every(id => cases.some(row => row[0] === id)), 'HB_R03_CASES')

async function json(url, input, ok = true) {
  const response = await fetch(url, {
    ...(input && {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(input)}),
    redirect: 'error', signal: AbortSignal.timeout(10000),
  })
  const result = await response.json()
  assert.equal(response.ok, ok, `${input?.action ?? input?.step ?? new URL(url).pathname}: ${response.status} ${result.code ?? ''} ${result.message ?? ''}`)
  if (ok) assert.notEqual(result.ok, false)
  return result
}

async function withServer(fixture, time, customer, run) {
  const child = spawn(process.execPath, ['dev/kalender/server.mjs', fixture.target, '0'], {
    env: {...fixture.env, HB_DEV_NOW: iso(time), HB_DEV_CUSTOMER: customer ? '1' : '0'},
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const done = once(child, 'close')
  let errors = ''
  child.stderr.setEncoding('utf8').on('data', chunk => { errors = (errors + chunk).slice(-4096) })
  const lines = createInterface({input: child.stdout})
  const origins = lines[Symbol.asyncIterator]()
  async function origin() {
    const {value} = await origins.next()
    assert.match(value ?? '', /^http:\/\/127\.0\.0\.1:\d+$/, errors)
    return value
  }
  const timeout = setTimeout(() => child.kill('SIGTERM'), 25000)
  try {
    const desk = await origin()
    const shop = customer ? await origin() : null
    clearTimeout(timeout)
    const post = (input, ok) => json(`${desk}/api/dispo`, input, ok)
    await run({desk, shop, post, stock: scenario => json(`${desk}/api/lager`, {action: 'read', scenario})})
  } finally {
    clearTimeout(timeout)
    lines.close()
    child.kill('SIGTERM')
    await done
  }
}

async function setup(t, engine) {
  const folder = mkdtempSync(join(tmpdir(), 'hb-qa-r03-'))
  const path = join(folder, 'stock.db')
  t.after(() => rmSync(folder, {recursive: true, force: true}))
  seed(path, {mats: 12})
  const journal = openJournal(path, {qa: ['stock']})
  try {
    const {scenario} = journal.snapshot('2027-05-01', false)
    const events = Object.entries(scenario.stock).flatMap(([articleId, parts]) => parts.map(p => ({
      id: 'place-' + p.id, articleId, kind: 'place', date: '2027-05-01', part: p.id,
      locations: [{site: 'DEV', place: 'Fach ' + p.id, qty: p.qty}],
    })))
    journal.batch('qa', events, false, () => true)
  } finally { journal.close() }
  const env = {...process.env, LAGER_ROLE: 'owner', HB_DEV_OFFERS: join(folder, 'offers.json'),
    HB_DEV_MANDATE_RESULT: 'valid', HB_DEV_CARD_UNTIL: '2027-06-30', HB_DEV_INVITE_UNTIL: expiry}
  delete env.HB_DEV_SOCKET
  if (engine === 'sqlite') {
    return {target: path, env, async query(sql, params = []) {
      const db = new DatabaseSync(path, {readOnly: true})
      try { return db.prepare(sql).all(...params) } finally { db.close() }
    }}
  }
  const instance = await startLocal()
  t.after(() => instance.close())
  env.HB_DEV_SOCKET = instance.socket
  const db = await connection(instance.socket)
  try { await install(db); await importFixture(db, path) } finally { await db.end() }
  return {target: 'innodb', env, async query(sql, params = []) {
    const db = await connection(instance.socket)
    try { return (await db.execute(sql, params))[0] } finally { await db.end() }
  }}
}

const read = async (post, ref) => (await post({action: 'read', ref})).order
const command = (order, action, fields = {}) => ({action, ref: order.ref, version: order.version, key: randomUUID(), ...fields})
const dayAfter = date => iso(Date.parse(date) + 86400000).slice(0, 10)
const holdDays = async (shop, model) => (await json(`${shop}/api/termine?burg=${models[model]}`)).days

function planFor(id, date, endDate, delivery) {
  const start = ['07', '10', '11'].includes(id) ? '12:00' : '09:00'
  const end = delivery ? '17:00' : '19:00'
  return {pack: at(date, '08:00'), start: at(date, start),
    party: ['01', '06'].includes(id) ? null : at(date, '14:30'),
    end: at(endDate, end), ready: at(endDate, '21:00'), delivery, collection: delivery}
}

function checkBinding(order, model, kit) {
  const expected = {[model]: 1, bag: 1, fan: 1, ...(kit && {mat: model === 'M' ? 5 : 6, vest: 2, wind: 1})}
  assert.deepEqual(Object.fromEntries(order.lines.map(l => [l.id, l.held])), expected)
  assert.equal(new Set(order.lines.map(l => l.positionId)).size, Object.keys(expected).length)
  assert.equal(order.lines.find(l => l.id === model).part, `${model}-1`)
  assert.equal(order.lines.find(l => l.id === 'bag').part, `bag-${model}`)
  assert.equal(order.lines.find(l => l.id === 'fan').part, model === 'M' ? 'fan-2' : 'fan-1')
  for (const l of order.lines) assert.deepEqual(JSON.parse(l.positionId), [order.ref, l.part])
}

async function currentBooking(fixture, ref) {
  const rows = await fixture.query('SELECT body FROM booking_objects WHERE object_key LIKE ?', ['test/orders/%'])
  const found = rows.map(row => JSON.parse(row.body)).filter(row => row.reference === ref)
  assert.equal(found.length, 1)
  return found[0]
}

function customerValues(id, postal, business) {
  return {business, company: business ? 'DEV Prüfverein' : '', firstName: 'DEV', lastName: `E2E-${id}`,
    addressPostal: postal ?? '85778', deliveryStreet: 'Synthetischer Testweg 1',
    otherRecipient: false, separateBilling: false, recipient: '', street: '', postalCode: '', city: '',
    notes: `HB-QA-001 E2E-${id} synthetisch`,
    deliveryCity: cities[postal ?? '85778'], email: 'r03@example.invalid', phone: '00000000',
    termsAccepted: true, privacyAccepted: true, surface: 'rasen',
    timeSlot: ['07', '10', '11'].includes(id) ? 'mittag' : 'vormittag'}
}

async function book(fixture, row, t) {
  const [id, model, postal, kit, date, endDate, business, totalCents] = row
  const delivery = postal !== null
  let booked
  await withServer(fixture, Date.parse(now), true, async ({desk, shop, post, stock}) => {
    const before = await stock()
    const available = await holdDays(shop, model)
    assert(!available.includes(date) && !available.includes(endDate), 'P1 date must be available')
    assert.deepEqual((await stock()).summary, before.summary, 'P1 availability is read only')
    const choices = {slug: models[model], date, endDate, extras: kit ? ['safety-set-1'] : [],
      fulfilment: delivery ? 'delivery' : 'pickup', ...(delivery && {postalCode: postal})}
    const options = customerValues(id, postal, business)
    const wish = id === '03' ? {start: '09:00'} : undefined
    const {reference: ref} = await json(`${shop}/api/bestellen`, {selection: choices, values: options,
      paymentMethod: 'reserve', key: randomUUID(), totalCents, wish})
    assert(ref, 'P1 website reference')
    const pending = await read(post, ref)
    assert.equal(pending.ref, ref)
    assert.equal(pending.status, 'held')
    assert.equal(pending.pendingPlan, true)
    assert.equal(pending.source, 'online')
    assert.equal(pending.wish.delivery, delivery)
    assert.equal(pending.wish.date, date)
    assert.equal(pending.wish.endDate, endDate)
    checkBinding(pending, model, kit)
    const original = await currentBooking(fixture, ref)
    assert.equal(original.price.totalCents, totalCents)
    assert.equal(original.price.depositCents, model === 'M' ? 10000 : 20000)
    assert.equal(original.v.business, business)
    if (delivery) assert.equal(original.v.addressPostal, postal)
    assert.equal(original.status, 'reserviert')

    if (id === '01') {
      await json(`${desk}/api/zeiten`, {version: 0,
        times: {pickup: ['09:30'], back: ['18:30'], delivery: [], collection: []},
        windows: {pickup: ['09:00-11:00'], back: ['18:00-20:00']}})
      const editor = async () => (await post({action: 'read', view: 'reservation', ref})).reservation.editor
      const {proof} = await editor()
      const plan = {packDate: date, readyDate: date, pickup: '09:00-11:00', back: '18:00-20:00',
        pack: '08:00', start: '', party: '', end: '', ready: '21:00'}
      await post(command(pending, 'releaseReservation', {proof, plan, agreed: false}))
      const link = new URL((await editor()).link)
      assert.equal(link.origin, shop)
      const access = Object.fromEntries(new URLSearchParams(link.hash.slice(1)))
      assert.equal(access.ref, ref)
      const customer = input => json(`${shop}/api/einladung`, {...access, ...input})
      const invite = await customer({step: 'view'})
      assert.equal(invite.phase, 'invited')
      assert.equal(invite.amountCents, totalCents)
      assert.equal((await customer({step: 'setup', proof: invite.proof, accepted: true})).phase, 'open')
      assert.equal((await read(post, ref)).status, 'held')
      assert.equal((await customer({step: 'complete', proof: invite.proof})).phase, 'booked')
    } else {
      // R02's customer editor exists only for E2E-01. Use the already supported
      // DEV simulator on the SAME online reference for other variant material tests.
      const slot = planFor(id, date, endDate, delivery)
      const planning = command(pending, 'plan', {slot, agreed: true, reason: 'Abgestimmter DEV-Prüftermin'})
      await post({...planning, preview: true})
      assert.deepEqual(await read(post, ref), pending)
      const {order: planned} = await post(planning)
      assert.equal(planned.status, 'held')
      const {invitation} = await post(command(planned, 'devInvite', {expiresAt: Date.parse(expiry)}))
      const {id: invitationId, text, amountCents, depositCents} = invitation
      assert.equal(amountCents, totalCents)
      await post(command(planned, 'devConsent', {invitationId, text, amountCents, depositCents, accepted: true}))
      await post(command(planned, 'devAccept', {invitationId}))
    }
    booked = await read(post, ref)
    assert.equal(booked.status, 'booked')
    assert.equal(booked.pendingPlan, false)
    assert.equal(booked.slot.delivery, delivery)
    assert.equal(Boolean(booked.slot.collection), delivery)
    assert.equal(booked.slot.start, id === '01' ? at(date, '09:00') : planFor(id, date, endDate, delivery).start)
    assert.equal(booked.slot.ready, at(endDate, '21:00'))
    const final = await currentBooking(fixture, ref)
    assert.equal(final.status, 'gebucht')
    assert(!final.payment && !final.paymentDone, 'P3 zero euro mandate keeps rent open')
    const [calendar] = await fixture.query('SELECT body FROM booking_objects WHERE object_key=?', [`dev/calendar/${ref}`])
    assert.match(JSON.parse(calendar.body).summary, / GEBUCHT ·/)
    assert((await holdDays(shop, model)).includes(date))
    t.diagnostic(`${ref} P1–P3 lokal · ${id === '01' ? 'Kunden-HTTP-Mandat' : 'DEV-Mandatsimulator nach Website-Reservierung'}`)
  })
  return booked
}

const quantities = ['issued', 'returned', 'checked', 'cleared']
const inspection = {clean: true, dry: true, passed: true, reason: 'DEV: sauber, trocken, vollständig geprüft'}

function checkCounts(order, initial, counters) {
  assert.deepEqual(order.lines.map(l => [l.positionId, l.held]), initial.lines.map(l => [l.positionId, l.held]))
  for (const l of order.lines) {
    assert.deepEqual(quantities.map(key => l[key]), counters(l), `${order.ref} ${l.part}`)
  }
}

async function runMaterial(fixture, row, booked, t) {
  const [id, model, , , , endDate] = row
  const {ref, slot} = booked
  const ids = booked.lines.map(l => l.positionId)
  const first = booked.lines[0]
  const fan = booked.lines.find(l => l.id === 'fan')
  const mat = booked.lines.find(l => l.id === 'mat')
  const byPart = Object.fromEntries(booked.lines.map(l => [l.part, l]))
  const expected = new Map(booked.lines.map(l => [l.part, []]))
  const event = (lines, action, at, count = l => l.held) => {
    for (const l of lines) expected.get(l.part).push({action, at, qty: count(l)})
  }
  const owned = Object.fromEntries(booked.lines.map(l => [l.id, {M: 1, P: 1, C: 1, bag: 3, fan: 2, mat: 12, vest: 6, wind: 3}[l.id]]))
  const checkOwned = snapshot => {
    for (const [article, qty] of Object.entries(owned)) assert.equal(snapshot.summary[article].total, qty, `Eigentum ${article}`)
  }
  const checkpoint = async (fixture, stock, values) => {
    const rows = await fixture.query('SELECT part, held, issued, returned, checked, cleared FROM lag_line WHERE ref=?', [ref])
    assert.equal(rows.length, ids.length)
    for (const {part, held, ...counts} of rows) {
      assert.equal(Number(held), byPart[part].held)
      assert.deepEqual(quantities.map(key => Number(counts[key])), values(byPart[part]))
    }
    const snapshot = await stock()
    checkOwned(snapshot)
    for (const line of booked.lines) {
      const place = snapshot.locations.find(x => x.part === line.part && x.articleId === line.id)
      assert.equal(place?.place, 'Fach ' + line.part, 'Lagerplatz ' + line.part)
      assert.equal(place.site, 'DEV')
      assert.equal(place.qty, snapshot.scenario.stock[line.id].find(x => x.id === line.part).qty)
    }
  }
  await withServer(fixture, slot.pack, false, async ({post, stock}) => {
    let order = await read(post, ref)
    assert.deepEqual(order, booked, 'P4 booking survives server reopen')
    const denied = async (action, fields) => {
      const denied = await post(command(order, action, fields), false)
      assert(['INVALID', 'CONFLICT'].includes(denied.code), denied.code)
      assert.deepEqual(await read(post, ref), order)
    }
    await denied('finishPack', {})
    await denied('pack', {positionIds: [first.positionId, first.positionId]})
    await denied('pack', {positionIds: ['["fremder-vorgang","fremdes-stueck"]']})
    const preview = command(order, 'pack', {positionIds: [first.positionId]})
    await post({...preview, preview: true})
    assert.deepEqual(await read(post, ref), order)
    for (const line of booked.lines) {
      order = (await post(command(order, 'pack', {positionIds: [line.positionId]}))).order
      assert.equal(order.lines.find(l => l.part === line.part).packedAt, slot.pack)
      event([line], 'pack', slot.pack)
    }
    if (id === '07') {
      order = (await post(command(order, 'correct', {step: 'pack', confirmed: true,
        positionIds: [first.positionId], reason: 'DEV: Packhaken vor Abschluss berichtigt'}))).order
      assert(!order.lines.find(l => l.part === first.part).packed)
      event([first], 'correct', slot.pack)
      order = (await post(command(order, 'pack', {positionIds: [first.positionId]}))).order
      event([first], 'pack', slot.pack)
    }
    order = (await post(command(order, 'finishPack'))).order
    assert.equal(order.packComplete, true)
    event(booked.lines, 'finishPack', slot.pack)
    assert.deepEqual(await read(post, ref), order)
    checkCounts(order, booked, () => [0, 0, 0, 0])
    await checkpoint(fixture, stock, () => [0, 0, 0, 0])
    t.diagnostic(`${ref} P4 · ${order.lines.length} Positionen gepackt · ${iso(slot.pack)}`)
  })
  await withServer(fixture, slot.start, false, async ({post, stock}) => {
    const packed = await read(post, ref)
    assert.equal(packed.packComplete, true)
    const invalid = await post(command(packed, 'issue', {positionIds: ids.slice(1)}), false)
    assert(['INVALID', 'CONFLICT'].includes(invalid.code))
    assert.deepEqual(await read(post, ref), packed)
    const issue = command(packed, 'issue', {positionIds: ids})
    const [{order}, replay] = await Promise.all([post(issue), post(issue)])
    assert.deepEqual(replay.order, order)
    const stale = await post({...issue, key: randomUUID()}, false)
    assert.equal(stale.code, 'VERSION')
    assert.deepEqual(await read(post, ref), order, 'P5 replay cannot move quantities twice')
    checkCounts(order, booked, l => [l.held, 0, 0, 0])
    for (const line of order.lines) assert.equal(line.issuedAt, slot.start)
    event(booked.lines, 'issue', slot.start)
    await checkpoint(fixture, stock, l => [l.held, 0, 0, 0])
    t.diagnostic(`${ref} P5 · ${slot.delivery ? 'Lieferung mit Aufbau' : 'Ausgabe'} · ${iso(slot.start)}`)
  })
  const returnedAt = slot.end + (slot.delivery ? 7200000 : 0)
  await withServer(fixture, returnedAt, false, async ({post, stock}) => {
    let order = await read(post, ref)
    checkCounts(order, booked, l => [l.held, 0, 0, 0])
    const early = await post(command(order, 'release', {positionIds: [first.positionId]}), false)
    assert(['INVALID', 'CONFLICT'].includes(early.code))
    assert.deepEqual(await read(post, ref), order)
    if (id === '10') {
      const others = booked.lines.filter(l => l.part !== fan.part)
      order = (await post(command(order, 'return', {positionIds: others.map(l => l.positionId)}))).order
      event(others, 'return', returnedAt)
      checkCounts(order, booked, l => [l.held, l.part === fan.part ? 0 : l.held, 0, 0])
      await checkpoint(fixture, stock, l => [l.held, l.part === fan.part ? 0 : l.held, 0, 0])
      order = (await post(command(order, 'return', {positionIds: [fan.positionId]}))).order
      event([fan], 'return', returnedAt)
    } else if (id === '02') {
      const excessive = await post(command(order, 'return', {positionIds: [mat.positionId], qty: mat.held + 1}), false)
      assert(['INVALID', 'CONFLICT'].includes(excessive.code))
      assert.deepEqual(await read(post, ref), order)
      order = (await post(command(order, 'return', {positionIds: [mat.positionId], qty: 2}))).order
      event([mat], 'return', returnedAt, () => 2)
      checkCounts(order, booked, l => [l.held, l.part === mat.part ? 2 : 0, 0, 0])
      await checkpoint(fixture, stock, l => [l.held, l.part === mat.part ? 2 : 0, 0, 0])
      order = (await post(command(order, 'return', {positionIds: [mat.positionId]}))).order
      event([mat], 'return', returnedAt, l => l.held - 2)
      const others = booked.lines.filter(l => l.part !== mat.part)
      order = (await post(command(order, 'return', {positionIds: others.map(l => l.positionId)}))).order
      event(others, 'return', returnedAt)
    } else {
      order = (await post(command(order, 'return', {positionIds: ids}))).order
      event(booked.lines, 'return', returnedAt)
    }
    checkCounts(order, booked, l => [l.held, l.held, 0, 0])
    for (const line of order.lines) assert.equal(line.returnedAt, returnedAt)
    await checkpoint(fixture, stock, l => [l.held, l.held, 0, 0])
    t.diagnostic(`${ref} P6 · ${slot.delivery ? 'Abbau und Rückholung' : 'Rücknahme'} · ${iso(returnedAt)}`)
  })
  const availability = {asOf: endDate, from: slot.ready, to: slot.ready + 3600000}
  await withServer(fixture, slot.ready, true, async ({post, stock, shop}) => {
    let order = await read(post, ref)
    checkCounts(order, booked, l => [l.held, l.held, 0, 0])
    const held = await stock(availability)
    assert.equal(held.summary[model].free, 0, 'P7 returning material must stay unavailable until release')
    if (id === '02') {
      const failed = {clean: true, dry: false, passed: false, reason: 'DEV: nass, zunächst gesperrt'}
      order = (await post(command(order, 'check', {positionIds: [fan.positionId], ...failed}))).order
      event([fan], 'check', slot.ready)
      assert.equal(order.lines.find(l => l.part === fan.part).failedAt, slot.ready)
      const denied = await post(command(order, 'release', {positionIds: [fan.positionId]}), false)
      assert(['INVALID', 'CONFLICT'].includes(denied.code))
      assert.deepEqual(await read(post, ref), order)
      order = (await post(command(order, 'correct', {positionIds: [fan.positionId], step: 'check',
        confirmed: true, reason: 'DEV: nach Trocknung Prüfung wiederholen'}))).order
      event([fan], 'correct', slot.ready)
    }
    if (id === '02') {
      order = (await post(command(order, 'check', {positionIds: [mat.positionId], qty: 2, ...inspection}))).order
      event([mat], 'check', slot.ready, () => 2)
      checkCounts(order, booked, l => [l.held, l.held, l.part === mat.part ? 2 : 0, 0])
    }
    for (const line of booked.lines) {
      order = (await post(command(order, 'check', {positionIds: [line.positionId], ...inspection}))).order
      event([line], 'check', slot.ready, l => l.held - (id === '02' && l.part === mat.part ? 2 : 0))
    }
    checkCounts(order, booked, l => [l.held, l.held, l.held, 0])
    assert.equal((await stock(availability)).summary[model].free, 0, 'P7 check alone does not release')
    if (id === '02') {
      order = (await post(command(order, 'release', {positionIds: [mat.positionId], qty: 1}))).order
      event([mat], 'release', slot.ready, () => 1)
      checkCounts(order, booked, l => [l.held, l.held, l.held, l.part === mat.part ? 1 : 0])
    }
    for (const line of booked.lines) {
      order = (await post(command(order, 'release', {positionIds: [line.positionId]}))).order
      event([line], 'release', slot.ready, l => l.held - (id === '02' && l.part === mat.part ? 1 : 0))
    }
    assert.deepEqual(await read(post, ref), order)
    checkCounts(order, booked, l => [l.held, l.held, l.held, l.held])
    for (const line of order.lines) assert.equal(line.materialAt, slot.ready)
    await checkpoint(fixture, stock, l => [l.held, l.held, l.held, l.held])
    const released = await stock(availability)
    for (const [article, qty] of Object.entries(owned)) assert.equal(released.summary[article].free, qty, `P7 Wiederverfügbarkeit ${article}`)
    for (const [part, history] of expected) {
      const item = released.material.find(item => item.part === part)
      assert(item, `P7 Lagerhistorie ${part}`)
      if (!['mat', 'vest'].includes(byPart[part].id)) assert.equal(item.location, 'Lager')
      const actual = item.history.filter(item => item.ref === ref)
      assert.deepEqual(actual.map(({action, at, qty}) => ({action, at, qty})), history, part)
      for (const movement of actual) assert.equal(movement.positionId, byPart[part].positionId)
    }
    assert(!(await holdDays(shop, model)).includes(dayAfter(endDate)), 'P7 next rental day publicly available')
    const finalBooking = await currentBooking(fixture, ref)
    assert(!finalBooking.payment && !finalBooking.paymentDone, 'Material must not settle or collect rent')
    t.diagnostic(`${ref} P7 · ${order.lines.length} Positionen geprüft und freigegeben · ${iso(slot.ready)}`)
  })
}

for (const row of cases.filter(([id]) => selection.includes(id))) {
  for (const engine of engines) {
    test(`HB-QA-001 E2E-${row[0]} · ${engine}`, {timeout: 90000}, async t => {
      const fixture = await setup(t, engine)
      const booked = await book(fixture, row, t)
      await runMaterial(fixture, row, booked, t)
    })
  }
}

if (selection.includes('02')) {
  for (const engine of engines) {
    test(`HB-QA-001 R03 · Set 2 und Hartfläche bleiben Anfragen · ${engine}`, {timeout: 30000}, async t => {
      const fixture = await setup(t, engine)
      await withServer(fixture, Date.parse(now), true, async ({post, shop, stock}) => {
        const date = '2027-06-10'
        const before = await stock()
        const available = await holdDays(shop, 'M')
        const variants = [['rasen', ['safety-set-2'], 30100], ['hartflaeche', [], 16900]]
        for (const [surface, extras, totalCents] of variants) {
          const payload = {key: randomUUID(), selection: {slug: models.M, date, endDate: date, fulfilment: 'pickup', extras},
            values: {...customerValues('Sonderanfrage', null, false), surface}, paymentMethod: 'inquiry', totalCents}
          const rejected = await json(`${shop}/api/bestellen`, {...payload, paymentMethod: 'reserve'}, false)
          assert.equal(rejected.code, 'RESELECT')
          const {reference, inquiry} = await json(`${shop}/api/bestellen`, payload)
          assert(reference)
          assert.equal(inquiry, true)
          const result = await post({action: 'pack', ref: reference, version: 1,
            key: randomUUID(), positionIds: [JSON.stringify([reference, 'M-1'])]}, false)
          assert(['NOT_FOUND', 'VERSION'].includes(result.code), result.code)
        }
        assert.equal((await fixture.query('SELECT ref FROM dis_orders')).length, 0)
        assert.equal((await fixture.query('SELECT ref FROM lag_line')).length, 0)
        assert.deepEqual(await holdDays(shop, 'M'), available)
        assert.deepEqual(await stock(), before)
      })
    })
  }
}
