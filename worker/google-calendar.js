const { addDays, todayISO } = require('@/lib/dates')
const calendarId = '2e7f3fd892ff438b914f80de17ee9b34d6d0a270a09cba10f22352d6a35da8da@group.calendar.google.com'
function resolveCalendarId(env, test) {
  const id = env.GOOGLE_TEST_CALENDAR_ID
  if (!test) return id === undefined ? calendarId : null
  if (env.BOOKING_LIVE === 'yes' || typeof id !== 'string' ||
      !/^[a-z0-9_-]+@group[.]calendar[.]google[.]com$/i.test(id) ||
      id.toLowerCase() === calendarId.toLowerCase()) return null
  return id
}

const castleCodes = { 'mini-zirkus': 'MINI', partyburg: 'PARTY', 'clown-standard': 'CLOWN' }
const berlinDate = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'})

function blockedDays(events, slug, first, last) {
  const days = new Set()
  for (const event of events) {
    if (event.status === 'cancelled' || event.transparency === 'transparent') continue
    const title = (event.summary || '').trim()
    const match = /^\[(ALLE|MINI|PARTY|CLOWN)\]\s+(RESERVIERT|GEBUCHT|GESPERRT)\b/i.exec(title)
    if (title !== 'Hüpfburg-Winterferien' && !(match && ['ALLE',castleCodes[slug]].includes(match[1].toUpperCase()))) continue
    const from = event.start.date || berlinDate.format(new Date(event.start.dateTime))
    const until = event.end.date ? addDays(event.end.date,-1) : berlinDate.format(new Date(Date.parse(event.end.dateTime)-1))
    for (let day = from < first ? first : from; day <= until && day <= last; day = addDays(day,1)) days.add(day)
  }
  return days
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_')
}
const encode = value => base64url(new TextEncoder().encode(JSON.stringify(value)))
let cached
async function accessToken(credentials, signal) {
  const now = Math.floor(Date.now()/1000)
  if (cached && cached.until > now+60 && cached.email === credentials.client_email) return cached.token
  const endpoint = 'https://oauth2.googleapis.com/token'
  const claims = {iss:credentials.client_email,scope:'https://www.googleapis.com/auth/calendar.events',aud:endpoint,iat:now,exp:now+3600}
  const message = encode({alg:'RS256',typ:'JWT'})+'.'+encode(claims)
  const pem = credentials.private_key.replace(/-----[^-]+-----|\s/g,'')
  const key = await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),ch=>ch.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign'])
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(message))
  const response = await fetch(endpoint,{signal,method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:message+'.'+base64url(new Uint8Array(signature))})})
  if (response.status === 429 || response.status >= 500) throw Error('Google-Dienst vorübergehend nicht verfügbar')
  if (!response.ok) throw Error('Google-Anmeldung fehlgeschlagen')
  const data = await response.json().catch(() => null)
  if (typeof data?.access_token !== 'string' || !data.access_token) throw Error('Google-Tokenantwort ungültig')
  cached = {token:data.access_token,until:now+data.expires_in,email:credentials.client_email}
  return cached.token
}

// Keep a second record of test checkouts in the booking store. Calendar
// edits and uncertain DELETE responses must not silently release inventory.
async function holds(store, slug) {
  const key = 'test/holds/' + slug
  const record = await store.get(key)
  return {key, record, entries:record ? await record.json() : []}
}

async function changeHold(store, order, add) {
  const {slug, date, endDate} = order.s
  for (let attempt=0; attempt<8; attempt++) {
    const {key,record,entries} = await holds(store,slug)
    if (entries.some(h => h.reference === order.reference) === add) return
    const today = todayISO()
    const next = entries.filter(h => h.reference !== order.reference && h.endDate >= today)
    if (add) next.push({reference:order.reference,date,endDate})
    const onlyIf = new Headers(record ? {'If-Match':'"' + record.etag + '"'} : {'If-None-Match':'*'})
    if (await store.put(key,JSON.stringify(next),{onlyIf})) return
  }
  throw Error('Belegung konnte nicht gespeichert werden')
}

async function reserveWithHold(env, order, signal) {
  if (order.test) {
    const {entries} = await holds(env.BUCKET,order.s.slug)
    if (entries.some(h => h.reference !== order.reference &&
        h.date <= order.s.endDate && h.endDate >= order.s.date)) return 'occupied'
  }
  const result = await ensureReservationEvent(env,order,signal)
  if (!result && order.test && order.paymentMethod === 'direct') await changeHold(env.BUCKET,order,true)
  return result
}

async function googleDays(env, slug, first, last, winter, signal) {
  if (!env.GOOGLE_CALENDAR_SERVICE_ACCOUNT) throw Error('Kalenderzugang fehlt')
  let token
  try {
    token = await accessToken(JSON.parse(env.GOOGLE_CALENDAR_SERVICE_ACCOUNT), signal)
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw error
    if (error?.message === 'fetch failed') throw Error('Google-Netzwerkfehler')
    if (['Google-Anmeldung fehlgeschlagen','Google-Dienst vorübergehend nicht verfügbar','Google-Tokenantwort ungültig'].includes(error?.message)) throw error
    throw Error('Kalenderzugang ungültig')
  }
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(env.bookingCalendarId)+'/events')
  // Request a slightly wider UTC interval, then clip to Berlin calendar days.
  url.search = new URLSearchParams({timeMin:addDays(first,-1)+'T00:00:00Z',timeMax:addDays(last,2)+'T00:00:00Z',singleEvents:'true',maxResults:'2500',fields:'accessRole,nextPageToken,items(status,transparency,summary,start,end)'})
  const result = new Set()
  if (env.BOOKING_LIVE !== 'yes') {
    let entries
    try {
      entries = (await holds(env.BUCKET,slug)).entries
      if (!Array.isArray(entries)) throw Error('Ungültige Sperrliste')
    } catch (cause) {
      throw Error('Sperrliste nicht lesbar', {cause})
    }
    for (const h of entries) {
      for (let d=h.date < first ? first : h.date; d<=last && d<=h.endDate; d=addDays(d,1)) result.add(d)
    }
  }
  do {
    const response = await fetch(url,{signal,headers:{Authorization:'Bearer '+token}})
    if (response.status === 429 || response.status >= 500) throw Error('Google-Dienst vorübergehend nicht verfügbar')
    if (!response.ok) throw Error('Google-Kalender nicht erreichbar')
    const page = await response.json()
    if (!['writer','owner'].includes(page.accessRole)) throw Error('Kalenderfreigabe: ' + page.accessRole)
    if (winter) {
      const holidays = (page.items || []).filter(event => event.summary?.trim() === 'Hüpfburg-Winterferien')
      for (const day of blockedDays(holidays, slug, first, last)) winter.add(day)
    }
    for (const day of blockedDays(page.items || [],slug,first,last)) result.add(day)
    if (!page.nextPageToken) return result
    url.searchParams.set('pageToken',page.nextPageToken)
  } while (true)
}
const districts = {
  DAH: ['85778', '85241', '85244', '85221', '85757', '85229'],
  M: ['85716', '85764', '85748', '85737', '85609', '85551'],
  FS: ['85777', '85391', '85356', '85354'], ED: ['85445', '85452', '85435'],
  FFB: ['82140', '82110', '82256', '85591'], PAF: ['85276'],
}

async function ensureReservationEvent(env, order, signal) {
  const marker = 'google-events/' + order.reference
  const recorded = await env.BUCKET.head(marker)
  const {s, v, price} = order
  const delivery = s.fulfilment === 'delivery'
  const separate = delivery && v.otherDelivery
  const postal = separate ? v.venuePostal : v.addressPostal
  const city = separate ? v.venueCity : v.deliveryCity
  const street = separate ? v.venueStreet : v.deliveryStreet
  const district = Object.keys(districts).find(key => districts[key].includes(postal))
    || (/^münchen$/i.test(city.trim()) ? 'M' : city)
  const id = 'ab' + order.reference.split('-').slice(1).join('').toLowerCase()
  const date = {start: {date: s.date}, end: {date: addDays(s.endDate, 1)}}
  const event = {
    id, ...date, visibility: 'private', transparency: 'opaque',
    summary: '[' + castleCodes[s.slug] + '] RESERVIERT · ' + v.lastName + ' · ' + (delivery ? 'L' : 'A') + '->' + district + (order.test ? ' · TEST' : ''),
    description: [
      order.reference, order.castle, v.business ? v.company : '', v.firstName + ' ' + v.lastName,
      v.deliveryStreet + ', ' + v.addressPostal + ' ' + v.deliveryCity, v.email, v.phone,
      delivery ? 'Lieferung mit Auf- und Abbau: ' + street + ', ' + postal + ' ' + city : 'Selbstabholung',
      'Wunschzeit: ' + (require('@/lib/site-config').siteConfig.timeSlots.find(slot => slot.value === v.timeSlot)?.label || v.timeSlot),
      'Untergrund: ' + v.surface, ...price.lines.map(line => line.label + ': ' + (line.cents / 100).toLocaleString('de-DE') + ' €'), v.notes,
    ].filter(Boolean).join('\n'),
    extendedProperties: {private: {reservation: order.reference}},
  }
  const token = await accessToken(JSON.parse(env.GOOGLE_CALENDAR_SERVICE_ACCOUNT), signal)
  const url = 'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(env.bookingCalendarId) + '/events'
  const headers = {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'}
  // Recognise a matching reservation already entered by the operator.
  const lookup = new URL(url)
  lookup.search = new URLSearchParams({q:order.reference, fields:'items(id,description,summary,start,end,status)'})
  const existing = await fetch(lookup, {headers, signal})
  if (!existing.ok) throw Error('Google-Kalender: HTTP ' + existing.status)
  const match = (await existing.json()).items?.find(e => e.status !== 'cancelled'
    && e.start?.date === s.date && e.end?.date === date.end.date
    && e.description?.includes(order.reference) && e.summary?.startsWith('[' + castleCodes[s.slug] + ']'))
  if (match) { await env.BUCKET.put(marker, match.id); return }
  if (recorded || order.status === 'reserviert') return 'changed'
  if ((await googleDays(env,s.slug,s.date,s.endDate,null,signal)).size) return 'occupied'
  signal.throwIfAborted()
  let response = await fetch(url + '?sendUpdates=none', {method:'POST', headers, signal, body: JSON.stringify(event)})
  if (response.status === 409) response = await fetch(url + '/' + id, {headers, signal})
  if (!response.ok) throw Error('Google-Kalender: HTTP ' + response.status)
  const saved = await response.json()
  if (saved.status === 'cancelled' || saved.start?.date !== s.date || saved.end?.date !== date.end.date || saved.id !== id || saved.extendedProperties?.private?.reservation !== order.reference) throw Error('Kalendereintrag nicht bestätigt')
  await env.BUCKET.put(marker, id)
}
module.exports = {resolveCalendarId,googleDays,blockedDays,ensureReservationEvent:reserveWithHold,changeHold}

async function updatePaidCalendar(env, order, paid) {
  const marker = await env.BUCKET.head('google-events/' + order.reference)
  if (!marker) throw Error('Kalenderreservierung fehlt')
  const id = 'ab' + order.reference.split('-').slice(1).join('').toLowerCase()
  const url = 'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(env.bookingCalendarId) + '/events/' + id
  const signal = AbortSignal.timeout(15000)
  const token = await accessToken(JSON.parse(env.GOOGLE_CALENDAR_SERVICE_ACCOUNT), signal)
  const headers = {Authorization:'Bearer ' + token,'Content-Type':'application/json'}
  const found = await fetch(url,{headers,signal})
  if (!paid && [404,410].includes(found.status)) return
  if (!found.ok) throw Error('Kalendereintrag nicht lesbar')
  const event = await found.json()
  if (!paid && event.status === 'cancelled') return
  if (event.transparency === 'transparent' || !event.summary?.startsWith('[' + castleCodes[order.s.slug] + '] ')
    || event.extendedProperties?.private?.reservation !== order.reference || event.status === 'cancelled'
    || event.start?.date !== order.s.date || event.end?.date !== addDays(order.s.endDate,1)) throw Error('Geänderte Kalenderreservierung')
  const summary = event.summary.replace('] RESERVIERT ·', '] GEBUCHT ·')
  if (paid && summary === event.summary && summary.includes('] GEBUCHT ·')) return
  if (!event.summary.includes('] RESERVIERT ·')) throw Error('Unbekannter Kalenderstatus')
  const result = await fetch(url + '?sendUpdates=none', {method:paid?'PATCH':'DELETE',
    headers:{...headers,'If-Match':event.etag},signal,body:paid?JSON.stringify({summary}):undefined})
  if (!result.ok) throw Error('Kalenderänderung fehlgeschlagen: ' + result.status)
}
module.exports.updatePaidCalendar = updatePaidCalendar
