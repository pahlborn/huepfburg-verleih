const safety=require('safety')
const {requiresInquiry}=require('@/lib/booking-validation')
const { changeHold } = require('google-calendar')
const apiRoot = 'https://api.mollie.com/v2/payments'
const onlyNew = {onlyIf: new Headers({'If-None-Match': '*'})}
const money = cents => (cents / 100).toFixed(2)
const paymentId = /^tr_[a-zA-Z0-9]+$/

async function mollie(env, path, options = {}) {
  const response = await fetch(apiRoot + path, {
    ...options, redirect: 'error', signal: AbortSignal.timeout(12000),
    headers: {Authorization: 'Bearer ' + env.MOLLIE_TEST_KEY, 'Content-Type': 'application/json', ...options.headers},
  })
  if (!response.ok) throw Error('Mollie: HTTP ' + response.status)
  return response.json()
}

async function updateQueue(store, id, add) {
  const name = 'test/payment-queue'
  for (let attempt = 0; attempt < 8; attempt++) {
    const item = await store.get(name)
    const ids = item ? await item.json() : []
    if (ids.includes(id) === add) return
    const condition = item ? {onlyIf:new Headers({'If-Match':'"' + item.etag + '"'})} : onlyNew
    if (await store.put(name,JSON.stringify(add ? [...ids,id] : ids.filter(value => value !== id)),condition)) return
  }
  throw Error('Zahlungsabgleich belegt')
}

// Persist the checkout first. A retry can complete both links and the
// reconciliation queue without sending another payment creation request.
async function linkCheckout(store, owner, checkout) {
  const name = 'test/mollie/' + checkout.id
  if (!await store.put(name, JSON.stringify(owner), onlyNew)) {
    if (await (await store.get(name)).json() !== owner) throw Error('Zahlung bereits zugeordnet')
  }
  await updateQueue(store,checkout.id,true)
}

async function startCheckout(env, order, owner, token, origin) {
  const index = 'test/checkout/' + owner
  const recorded = await env.BUCKET.get(index)
  if (recorded) {
    await linkCheckout(env.BUCKET, owner, await recorded.json())
    return null // A previous checkout might no longer be payable.
  }
  // Preserve recorded payments, but never start an unchecked attempt.
  if(requiresInquiry(order.v,order.s.extras)) throw Error('Auswahl vor Zahlungsstart erneut prüfen.')
  if(order.paymentMethod==='invitation' ? !await safety.valid(order) : safety.required(order))
    throw Error('Eigenlösung vor Zahlungsstart prüfen')
  // Mollie caches idempotency keys for one hour. Never retry an old or
  // undated attempt as a new payment. This is NOT a reservation deadline.
  const age = Date.now() - order.checkoutStartedAt
  if (!(age >= 0 && age < 59 * 60000) || order.checkoutOrigin !== origin) {
    throw Error('Zahlungszuordnung manuell prüfen')
  }
  // Store the reverse lookup before the API call, independently of its response.
  const ref = 'test/attempt/' + order.reference
  if (!await env.BUCKET.put(ref,JSON.stringify(owner),onlyNew) &&
      await (await env.BUCKET.get(ref)).json() !== owner) throw Error('Referenz bereits vergeben')
  const data = await mollie(env, '', {
    method: 'POST', headers: {'Idempotency-Key': order.reference},
    body: JSON.stringify({
      amount: {currency:'EUR', value:money(order.price.totalCents)},
      description: order.castle + ' · ' + order.reference,
      redirectUrl: origin + (order.paymentMethod === 'invitation' ? '/api/einladung#' : '/zahlung/?vorgang=') + token,
      webhookUrl: origin + '/api/mollie/webhook',
      metadata: {reference:order.reference},
    }),
  })
  const checkout = new URL(data._links.checkout.href)
  if (data.mode !== 'test' || !paymentId.test(data.id) || checkout.protocol !== 'https:') throw Error('Ungültiger Test-Checkout')
  const entry = {id:data.id,url:checkout.href}
  if (!await env.BUCKET.put(index, JSON.stringify(entry), onlyNew)) {
    if ((await (await env.BUCKET.get(index)).json()).id !== entry.id) throw Error('Widersprüchliche Zahlungs-ID')
    return null
  }
  await linkCheckout(env.BUCKET,owner,entry)
  return checkout.href
}

const match = etag => ({onlyIf:new Headers({'If-Match':'"' + etag + '"'})})
const released = ['failed','canceled','expired']

function matches(payment, order, id) {
  return payment.id === id && payment.mode === 'test' && payment.metadata?.reference === order.reference
    && payment.amount?.currency === 'EUR' && payment.amount?.value === money(order.price.totalCents)
}

// An interrupted create can leave a payment without a local ID. Resolve
// only from the provider's authenticated response and our pre-existing order.
async function recoverCheckout(env, id) {
  const store = env.BUCKET
  const payment = await mollie(env,'/' + id)
  const ref = payment.metadata?.reference
  if (!/^TEST-[A-F0-9-]{36}$/.test(ref)) return
  const attempt = await store.get('test/attempt/' + ref)
  if (!attempt) return
  const owner = await attempt.json()
  const order = await (await store.get('test/orders/' + owner)).json()
  if (!order.test || !payableMethod(order) || order.status !== 'reserviert'
    || !matches(payment,order,id)) throw Error('Abweichende Zahlungszuordnung')
  const url = payment._links?.checkout?.href
  const entry = {id,url:typeof url === 'string' && url.startsWith('https://') ? url : null}
  const index = 'test/checkout/' + owner
  if (!await store.put(index, JSON.stringify(entry), onlyNew) &&
      (await (await store.get(index)).json()).id !== id) throw Error('Andere Zahlungs-ID')
  await linkCheckout(store,owner,entry)
}

async function reconcile(env, id, updateCalendar, sendNotice, expectedOwner) {
  if (!paymentId.test(id)) return null
  const store = env.BUCKET
  const name = 'test/mollie/' + id
  let mapping = await store.get(name)
  if (!mapping && !expectedOwner) {
    await recoverCheckout(env,id)
    mapping = await store.get(name)
  }
  if (!mapping) return null
  const owner = await mapping.json()
  if (expectedOwner && owner !== expectedOwner) throw Error('Abweichender Vorgang')
  const checkout = await (await store.get('test/checkout/' + owner)).json()
  if (checkout.id !== id) throw Error('Abweichender Checkout')
  const key = 'test/orders/' + owner
  // Cross-process lease. A concurrent caller must not send another notice
  // or use a cached open URL while the payment is changing.
  const lockKey = 'test/reconcile/' + id
  const prior = await store.get(lockKey)
  if (prior && (await prior.json()).until > Date.now()) return null
  const lock = await store.put(lockKey, JSON.stringify({until: Date.now()+180000}), prior ? match(prior.etag) : onlyNew)
  if (!lock) return null
  try {
    return await settle(env, id, key, updateCalendar, sendNotice)
  } finally {
    await store.put(lockKey, '{}', match(lock.etag))
  }
}

async function settle(env, id, key, updateCalendar, sendNotice) {
  const store = env.BUCKET
  let record = await store.get(key)
  const order = await record.json()
  async function save() {
    record = await store.put(key, JSON.stringify(order), match(record.etag))
    if (!record) throw Error('Parallele Aktualisierung; erneut prüfen')
  }
  if (order.paymentDone && (order.status === 'gebucht' ||
      (order.status === 'aufgehoben' && order.payment?.status === 'paid'))) {
    await updateQueue(store,id,false)
    return order
  }
  if (!order.test || !payableMethod(order) || (order.payment && order.payment.id !== id)) {
    throw Error('Ungültige Zahlungszuordnung')
  }
  // A verified payment survives downstream failures. Resume its calendar
  // and per-recipient delivery without depending on another API response.
  if (order.payment?.status !== 'paid') {
    const payment = await mollie(env, '/' + id)
    if (!matches(payment,order,id)) {
      order.paymentIssue = 'mismatch'
      await save()
      throw Error('Zahlung und Buchung stimmen nicht überein')
    }
    if (order.status === 'aufgehoben' && !released.includes(payment.status)) {
      // A late credit cannot reclaim a released date, even on repeated callbacks.
      order.paymentIssue = 'conflict-after-release'
      await save()
      if (!order.releasePending) await updateQueue(store,id,false)
      return order
    }
    if (order.paymentIssue === 'conflict-after-release') return order
    delete order.paymentIssue
    order.payment = {id, status:['open','pending','authorized','paid',...released].includes(payment.status) ? payment.status : 'unknown'}
    await save()
    if (order.paymentDone) {
      await updateQueue(store,id,false)
      return order
    }
    if (payment.status !== 'paid' && !released.includes(payment.status)) return order
  }
  const paid = order.payment.status === 'paid'
  if (paid && order.status === 'aufgehoben') return order
  if (paid && order.paymentMethod === 'direct' && env.BUCKET.inventory?.confirmPaid)
    await env.BUCKET.inventory.confirmPaid(order)
  if (order.status !== 'gebucht' && order.status !== 'aufgehoben') {
    await updateCalendar(env, order, paid)
    if (!paid) order.releasePending = true
    order.status = paid ? 'gebucht' : 'aufgehoben'
    await save()
  }
  if (!paid) {
    if (env.releaseReservation) await env.releaseReservation(order)
    else await changeHold(store,order,false)
    delete order.releasePending
  }
  if (paid) {
    const details = [order.reference, order.castle + ' · ' + order.s.date + ' bis ' + order.s.endDate,
      'Bezahlt: ' + money(order.price.totalCents) + ' EUR', 'Kaution bei Übergabe: ' + money(order.price.depositCents) + ' EUR'].join('\n')
    const results = await Promise.all([
      sendNotice(env,order,'bezahlt-kunde',order.v.email.trim(),'Ihre Buchungsbestätigung','Ihre Hüpfburg ist verbindlich gebucht.\n\n' + details),
      sendNotice(env,order,'bezahlt-vermieter',env.ORDER_RECIPIENT,'Verbindliche Buchung · bezahlt',
        details + '\n' + order.v.firstName + ' ' + order.v.lastName + '\n' + order.v.email + '\n' + order.v.phone),
    ])
    order.paymentDone = results.every(result => result === 'zum Versand angenommen')
  } else order.paymentDone = true
  await save()
  if (order.paymentDone) await updateQueue(store,id,false)
  return order
}
function payableMethod(order) {
  return order.paymentMethod === 'direct' ||
    (order.paymentMethod === 'invitation' && order.review?.phase === 'paying' &&
      Number.isSafeInteger(order.checkoutStartedAt))
}

// Caller checks the current link and stores the start intent under the
// submission lease. Status reads and background recovery never create money
// movements, even when the response to a previous POST is missing.
async function invitationPayment(env, order, owner, token, origin, updateCalendar, sendNotice, start = false) {
  if (!order.test || order.paymentMethod !== 'invitation' || !payableMethod(order) ||
      env.BOOKING_LIVE === 'yes' || !/^test_[A-Za-z0-9]+$/.test(env.MOLLIE_TEST_KEY || '')) {
    throw Error('Einladungszahlung nicht verfügbar')
  }
  const store = env.BUCKET
  const index = 'test/checkout/' + owner
  let record = await store.get(index)
  if (!record && start && token && !requiresInquiry(order.v,order.s.extras) && order.status === 'reserviert' && !order.payment && !order.paymentIssue) {
    await startCheckout(env,order,owner,token,origin)
    record = await store.get(index)
  }
  const unknown = {reference:order.reference,status:order.status,payment:'unknown'}
  if (!record) return unknown
  const checkout = await record.json()
  // Repair a crash between recording the checkout and enqueueing it.
  if (!order.paymentDone) await linkCheckout(store,owner,checkout)
  const current = await reconcile(env,checkout.id,updateCalendar,sendNotice,owner)
  if (!current) return unknown
  const payment = current.paymentIssue ? 'unknown' : current.payment?.status || 'unknown'
  return {reference:current.reference,status:current.status,payment,
    ...(payment === 'open' && checkout.url && !requiresInquiry(current.v,current.s.extras) && await safety.valid(current) ? {checkout:checkout.url} : {})}
}

module.exports = {startCheckout,reconcile,linkCheckout,invitationPayment}
