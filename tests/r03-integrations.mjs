import assert from 'node:assert/strict'
import test from 'node:test'
import {deadline, documentFor, testCalendar, testMail} from '../dev/disposition/test-effects.mjs'
import {mollieTest} from '../dev/disposition/test-provider.mjs'

const now = Date.parse('2027-05-01T08:00:00Z')
const ref = 'TEST-00112233-4455-6677-8899-AABBCCDDEEFF'
const eventId = 'ab00112233445566778899aabbccddeeff'
const origin = 'https://dev.invalid'
const token = '11112233-4455-6677-8899-aabbccddeeff'
const link = origin + '/einladung/#ref=' + ref + '&token=' + token
const mailboxes = {customer: 'kunde@example.invalid', operator: 'vermieter@example.invalid'}
const booking = {
  reference: ref,
  castle: 'Partyburg',
  s: {date: '2027-06-12', endDate: '2027-06-13', fulfilment: 'delivery'},
  v: {otherDelivery: true, venueStreet: 'Synthetischer Lieferweg 8', venuePostal: '85757', venueCity: 'Karlsfeld'},
  price: {lines: [{label: 'Lieferpauschale', cents: 8900}], totalCents: 48700, depositCents: 20000},
}
const slot = {
  start: Date.parse('2027-06-12T06:00:00Z'),
  plan: {pickup: '08:00-10:00', back: '16:00-18:00', start: '', end: '', party: '11:30'},
}

function isolated(t) {
  const unexpected = t.mock.method(globalThis, 'fetch', () => assert.fail('Externer Aufruf'))
  t.after(() => assert.equal(unexpected.mock.callCount(), 0))
}

function mailFixture(options = {}) {
  const records = new Map()
  const sent = []
  const store = {
    async put(key, value, options) {
      assert.equal(options?.onlyIf.get('If-None-Match'), '*', 'Versandbeleg muss bedingt geschrieben werden')
      if (records.has(key)) return null
      records.set(key, JSON.parse(value))
      return true
    },
    async get(key) {
      return records.has(key) ? Response.json(records.get(key)) : null
    },
  }
  const settings = () => ({
    mode: 'test', origin, mailboxes, store, now: () => now,
    sendBookingMail: async (id, message) => {
      sent.push({id, ...message})
      return 'zum Versand angenommen'
    },
    lookup: async () => assert.fail('Unerwarteter Zustellabgleich'),
    ...options,
  })
  return {settings, sent, records, deliver: testMail(settings())}
}

test('TEST-Mail bindet Einladung, Empfänger und 24-Stunden-Frist an dieselbe Referenz', async t => {
  isolated(t)
  const {deliver, sent, settings} = mailFixture()
  const invitation = documentFor(booking, slot, 'MAIL-03')
  const receipt = await deliver(invitation, {link})
  assert.equal(receipt.id, ref + '-MAIL-03')
  assert.deepEqual({sentAt: receipt.sentAt, hours: receipt.hours, expiresAt: receipt.expiresAt},
    {sentAt: now, hours: 24, expiresAt: now + 86400000})
  const [message] = sent
  assert.equal(message.to, mailboxes.customer)
  for (const value of [ref, 'Lieferung mit Aufbau', 'Rückholung mit Abbau', 'Synthetischer Lieferweg 8',
    '08:00-10:00', '16:00-18:00', '487,00', '200,00', link]) assert.ok(message.text.includes(value), value)

  assert.deepEqual(await testMail(settings())(invitation, {link}), receipt)
  assert.equal(sent.length, 1)
  await assert.rejects(deliver({...invitation, text: invitation.text + '\nGeändertes Angebot'}, {link}))
  assert.equal(sent.length, 1)
  for (const kind of ['MAIL-04', 'MAIL-05']) await deliver(documentFor(booking, slot, kind))
  assert.deepEqual(sent.slice(1).map(({to}) => to), [mailboxes.customer, mailboxes.operator])
  assert.ok(sent.slice(1).every(({text}) => !text.includes(token) && text.includes('keine Mietzahlung')))
  assert.throws(() => deadline(now, 0))
})

test('TEST-Mail sperrt falsche Rolle, Umgebung und Einladung ohne passende Zuordnung', async t => {
  isolated(t)
  const {deliver, records, sent, settings} = mailFixture()
  const invitation = documentFor(booking, slot, 'MAIL-03')
  assert.throws(() => testMail({...settings(), mode: 'live'}))
  assert.throws(() => testMail({...settings(), mailboxes: {customer: 'A@b.invalid', operator: 'a@B.invalid'}}))
  await assert.rejects(deliver({...invitation, role: 'operator'}, {link}))
  for (const invalid of [
    link.replace(origin, 'https://other.invalid'),
    link.replace('https:', 'http:'),
    link.replace('/einladung/', '/zahlung/'),
    link.replace(ref, 'TEST-AA'),
    link.replace('&token=' + token, ''),
  ]) await assert.rejects(deliver(invitation, {link: invalid}))
  assert.equal(records.size, 0)
  assert.equal(sent.length, 0)
})

test('TEST-Mail gleicht Timeout anhand stabiler Kennung ab und sendet nicht erneut', async t => {
  isolated(t)
  const receiptId = ref + '-MAIL-03'
  let attempts = 0
  let receipt
  const {deliver, settings, records} = mailFixture({
    sendBookingMail: async id => {
      assert.equal(id, receiptId)
      attempts += 1
      throw new DOMException('Zeitlimit', 'TimeoutError')
    },
    lookup: async (id, to) => {
      assert.equal(id, receiptId)
      assert.equal(to, mailboxes.customer)
      return receipt
    },
  })
  const invitation = documentFor(booking, slot, 'MAIL-03')
  assert.equal((await deliver(invitation, {link})).status, 'pending')
  assert.equal(records.size, 1)
  const resume = testMail(settings())
  receipt = {id: 'fremd', to: mailboxes.customer, accepted: true, sentAt: now + 1234}
  await assert.rejects(resume(invitation, {link}))
  receipt.id = receiptId
  assert.equal((await resume(invitation, {link})).expiresAt, now + 1234 + 86400000)
  assert.equal(attempts, 1)
})

test('TEST-Mail behält bei zwei Bestätigern genau den zuerst gesicherten Versandzeitpunkt', async t => {
  isolated(t)
  const receiptId = ref + '-MAIL-03'
  let allowFirstSend
  let attempts = 0
  const awaitingFirstSend = new Promise(resolve => { allowFirstSend = resolve })
  const {deliver, settings, records} = mailFixture({
    sendBookingMail: async () => {
      attempts += 1
      return awaitingFirstSend
    },
    lookup: async () => ({id: receiptId, to: mailboxes.customer, accepted: true, sentAt: now + 1234}),
  })
  const invitation = documentFor(booking, slot, 'MAIL-03')
  const first = deliver(invitation, {link})
  try {
    const reconciled = await testMail(settings())(invitation, {link})
    assert.equal(reconciled.sentAt, now + 1234)
    allowFirstSend('zum Versand angenommen')
    assert.deepEqual(await first, reconciled)
    assert.equal(attempts, 1)
    assert.deepEqual(records.get('test/dispatch/' + receiptId + '/accepted'), reconciled)
  } finally {
    allowFirstSend('zum Versand angenommen')
    await first.catch(() => {})
  }
})

const calendarId = 'approved@example.invalid'
const event = {
  id: eventId, etag: '"original"', status: 'confirmed', transparency: 'opaque',
  summary: '[PARTY] RESERVIERT · Synthetisch', description: 'Vorläufig',
  start: {date: '2027-06-12'}, end: {date: '2027-06-14'},
  extendedProperties: {private: {reservation: ref, revision: '1', retained: 'yes'}},
}
const calendarOrder = {
  ref, eventId, model: 'P', date: '2027-06-12', endDate: '2027-06-13',
  status: 'booked', version: 2, description: 'Gebucht · 08:00–10:00 und 16:00–18:00',
}
const calendarOptions = {
  mode: 'test', testCalendarId: calendarId, approvedCalendarId: calendarId,
  accessToken: async () => 'synthetic',
}

test('TEST-Kalender liest nach verlorenem PATCH dieselbe ID und wiederholt nur lesend', async t => {
  isolated(t)
  let current = structuredClone(event)
  const calls = []
  const reconcile = testCalendar({...calendarOptions, request: async (url, init) => {
    const target = new URL(url)
    assert.equal(target.origin, 'https://www.googleapis.com')
    assert.equal(decodeURIComponent(target.pathname), '/calendar/v3/calendars/' + calendarId + '/events/' + eventId)
    assert.equal(init.redirect, 'error')
    assert.ok(init.signal instanceof AbortSignal)
    assert.equal(init.headers.Authorization, 'Bearer synthetic')
    calls.push(init.method ?? 'GET')
    if (init.method === 'PATCH') {
      assert.equal(target.search, '?sendUpdates=none')
      assert.equal(init.headers['If-Match'], '"original"')
      const body = JSON.parse(init.body)
      assert.deepEqual(body, {
        summary: '[PARTY] GEBUCHT · Synthetisch', description: calendarOrder.description,
        extendedProperties: {private: {reservation: ref, revision: '2', retained: 'yes'}},
      })
      current = {...current, ...body, etag: '"saved"'}
      throw new DOMException('Antwort verloren', 'TimeoutError')
    }
    return Response.json(current)
  }})
  assert.equal((await reconcile(calendarOrder)).status, 'confirmed')
  assert.equal((await reconcile(calendarOrder)).etag, '"saved"')
  assert.deepEqual(calls, ['GET', 'PATCH', 'GET', 'GET'])
})

test('TEST-Kalender stoppt bei falscher Referenz, fremdem Kalender und gescheitertem PATCH', async t => {
  isolated(t)
  let current = structuredClone(event)
  const calls = []
  const request = async (_url, init) => {
    calls.push(init.method ?? 'GET')
    return init.method === 'PATCH' ? new Response(null, {status: 412}) : Response.json(current)
  }
  assert.throws(() => testCalendar({...calendarOptions, testCalendarId: 'other', request}))
  const reconcile = testCalendar({...calendarOptions, request})
  await assert.rejects(reconcile({...calendarOrder, eventId: 'abother'}))
  assert.deepEqual(calls, [])
  current.extendedProperties.private.reservation = 'TEST-AA'
  await assert.rejects(reconcile(calendarOrder))
  current = structuredClone(event)
  await assert.rejects(reconcile({...calendarOrder, status: 'cancelled'}))
  assert.deepEqual(calls, ['GET', 'GET', 'PATCH', 'GET'])
  assert.deepEqual(current, event)
})

const job = {ref, setupId: 'setup1', invitationId: 'invite1', startedAt: now, expiresAt: now + 86400000}
const ids = {customerId: 'cst_customer', paymentId: 'tr_payment', mandateId: 'mdt_mandate'}
const attributes = {reference: ref, setupId: job.setupId, invitationId: job.invitationId}
const payment = {
  id: ids.paymentId, customerId: ids.customerId, mode: 'test', method: 'creditcard', sequenceType: 'first',
  amount: {currency: 'EUR', value: '0.00'}, metadata: attributes, status: 'paid', mandateId: ids.mandateId,
  _links: {checkout: {href: 'https://www.mollie.com/checkout/tr_payment'}},
}
const providerOptions = {key: 'test_fixture', origin, now: () => now}

test('Mollie-TEST startet genau ein Null-Euro-Mandat mit stabilen Wiederholungsschlüsseln', async t => {
  isolated(t)
  const requests = []
  const created = new Map()
  let losePaymentReply = true
  const request = async (url, init) => {
    const target = new URL(url)
    assert.equal(target.origin, 'https://api.mollie.com')
    assert.equal(init.redirect, 'error')
    assert.ok(init.signal instanceof AbortSignal)
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.Authorization, 'Bearer test_fixture')
    const body = JSON.parse(init.body)
    const key = init.headers['Idempotency-Key']
    requests.push(key)
    assert.deepEqual(body.metadata, attributes)
    if (target.pathname === '/v2/customers') {
      assert.equal(key, 'customer-setup1')
      created.set(key, {id: ids.customerId, mode: 'test', metadata: attributes})
    } else {
      assert.equal(target.pathname, '/v2/payments')
      assert.equal(key, 'first-setup1')
      assert.deepEqual(body, {
        amount: {currency: 'EUR', value: '0.00'}, customerId: ids.customerId, method: 'creditcard',
        sequenceType: 'first', description: 'TEST · Karteneinrichtung ' + ref, metadata: attributes,
        redirectUrl: origin + '/einladung/#return=setup1', webhookUrl: origin + '/api/mandat/webhook',
      })
      created.set(key, payment)
      if (losePaymentReply) {
        losePaymentReply = false
        throw new DOMException('Antwort verloren', 'TimeoutError')
      }
    }
    return Response.json(created.get(key))
  }
  const provider = mollieTest({...providerOptions, request})
  await assert.rejects(provider.start(job), {name: 'TimeoutError'})
  assert.deepEqual(await mollieTest({...providerOptions, request}).start(job), {
    customerId: ids.customerId, paymentId: ids.paymentId, checkout: payment._links.checkout.href,
  })
  assert.deepEqual(requests, ['customer-setup1', 'first-setup1', 'customer-setup1', 'first-setup1'])
  assert.equal(created.size, 2)
  await assert.rejects(provider.start({...job, expiresAt: now}))
  await assert.rejects(mollieTest({...providerOptions, now: () => now + 59 * 60000, request}).start(job))
  assert.equal(requests.length, 4)
})

test('Mollie-TEST verifiziert Status, Betrag, Payment und Mandat serverseitig', async t => {
  isolated(t)
  const binding = {customerId: ids.customerId, paymentId: ids.paymentId}
  let currentPayment = structuredClone(payment)
  let mandate = {
    id: ids.mandateId, customerId: ids.customerId, mode: 'test',
    method: 'creditcard', status: 'valid', details: {cardExpiryDate: '2027-07-31'},
  }
  const paths = []
  const request = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.body, undefined)
    const path = new URL(url).pathname
    paths.push(path)
    if (path === '/v2/payments/' + ids.paymentId) return Response.json(currentPayment)
    assert.equal(path, '/v2/customers/' + ids.customerId + '/mandates/' + ids.mandateId)
    return Response.json(mandate)
  }
  assert.throws(() => mollieTest({...providerOptions, key: 'live_fixture', request}))
  const provider = mollieTest({...providerOptions, request})
  assert.deepEqual(await provider.status({...job, binding}), {
    ...binding, mandateId: ids.mandateId, status: 'valid', until: '2027-07-31',
  })
  for (const [status, expected] of [['open', 'open'], ['canceled', 'cancelled'], ['failed', 'invalid'], ['expired', 'invalid']]) {
    currentPayment = {...payment, status, mandateId: null}
    assert.deepEqual(await provider.status({...job, binding}), {...binding, status: expected})
  }
  assert.equal(paths.length, 6)
  for (const mismatch of [
    {id: 'tr_other'}, {customerId: 'cst_other'}, {mode: 'live'}, {method: 'paypal'},
    {sequenceType: 'recurring'}, {amount: {currency: 'EUR', value: '1.00'}},
    {metadata: {...attributes, invitationId: 'invite2'}},
    {metadata: {...attributes, reference: 'TEST-AA'}},
    {metadata: {...attributes, setupId: 'setup2'}},
  ]) {
    currentPayment = {...payment, ...mismatch}
    await assert.rejects(provider.status({...job, binding}))
  }
  currentPayment = payment
  mandate = {...mandate, customerId: 'cst_other'}
  await assert.rejects(provider.status({...job, binding}))
})

test('MAIL-03 · zu wenig Restlaufzeit vor Übergabe sperrt den Erstversand', async t=>{
  isolated(t)
  const {deliver,sent,records}=mailFixture()
  await assert.rejects(deliver(documentFor(booking,slot,'MAIL-03'),{link,latestSend:now-1}))
  assert.equal(sent.length,0)
  assert.equal(records.size,0)
})

test('Freigabe · reduzierter Löschbeleg nur nach verifiziertem Ereignis, auch nach Neustart',async t=>{
  isolated(t)
  const {store}=mailFixture().settings()
  let gone=true,patches=0
  const run=()=>testCalendar({...calendarOptions,store,request:async(_,init)=>{
    if(init.method==='PATCH'){
      patches++
      gone=true
      throw Error('timeout')
    }
    return gone?new Response(null,{status:410}):Response.json(event)
  }})({...calendarOrder,status:'cancelled'})
  await assert.rejects(run())
  gone=false
  assert.equal((await run()).status,'cancelled')
  assert.equal((await run()).status,'cancelled')
  assert.equal(patches,1)
})
