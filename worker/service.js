// Server-only booking service. Local claims and Google Calendar both constrain availability.
// Customer records and the accepted terms are stored separately from calendar reads.
const { startCheckout, reconcile, linkCheckout } = require('direct-payment')
const { updatePaidCalendar } = require('google-calendar')
const { getCastle } = require('@/lib/castles')
const { getRangeSelectability } = require('@/lib/booking-rules')
const { googleDays, ensureReservationEvent, resolveCalendarId } = require('google-calendar')
const { latestBookableDate } = require('@/lib/booking-rules')
const { todayISO, isValidISODate } = require('@/lib/dates')
const inquiry=require('inquiry')
const {requested}=require('@/lib/booking-time')
const { validateBookingForm, emptyBookingForm, requiresInquiry } = require('@/lib/booking-validation')
const { calculatePrice } = require('@/lib/pricing')
const { sanitizeExtras } = require('@/lib/extras')
const { siteConfig } = require('@/lib/site-config')
const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const fail = (message,status=400) => json({message},status)
const money = cents => (cents/100).toLocaleString('de-DE',{minimumFractionDigits:2})+' EUR'
const keyPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const {hash,required}=require('safety')
function reviewReceipt(order) {
  const {clock,receipt,receiptUnconfirmed}=order.review
  const callRequested=clock.short || clock.personal
  return json({reference:order.reference,test:order.test,callRequested,
    ...(callRequested?{callPhone:clock.phone}:{}),
    mail:receipt || receiptUnconfirmed?'Versand ausstehend':'zum Versand angenommen'})
}
async function read(bucket,key) {
  const object = await bucket.get(key)
  return object ? {value:await object.json(),etag:object.etag} : {value:null,etag:null}
}
function mode(env) {
  return env.BOOKING_LIVE === 'yes' && (env.sendBookingMail || (env.GOOGLE_MAIL_URL && env.BOOKING_MAIL_SECRET)) && env.INVOICE_TAX_ID && env.BOOKING_TAX_MODE === 'small-business' ? 'live' : 'test'
}
async function sendNotice(env, order, kind, to, subject, text) {
  if (!to) return 'nicht eingerichtet'
  if (env.sendBookingMail) {
    return env.sendBookingMail(order.reference + '-' + kind, {
      to, subject: (order.test ? 'TEST · ' : '') + subject + ' · ' + order.reference, text
    })
  }
  if (!env.GOOGLE_MAIL_URL || !env.BOOKING_MAIL_SECRET) return 'nicht eingerichtet'
  const id = order.reference + '-' + kind
  const key = 'mail/' + id
  if (await env.BUCKET.head(key)) return 'zum Versand angenommen'
  try {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(env.GOOGLE_MAIL_URL)) return 'nicht eingerichtet'
    const payload = JSON.stringify({id, time: Date.now(), to, text, replyTo: env.MAIL_REPLY_TO,
      subject: (order.test ? 'TEST · ' : '') + subject + ' · ' + order.reference})
    const utf8 = new TextEncoder()
    const secret = await crypto.subtle.importKey('raw', utf8.encode(env.BOOKING_MAIL_SECRET),
      {name: 'HMAC', hash: 'SHA-256'}, false, ['sign'])
    const bytes = await crypto.subtle.sign('HMAC', secret, utf8.encode(payload))
    const signature = btoa(String.fromCharCode(...new Uint8Array(bytes)))
    let response = await fetch(env.GOOGLE_MAIL_URL, {method: 'POST', redirect: 'manual',
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify({payload, signature})})
    if ([302, 303].includes(response.status)) {
      const redirect = new URL(response.headers.get('Location'))
      if (redirect.origin !== 'https://script.googleusercontent.com') return 'Versand ausstehend'
      response = await fetch(redirect, {redirect: 'error'})
    }
    if (!response.ok || (await response.json()).ok !== true) return 'Versand ausstehend'
    await env.BUCKET.put(key, 'accepted')
    return 'zum Versand angenommen'
  } catch {
    return 'Versand ausstehend'
  }
}

const review=require('review')
async function receipt(env, order) {
  const {v, s, price, reference} = order
  const address = v.deliveryStreet + ', ' + v.addressPostal + ' ' + v.deliveryCity
  const venue = v.otherDelivery ? v.venueStreet + ', ' + v.venuePostal + ' ' + v.venueCity : address
  const summary = [
    order.castle + ' · ' + s.date + ' bis ' + s.endDate,
    'Reservierungsnummer: ' + reference,
    s.fulfilment === 'delivery' ? 'Lieferung mit Auf- und Abbau: ' + venue : 'Selbstabholung',
    'Wunschzeit: ' + siteConfig.timeSlots.find(slot => slot.value === v.timeSlot)?.label,
    'Untergrund: ' + siteConfig.surfaces.find(surface => surface.value === v.surface)?.label,
    ...(required(order)?['Hartfläche ohne Safety-Set 2 · Wir müssen Ihre eigene Absicherung vor der Freigabe prüfen.']:[]),
    ...price.lines.map(line => line.label + ': ' + money(line.cents)),
    'Gesamtpreis: ' + money(price.totalCents), 'Kaution bei Übergabe: ' + money(price.depositCents),
  ].join('\n')
  const customerText = [
    'Guten Tag ' + v.firstName + ' ' + v.lastName + ',',
    'Ihre Reservierung ist bei uns eingegangen. Wir prüfen Ihre Angaben und melden uns mit unserer Entscheidung. Dies ist noch keine Buchungsbestätigung.',
    s.fulfilment === 'delivery'
      ? 'Die Zeitfenster für Lieferung und Abholung stimmen wir noch mit Ihnen ab.'
      : 'Die Uhrzeiten für Abholung und Rückgabe stimmen wir noch mit Ihnen ab.',
    summary, 'Freundliche Grüße aus Haimhausen', siteConfig.name,
  ].join('\n\n')
  const operatorText = [
    'Neue Reservierung zur Prüfung',
    order.review && 'Prüffrist (Berlin): '+new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'}).format(order.review.clock.dueAt),
    order.review && env.PUBLIC_ORIGIN+'/api/pruefen', summary, v.business ? v.company : '',
    v.firstName + ' ' + v.lastName, address, v.email, v.phone,
    (v.otherRecipient || v.separateBilling) ? 'Rechnung an: ' + v.recipient : '',
    v.separateBilling ? [v.street, v.postalCode, v.city, v.billingEmail, v.billingPhone].filter(Boolean).join(', ') : '',
    v.notes ? 'Hinweise: ' + v.notes : '',
  ].filter(Boolean).join('\n')
  const [customerMail,operatorMail] = await Promise.all([
    sendNotice(env, order, 'eingang', v.email.trim(), 'Ihre Reservierung ist eingegangen', customerText),
    sendNotice(env, order, 'vermieter', env.ORDER_RECIPIENT, 'Neue Reservierung zur Prüfung', operatorText),
  ])
  return {customerMail,operatorMail}
}
async function reservationReceipt(env,order) {
  const {customerMail}=await receipt(env,order)
  return json({reference:order.reference,mail:customerMail,test:order.test})
}
// Serialize only the same submission, through checkout creation or receipt.
// Different references compete on the durable per-castle inventory record.
async function withSubmissionLease(store, orderKey, run) {
  const key = 'submission-lock/' + orderKey
  const {value, etag} = await read(store, key)
  const busy = () => json({code:'availability',message:'Diese Reservierung wird gerade geprüft. Bitte versuchen Sie es gleich erneut.'},503)
  if (value?.until > Date.now()) return busy()
  const condition = new Headers(etag ? {'If-Match': '"' + etag + '"'} : {'If-None-Match':'*'})
  const signal = AbortSignal.timeout(60000)
  const lock = await store.put(key, JSON.stringify({until: Date.now() + 180000}), {onlyIf:condition})
  if (!lock) return busy()
  try {
    return await run(await read(store,orderKey), signal)
  } finally {
    await store.put(key, '{}', {onlyIf:new Headers({'If-Match':'"' + lock.etag + '"'})})
  }
}

async function api(request, env, termsText) {
  const url=new URL(request.url),path=url.pathname
  if(!env.BUCKET) return fail('Der Buchungsspeicher ist nicht verbunden.',503)
  const test=mode(env)==='test', prefix=test?'test/':'live/'
  if(env.BUCKET.inventory) {
    const {beforeReservation,releaseReservation}=env.BUCKET.inventory
    if(!test || typeof beforeReservation!=='function' || typeof releaseReservation!=='function')
      return fail('Bestandsprüfung nicht verfügbar.',503)
    env={...env,beforeReservation,releaseReservation}
  }
  const bookingCalendarId = resolveCalendarId(env,test)
  if (!bookingCalendarId) return fail('Kalenderkonfiguration prüfen.',503)
  env = {...env,bookingCalendarId}
  if(path==='/api/review-tick' && request.method==='POST' && env.reviewTick===true && env.BUCKET.inventory) {
    let pending=false
    for(const {owner,order} of await env.BUCKET.testOrders()) {
      if(!order.test || !order.dispatchEffects?.length) continue
      try { if(!await deliverDispatch(env,owner)) pending=true }
      catch { pending=true }
    }
    const result=await review.handle(request,env,{lease:withSubmissionLease,receipt,sendNotice,hash})
    return pending ? fail('Kalender oder Versand ausstehend.',503) : result
  }
  if(['/api/pruefen','/api/einladung','/api/review','/api/invite','/api/review-tick'].includes(path))
    return review.handle(request,env,{lease:withSubmissionLease,receipt,sendNotice,hash})
  const directAvailable = test && /^test_[A-Za-z0-9]+$/.test(env.MOLLIE_TEST_KEY || '')
  if (path === '/api/mollie/webhook' && request.method === 'POST' && directAvailable) {
    const id = new URLSearchParams(await request.text()).get('id') || ''
    await reconcile(env,id,updatePaidCalendar,sendNotice)
    return new Response(null,{status:200})
  }
  if (path === '/api/mollie/status' && request.method === 'GET' && directAvailable) {
    const token = url.searchParams.get('vorgang')
    if (!keyPattern.test(token)) return fail('Unbekannter Vorgang.',404)
    const owner = await hash(token)
    const stored = (await read(env.BUCKET,'test/orders/' + owner)).value
    if (stored?.paymentMethod !== 'direct') return fail('Unbekannter Vorgang.',404)
    const unclear = () => json({reference:stored.reference,status:stored.status,payment:'unknown'})
    try {
      const checkout = (await read(env.BUCKET,'test/checkout/' + owner)).value
      if (!checkout) return unclear()
      if (!stored.paymentDone) await linkCheckout(env.BUCKET,owner,checkout)
      const order = await reconcile(env,checkout.id,updatePaidCalendar,sendNotice,owner)
      if (!order) return unclear()
      const payment = order.paymentIssue ? 'unknown' : order.payment?.status || 'unknown'
      return json({reference:order.reference,status:order.status,payment,
        ...(payment === 'open' && !requiresInquiry(order.v,order.s.extras) ? {checkout:checkout.url} : {})})
    } catch {
      // A failed lookup is not evidence that the payment failed.
      return unclear()
    }
  }
  const slug=url.searchParams.get('burg')
  if(path==='/api/termine' && request.method==='GET' && getCastle(slug)){
    const today=todayISO(), winter=new Set()
    try {
      const days=await googleDays(env,slug,today,latestBookableDate(today),winter)
      return json({days:[...days].sort(),winter:[...winter].sort(),directAvailable,mode:test?'test':'live'})
    } catch (error) {
      console.error('Kalender lesen:', error.message)
      return fail('Der Buchungskalender steht derzeit nicht zur Verfügung.',503)
    }
  }
  if(path!=='/api/bestellen'||request.method!=='POST') return fail('Unbekannter Aufruf.',404)
  if(request.headers.get('Origin')!==url.origin) return fail('Ungültiger Ursprung.',403)
  const raw=await request.text()
  if(raw.length>16000) return fail('Eingaben zu lang.',413)
  let data
  try {data=JSON.parse(raw)}catch{return fail('Ungültige Eingaben.')}
  const {key,selection:s,values:v}=data||{}
  if(typeof key!=='string'||!keyPattern.test(key)||!s||!v||typeof v!=='object'||Array.isArray(v)||!getCastle(s.slug)||!['pickup','delivery'].includes(s.fulfilment)||!isValidISODate(s.date)||!isValidISODate(s.endDate)) return fail('Ungültige Buchungsdaten.')
  if(Object.keys(data).some(k=>!['key','selection','values','paymentMethod','totalCents','wish'].includes(k)) ||
      Object.keys(s).some(k=>!['slug','date','endDate','fulfilment','postalCode','extras'].includes(k)) ||
      ![undefined,'request','reserve','direct','inquiry'].includes(data.paymentMethod) ||
      (v.anchoringUnclear!==undefined && typeof v.anchoringUnclear!=='boolean'))
    return fail('Bitte die Auswahl einer einzelnen Burg und den Buchungsweg prüfen.')
  const {wish={}}=data
  try {
    requested({date:s.date,endDate:s.endDate,delivery:s.fulfilment==='delivery',timeSlot:v.timeSlot},wish)
  } catch {
    return fail('Bitte die gewünschten Uhrzeiten prüfen.')
  }
  for(const [field,initial] of Object.entries(emptyBookingForm)){
    if(field==='anchoringUnclear' && !(field in v)) continue
    if (!(field in v) && ['otherDelivery','venueStreet','venueCity','venuePostal','billingEmail','billingPhone'].includes(field)) continue
    if(typeof v[field]!==typeof initial || (typeof initial==='string' && v[field].length>1000)) return fail('Ungültige Formulardaten.')
  }
  if(Object.keys(validateBookingForm(v,s.fulfilment)).length||!Array.isArray(s.extras)||s.fulfilment==='delivery' && (v.otherDelivery?v.venuePostal:v.addressPostal)!==s.postalCode) return fail('Bitte Angaben und Zubehör prüfen.')
  const special=requiresInquiry(v,s.extras)
  const requestedInquiry=data.paymentMethod==='inquiry'
  const reselect=()=>json({code:'RESELECT',message:'Bitte prüfen Sie Ihre Auswahl und wählen Sie den passenden Buchungsweg erneut.'},409)
  const owner=await hash(key),orderKey=prefix+'orders/'+owner
  let order=(await read(env.BUCKET,orderKey)).value
  const direct=data.paymentMethod==='direct'
  const identity=direct ? [s,v,data.totalCents,'direct'] : [s,v,data.totalCents]
  if(env.beforeReservation && Object.keys(wish).length) identity.push(Object.entries(wish).sort())
  const digest=await hash(JSON.stringify(identity))
  const changed=()=>json({code:'KEY',message:'Dieser Vorgang wurde bereits mit anderen Angaben begonnen.'},409)
  if(order && (requestedInquiry || order.digest!==digest)) return changed()
  // An old reservation may be inspected or reconciled. A replay never
  // creates an invitation, a new payment or a second reservation for it.
  if(special && order && order.status!=='ausstehend') {
    if(direct && order.paymentMethod==='direct') return json({checkout:url.origin+'/zahlung/?vorgang='+key})
    if(order.review) return reviewReceipt(order)
    if(order.status==='reserviert') return json({reference:order.reference,test:order.test})
    return fail('Vorgang bereits abgeschlossen.',409)
  }
  if(special!==requestedInquiry || (special && order)) return reselect()
  if(special && !test) return fail('Die unverbindliche Anfrage ist derzeit nicht verfügbar.',503)
  if(!special && !direct && test && env.reviewInvalid) return fail('Anfrageprüfung ist derzeit nicht verfügbar.',503)
  if(direct && !directAvailable) return fail('Sofortzahlung ist derzeit nicht verfügbar.',503)
  let inquiryDigest
  if(special) {
    inquiryDigest=await inquiry.digest(s,v,data.totalCents,wish)
    const previous=await inquiry.existing(env.BUCKET,owner)
    if(previous) {
      if(!await inquiry.matches(previous,inquiryDigest)) return changed()
      return json(await inquiry.receipt(env.BUCKET,previous))
    }
  }
  const castle=getCastle(s.slug)
  let price
  if(!order || order.status === 'ausstehend'){
    if(JSON.stringify(sanitizeExtras(s.extras,s.fulfilment))!==JSON.stringify(s.extras)) return fail('Bitte Zubehör erneut auswählen.')
    if(getRangeSelectability(s.date,s.endDate,new Set(),todayISO())!=='ok') return fail('Ungültiger Mietzeitraum.')
    price=calculatePrice({castle,business:v.business,date:s.date,endDate:s.endDate,fulfilment:s.fulfilment,extras:s.extras,postalCode:s.postalCode})
    if(price.status!=='ok'||price.totalCents===null||price.totalCents!==data.totalCents) return fail('Der Gesamtpreis steht noch nicht fest oder wurde geändert.')
    if (order && order.price.totalCents !== price.totalCents) return fail('Bitte Bestellung erneut prüfen.',409)
  }
  if(!order && test && !await inquiry.route(env.BUCKET,owner,special?'inquiry':'order')) return changed()
  if(special) {
    const receivedAt=Date.now()
    const result=await inquiry.receive(env.BUCKET,owner,{
      reference:'TEST-'+crypto.randomUUID().toUpperCase(),test:true,castle:castle.name,
      digest:inquiryDigest,s,v,price,wish,
      receivedAt,...require('review-clock').inquiryCall(s,v,wish,env.REVIEW?.clock,receivedAt),status:'open',version:1})
    return result ? json(result) : changed()
  }
  if (!order) {
    const termsHash=await hash(termsText)
    await env.BUCKET.put('terms/'+termsHash,termsText,{onlyIf:new Headers({'If-None-Match':'*'})})
    const reference=(test?'TEST-':'HB-')+crypto.randomUUID().toUpperCase()
    order={holdVersion:2,digest,reference,...(direct ? {paymentMethod:'direct'} : {}),status:'ausstehend',v,s,price,issued:todayISO(),castle:castle.name,termsHash,test,taxId:test?'':env.INVOICE_TAX_ID}
    if(!await env.BUCKET.put(orderKey,JSON.stringify(order),{onlyIf:new Headers({'If-None-Match':'*'})})){
      order=(await read(env.BUCKET,orderKey)).value
      if(order.digest!==digest) return changed()
    }
  }
  async function checkoutResponse(first) {
    const statusPage = url.origin + '/zahlung/?vorgang=' + key
    if (order.status === 'reserviert') {
      try {
        const checkout = await startCheckout(env,order,owner,key,url.origin)
        if (first && checkout) return json({checkout})
      } catch {
        // Keep the reservation. An interrupted POST may already have succeeded.
        console.error('Zahlungszuordnung ausstehend:', order.reference)
      }
    }
    return json({checkout:statusPage})
  }
  try {
    return await withSubmissionLease(env.BUCKET, orderKey, async (current, signal) => {
      order = current.value
      if (order.digest !== digest) return changed()
      if (direct && order.status !== 'ausstehend') return checkoutResponse(false)
      if (order.review) return reviewReceipt(order)
      if (!direct && order.status === 'reserviert') return reservationReceipt(env,order)
      if (order.status !== 'ausstehend') return fail('Vorgang bereits abgeschlossen.',409)
      if (!direct && test && env.REVIEW) {
        const config=env.beforeReservation?{...env.REVIEW,clock:{...env.REVIEW.clock,wishStart:wish.start}}:env.REVIEW
        review.initialize(order,{...env,REVIEW:config})
      }
      const result = await ensureReservationEvent(env, order, signal, wish)
      if (result === 'occupied') return json({code:'availability',message:'Die Burg ist in diesem Zeitraum bereits belegt.'},409)
      if (result === 'changed') return fail('Diese Reservierung wurde im Kalender geändert oder aufgehoben. Bitte prüfen Sie den aktuellen Termin.',409)
      signal.throwIfAborted()
      order.status = 'reserviert'
      if (direct) {
        order.checkoutStartedAt = Date.now()
        order.checkoutOrigin = url.origin
      }
      const saved = await env.BUCKET.put(orderKey, JSON.stringify(order),{onlyIf:new Headers({'If-Match':'"' + current.etag + '"'})})
      if (!saved) return fail('Bitte Vorgang erneut prüfen.',503)
      if (order.review) {
        let etag=saved.etag
        const save=async()=>{
          signal.throwIfAborted()
          const next=await env.BUCKET.put(orderKey,JSON.stringify(order),{onlyIf:new Headers({'If-Match':'"'+etag+'"'})})
          if(!next) throw Error('Überholter Prüfstand')
          etag=next.etag
        }
        await review.flush({order,env,signal,save,receipt,sendNotice})
        return reviewReceipt(order)
      }
      return direct ? checkoutResponse(true) : reservationReceipt(env,order)
    })
  } catch (error) {
    console.error('Kalenderreservierung:', error.message)
    return fail('Der Kalender konnte Ihre Reservierung nicht bestätigen. Bitte versuchen Sie es mit denselben Angaben erneut.',503)
  }
}
// Run outside the inventory transaction. A lost response is recoverable via
// the same command key or the existing review timer, including direct orders.
async function dispatch(env,command,run) {
  const store=env.BUCKET
  if(command.preview || !store?.inventory || !command.ref) return run()
  const row=(await store.testOrders()).find(({order})=>order.test && order.reference===command.ref)
  if(!row) return run()
  const bookingCalendarId=resolveCalendarId(env,true)
  if(!bookingCalendarId) throw Error('Kalenderkonfiguration prüfen.')
  env={...env,bookingCalendarId}
  const {order,owner}=row
  const current=!order.disposition || order.disposition.version===command.version
  if(current && await require('google-calendar').reviewConflict(env,order,AbortSignal.timeout(15000),command.action))
    return {ok:false,code:'CONFLICT'}
  if(command.action==='move' && current && command.slot) {
    if(!Number.isSafeInteger(command.slot.party) || !Number.isSafeInteger(command.slot.end))
      return {ok:false,code:'INVALID'}
    const day=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin'}).format(ms)
    const start=day(command.slot.party),end=day(command.slot.end)
    if(Date.parse(end)-Date.parse(start)!==Date.parse(order.s.endDate)-Date.parse(order.s.date))
      return {ok:false,code:'CONFLICT'}
    const id='ab'+order.reference.split('-').slice(1).join('').toLowerCase()
    const blocked=await googleDays(env,order.s.slug,start,end,null,AbortSignal.timeout(15000),{eventId:id})
    if(blocked.size) return {ok:false,code:'CONFLICT'}
  }
  const result=await run()
  if(!result.ok || result.order?.source!=='online') return result
  try {
    if(await deliverDispatch(env,owner)) return result
  } catch { /* The mutation already committed. Keep its original receipt. */ }
  return {...result,deliveryPending:true}
}

async function deliverDispatch(env,owner) {
  const store=env.BUCKET,key='test/orders/'+owner
  const completed=await withSubmissionLease(store,key,async ({value:order,etag},signal)=>{
    if(!order?.test) throw Error('Zuordnung prüfen.')
    async function save(){
      const saved=await store.put(key,JSON.stringify(order),{onlyIf:new Headers({'If-Match':'"'+etag+'"'})})
      if(!saved) throw Error('Stand geändert.')
      etag=saved.etag
    }
    const deferred=new Set()
    for(const effect of order.dispatchEffects||[]) {
      const {action,version,date,endDate}=effect
      if(!effect.calendar) {
        signal.throwIfAborted()
        await updatePaidCalendar(env,order,action!=='cancel',effect)
        effect.calendar=true
        await save()
      }
      const title={confirm:'Ihre Buchungsbestätigung',move:'Umbuchung bestätigt',cancel:'Stornierung bestätigt'}[action]
      const text=[order.reference,order.castle,date+' bis '+endDate,
        action==='cancel'?'Die Buchung wurde storniert. Offene Beträge werden gesondert geklärt.':
        action==='move'?'Der bisherige Termin am '+effect.from.date+' wurde ersetzt.':'Ihre Hüpfburg ist verbindlich gebucht.'].join('\n')
      for(const [role,to] of [['customer',order.v.email.trim()],['operator',env.ORDER_RECIPIENT]]) {
        if(effect[role] || deferred.has(role)) continue
        signal.throwIfAborted()
        const subject=role==='operator' && action==='confirm'?'Verbindliche Buchung':title
        const kind='dispo-'+version+'-'+role
        if(await sendNotice(env,order,kind,to,subject,text)==='zum Versand angenommen') {
          effect[role]=true
          await save()
        } else {
          // A definite rejection can be retried. Keep subsequent mail in
          // sequence for this recipient only. A lost DATA reply is never retried.
          const marker=await store.get('smtp/'+order.reference+'-'+kind)
          if(!marker || await marker.json()==='Vor Übergabe abgewiesen') deferred.add(role)
        }
      }
    }
    if(!order.dispatchEffects) return true
    const pending=order.dispatchEffects.filter(e=>!e.customer || !e.operator)
    if(pending.length!==order.dispatchEffects.length) {
      order.dispatchEffects=pending
      await save()
    }
    return !order.dispatchEffects.length
  })
  return completed===true
}
module.exports={api,dispatch}
