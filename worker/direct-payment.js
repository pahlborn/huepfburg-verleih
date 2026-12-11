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

async function startCheckout(env, order, owner, token, origin) {
  const index = 'test/checkout/' + owner
  const recorded = await env.BUCKET.get(index)
  if (recorded) {
    const checkout = await recorded.json()
    await updateQueue(env.BUCKET,checkout.id,true)
    return checkout.url
  }
  const data = await mollie(env, '', {
    method: 'POST', headers: {'Idempotency-Key': order.reference},
    body: JSON.stringify({
      amount: {currency:'EUR', value:money(order.price.totalCents)},
      description: order.castle + ' · ' + order.reference,
      method:'creditcard', redirectUrl: origin + '/zahlung/?vorgang=' + token,
      webhookUrl: origin + '/api/mollie/webhook',
      metadata: {reference:order.reference},
    }),
  })
  const checkout = new URL(data._links.checkout.href)
  if (data.mode !== 'test' || !paymentId.test(data.id) || checkout.protocol !== 'https:') throw Error('Ungültiger Test-Checkout')
  await env.BUCKET.put('test/mollie/' + data.id, JSON.stringify(owner), onlyNew)
  await env.BUCKET.put(index, JSON.stringify({id:data.id,url:checkout.href}), onlyNew)
  await updateQueue(env.BUCKET,data.id,true)
  return checkout.href
}

async function reconcile(env, id, updateCalendar, sendNotice) {
  if (!paymentId.test(id)) return null
  const mapping = await env.BUCKET.get('test/mollie/' + id)
  if (!mapping) return null
  const owner = await mapping.json()
  const key = 'test/orders/' + owner
  const record = await env.BUCKET.get(key)
  const order = await record.json()
  if (order.paymentDone) {
    await updateQueue(env.BUCKET,id,false)
    return order
  }
  const payment = await mollie(env, '/' + id)
  if (!order.test || order.paymentMethod !== 'direct' || payment.id !== id || payment.mode !== 'test'
    || payment.metadata?.reference !== order.reference || payment.amount?.currency !== 'EUR'
    || payment.amount?.value !== money(order.price.totalCents)) throw Error('Zahlung und Buchung stimmen nicht überein')
  if (payment.status !== 'paid' && !['failed','canceled','expired'].includes(payment.status)) return order
  const paid = payment.status === 'paid'
  await updateCalendar(env, order, paid)
  order.status = paid ? 'gebucht' : 'aufgehoben'
  order.payment = {id, status: payment.status}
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
  const saved = await env.BUCKET.put(key, JSON.stringify(order), {onlyIf:new Headers({'If-Match':'"' + record.etag + '"'})})
  if (!saved) throw Error('Parallele Aktualisierung; erneut prüfen')
  if (order.paymentDone) await updateQueue(env.BUCKET,id,false)
  return order
}
module.exports = {startCheckout,reconcile}
