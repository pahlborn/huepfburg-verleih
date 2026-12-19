const { addDays, todayISO, isValidISODate } = require('@/lib/dates')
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
  if (!response.ok) throw Error('Google-Anmeldung fehlgeschlagen')
  const data = await response.json()
  cached = {token:data.access_token,until:now+data.expires_in,email:credentials.client_email}
  return cached.token
}

// One durable compare-and-swap domain per castle and environment. The
// order lease only serializes retries. Inventory never expires with a lease.
function checkRange(h) {
  if (!h.reference || !isValidISODate(h.date) || !isValidISODate(h.endDate) || h.date > h.endDate) {
    throw Error('Ungültige lokale Belegung')
  }
}

async function holds(store, slug, test) {
  const key = (test ? 'test/' : 'live/') + 'holds/' + slug
  const record = await store.get(key)
  const data = record ? await record.json() : []
  if (data.version === 2 && Array.isArray(data.entries)) {
    data.entries.forEach(checkRange)
    return {key, record, entries:data.entries, migrated:true}
  }
  if (!Array.isArray(data)) throw Error('Unbekannte Belegungsversion')
  // V1 only tracked direct checkouts. Include legacy enquiries and even
  // unresolved submissions (a calendar POST may have lost its response).
  // Do not run V1 writers in parallel with this upgrade.
  const legacy = new Map()
  function include(h) {
    checkRange(h)
    const previous = legacy.get(h.reference)
    if (previous && (previous.date !== h.date || previous.endDate !== h.endDate)) {
      throw Error('Widersprüchliche Altbelegung')
    }
    legacy.set(h.reference,h)
  }
  data.forEach(include)
  for (const old of await store.legacyOrders(test)) {
    if (old.s.slug !== slug || (old.holdVersion === 2 && old.status === 'ausstehend')) continue
    if (old.status === 'aufgehoben' && !old.releasePending) continue
    include({reference:old.reference,date:old.s.date,endDate:old.s.endDate})
  }
  return {key, record, entries:[...legacy.values()], migrated:false}
}

async function changeHold(store, order, add, signal) {
  const {slug, date, endDate} = order.s
  for (let attempt=0; attempt<12; attempt++) {
    const {key,record,entries,migrated} = await holds(store,slug,order.test)
    const own = entries.find(h => h.reference === order.reference)
    if (own && (own.date !== date || own.endDate !== endDate)) throw Error('Abweichende Belegung')
    if (add && entries.some(h => h.reference !== order.reference &&
        h.date <= endDate && h.endDate >= date)) return 'occupied'
    if (migrated && Boolean(own) === add) return
    const today = todayISO()
    const next = entries.filter(h => h.reference !== order.reference && h.endDate >= today)
    if (add) next.push({reference:order.reference,date,endDate})
    const onlyIf = new Headers(record ? {'If-Match':'"' + record.etag + '"'} : {'If-None-Match':'*'})
    signal?.throwIfAborted()
    if (await store.put(key,JSON.stringify({version:2,entries:next}),{onlyIf})) return
    // Another writer won. Re-read and repeat the overlap check on its state.
  }
  throw Error('Belegung konnte nicht gespeichert werden')
}

// A matching description is not proof of ownership. Store only the observed
// foreign ID and dates, never an order hold or a marker authorizing deletion.
// CAS protects independent observations and concurrent rechecks across processes.
async function calendarConflicts(env,slug,update) {
  const key=(env.BOOKING_LIVE==='yes'?'live/':'test/')+'calendar-conflicts/'+slug
  for(let n=0;n<12;n++) {
    const row=await env.BUCKET.get(key)
    const previous=row?await row.json():[]
    const next=await update(previous)
    if(next===previous) return previous
    const onlyIf=new Headers(row?{'If-Match':'"'+row.etag+'"'}:{'If-None-Match':'*'})
    if(await env.BUCKET.put(key,JSON.stringify(next),{onlyIf})) return next
  }
  throw Error('Kalenderkonflikt nicht gesichert')
}

async function recheckConflicts(env,slug,first,last,result,token,signal) {
  const rows=await calendarConflicts(env,slug,async previous=>{
    const keep=[]
    for(const entry of previous) {
      if(entry.endDate<todayISO()) continue
      if(entry.date<=last && entry.endDate>=first) {
        const url='https://www.googleapis.com/calendar/v3/calendars/'+
          encodeURIComponent(env.bookingCalendarId)+'/events/'+encodeURIComponent(entry.id)
        const found=await fetch(url,{headers:{Authorization:'Bearer '+token},signal})
        // A missing list entry or a 404 can also mean lost visibility.
        if(found.status===410) continue
        if(found.ok) {
          const event=await found.json()
          if(event.id!==entry.id) throw Error('Abweichender Kalendereintrag')
          if(event.status==='cancelled' || event.transparency==='transparent') continue
          if(event.start?.date && event.end?.date && isValidISODate(event.start.date) &&
              isValidISODate(event.end.date) && event.start.date<event.end.date &&
              (event.end.date<=entry.date || event.start.date>entry.endDate)) continue
        }
      }
      keep.push(entry)
    }
    return keep.length===previous.length?previous:keep
  })
  for(const entry of rows) {
    for(let d=entry.date<first?first:entry.date;d<=last && d<=entry.endDate;d=addDays(d,1)) result.add(d)
  }
}

async function googleDays(env, slug, first, last, winter, signal, submission) {
  if (!env.GOOGLE_CALENDAR_SERVICE_ACCOUNT) throw Error('Kalenderzugang fehlt')
  const token = await accessToken(JSON.parse(env.GOOGLE_CALENDAR_SERVICE_ACCOUNT), signal)
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(env.bookingCalendarId)+'/events')
  // Request a slightly wider UTC interval, then clip to Berlin calendar days.
  url.search = new URLSearchParams({timeMin:addDays(first,-1)+'T00:00:00Z',timeMax:addDays(last,2)+'T00:00:00Z',singleEvents:'true',maxResults:'2500',fields:'accessRole,nextPageToken,items(id,status,transparency,summary,start,end)'})
  const result = new Set()
  if (!submission) {
    for (const h of (await holds(env.BUCKET,slug,env.BOOKING_LIVE !== 'yes')).entries) {
      for (let d=h.date < first ? first : h.date; d<=last && d<=h.endDate; d=addDays(d,1)) result.add(d)
    }
  }
  do {
    const response = await fetch(url,{signal,headers:{Authorization:'Bearer '+token}})
    if (!response.ok) throw Error('Google-Kalender nicht erreichbar')
    const page = await response.json()
    if (!['writer','owner'].includes(page.accessRole)) throw Error('Kalenderfreigabe: ' + page.accessRole)
    if (winter) {
      const holidays = (page.items || []).filter(event => event.summary?.trim() === 'Hüpfburg-Winterferien')
      for (const day of blockedDays(holidays, slug, first, last)) winter.add(day)
    }
    const events = page.items || []
    const relevant = submission?.eventId ? events.filter(e => e.id !== submission.eventId) : events
    for (const day of blockedDays(relevant,slug,first,last)) result.add(day)
    if (!page.nextPageToken) {
      await recheckConflicts(env,slug,first,last,result,token,signal)
      return result
    }
    url.searchParams.set('pageToken',page.nextPageToken)
  } while (true)
}
const districts = {
  DAH: ['85778', '85241', '85244', '85221', '85757', '85229'],
  M: ['85716', '85764', '85748', '85737', '85609', '85551'],
  FS: ['85777', '85391', '85356', '85354'], ED: ['85445', '85452', '85435'],
  FFB: ['82140', '82110', '82256', '85591'], PAF: ['85276'],
}

async function ensureReservationEvent(env, order, signal, wish) {
  const marker = 'google-events/' + order.reference
  const recorded = await env.BUCKET.get(marker)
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
  // Look up an interrupted write and distinguish unrelated manual entries.
  const lookup = new URL(url)
  lookup.search = new URLSearchParams({q:order.reference, fields:'items(id,description,summary,start,end,status,transparency,extendedProperties)'})
  const existing = await fetch(lookup, {headers, signal})
  if (!existing.ok) throw Error('Google-Kalender: HTTP ' + existing.status)
  const matches = e => e.id && e.status !== 'cancelled' && e.transparency !== 'transparent'
    && e.start?.date === s.date && e.end?.date === date.end.date
    && e.description?.includes(order.reference) && e.summary?.startsWith('[' + castleCodes[s.slug] + '] RESERVIERT ·')
  const candidates=((await existing.json()).items||[]).filter(matches)
  const foreign=candidates.filter(e=>e.id!==id)
  if(foreign.length) {
    await calendarConflicts(env,s.slug,previous=>{
      const next=[...previous]
      for(const e of foreign) {
        if(!next.some(h=>h.id===e.id && h.date===s.date && h.endDate===s.endDate))
          next.push({id:e.id,date:s.date,endDate:s.endDate})
      }
      return next
    })
    return 'changed'
  }
  let match=candidates[0]
  if (recorded) {
    // The marker can outlive a failed order write. A lagging list is not
    // proof that the event was removed. Verify the stored ID directly.
    const recordedId = await recorded.text()
    const found = await fetch(url + '/' + encodeURIComponent(recordedId), {headers, signal})
    if (!found.ok) throw Error('Kalenderreservierung nicht überprüfbar')
    const event = await found.json()
    if (event.id !== recordedId || !matches(event)) return 'changed'
    match = event
  }
  // Recheck other calendar blocks even after an interrupted POST. The
  // local inventory check below excludes only this submission's own hold.
  const days = await googleDays(env,s.slug,s.date,s.endDate,null,signal,{eventId:match?.id})
  if (days.size) return 'occupied'
  if (match) {
    // Never start a checkout against a manually matched or replaced event
    // that automatic settlement cannot subsequently verify and release.
    const owner = match.extendedProperties?.private?.reservation
    if (match.id!==id || owner!==order.reference) return 'changed'
  }
  signal.throwIfAborted()
  if (env.beforeReservation) {
    const result = await env.beforeReservation(order,wish,env.REVIEW?.clock)
    if (!result?.ok) {
      if (result?.code==='CONFLICT') return 'occupied'
      throw Error('Bestand nicht bestätigt')
    }
  } else if (await changeHold(env.BUCKET,order,true,signal) === 'occupied') return 'occupied'
  if (match) {
    await env.BUCKET.put(marker, match.id)
    return
  }
  // From here on even a timeout can mean the write succeeded. Retain the
  // hold and retry only with this order's deterministic event ID.
  signal.throwIfAborted()
  let response = await fetch(url + '?sendUpdates=none', {method:'POST', headers, signal, body: JSON.stringify(event)})
  if (response.status === 409) response = await fetch(url + '/' + id, {headers, signal})
  if (!response.ok) throw Error('Google-Kalender: HTTP ' + response.status)
  const saved = await response.json()
  if (!matches(saved) || saved.id !== id || saved.extendedProperties?.private?.reservation !== order.reference) throw Error('Kalendereintrag nicht bestätigt')
  await env.BUCKET.put(marker, id)
}
module.exports = {resolveCalendarId,googleDays,blockedDays,ensureReservationEvent,changeHold}

async function updatePaidCalendar(env, order, paid, effect) {
  const marker = await env.BUCKET.get('google-events/' + order.reference)
  if (!marker) throw Error('Kalenderreservierung fehlt')
  const id = 'ab' + order.reference.split('-').slice(1).join('').toLowerCase()
  if (await marker.text() !== id) throw Error('Abweichender Kalendereintrag')
  const url = 'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(env.bookingCalendarId) + '/events/' + id
  const signal = AbortSignal.timeout(15000)
  const token = await accessToken(JSON.parse(env.GOOGLE_CALENDAR_SERVICE_ACCOUNT), signal)
  const headers = {Authorization:'Bearer ' + token,'Content-Type':'application/json'}
  const found = await fetch(url,{headers,signal})
  // A 404 can also mean lost access. Require positive deletion evidence.
  if (!paid && found.status === 410) return
  if (!found.ok) throw Error('Kalendereintrag nicht lesbar')
  const event = await found.json()
  if (!paid && event.status === 'cancelled') return
  if (event.id !== id || event.transparency === 'transparent' || !event.summary?.startsWith('[' + castleCodes[order.s.slug] + '] ')
    || event.extendedProperties?.private?.reservation !== order.reference || event.status === 'cancelled') throw Error('Geänderte Kalenderreservierung')
  const matches = range => event.start?.date === range.date && event.end?.date === addDays(range.endDate,1)
  const booked = event.summary.startsWith('[' + castleCodes[order.s.slug] + '] GEBUCHT ·')
  if (effect?.action === 'move' && matches(effect) && booked) return
  if (!matches(effect?.from || order.s) || !event.etag) throw Error('Geänderte Kalenderreservierung')
  const summary = event.summary.replace('] RESERVIERT ·', '] GEBUCHT ·')
  const patch = {summary}
  if (effect?.action === 'move') {
    if (!booked) throw Error('Buchung fehlt')
    // A different booking can arrive between commit and recovery.
    if ((await googleDays(env,order.s.slug,effect.date,effect.endDate,null,signal,{eventId:id})).size)
      throw Error('Ersatztermin belegt')
    patch.start = {date:effect.date}
    patch.end = {date:addDays(effect.endDate,1)}
  } else {
    if (paid && booked) return
    if (!(effect?.action === 'cancel' && booked) &&
        !event.summary.startsWith('[' + castleCodes[order.s.slug] + '] RESERVIERT ·')) throw Error('Unbekannter Kalenderstatus')
  }
  const result = await fetch(url + '?sendUpdates=none', {method:paid?'PATCH':'DELETE',
    headers:{...headers,'If-Match':event.etag},signal,body:paid?JSON.stringify(patch):undefined})
  if (!result.ok) throw Error('Kalenderänderung fehlgeschlagen: ' + result.status)
}
module.exports.updatePaidCalendar = updatePaidCalendar

// A review may verify the exact original V2 claim but never recreate it.
async function reviewConflict(env,order,signal,action) {
  const {slug,date,endDate}=order.s
  const {entries,migrated}=await holds(env.BUCKET,slug,true)
  const own=entries.find(h=>h.reference===order.reference)
  if(!migrated || !own || own.date!==date || own.endDate!==endDate ||
    entries.some(h=>h!==own && h.date<=endDate && h.endDate>=date)) return true
  const id='ab'+order.reference.slice(5).replaceAll('-','').toLowerCase()
  const marker=await env.BUCKET.get('google-events/'+order.reference)
  if(!marker || await marker.text()!==id) return true
  const token=await accessToken(JSON.parse(env.GOOGLE_CALENDAR_SERVICE_ACCOUNT),signal)
  const url='https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(env.bookingCalendarId)+'/events/'+id
  const result=await fetch(url,{headers:{Authorization:'Bearer '+token},signal})
  if(!result.ok) throw Error('Kalenderstatus unklar')
  const event=await result.json()
  if(event.id!==id || event.status==='cancelled' || event.transparency==='transparent' ||
    event.extendedProperties?.private?.reservation!==order.reference ||
    !event.etag) return true
  const matches=(range,status)=>event.summary?.startsWith('['+castleCodes[slug]+'] '+status+' ·') &&
    event.start?.date===range.date && event.end?.date===addDays(range.endDate,1)
  if(action==='move' || action==='cancel') {
    // An earlier write may have succeeded without a reply. Only accept
    // dates and states recorded by this order, never an unrelated event.
    const pending=order.dispatchEffects?.filter(e=>!e.calendar) || []
    return !matches(order.s,order.status==='gebucht'?'GEBUCHT':'RESERVIERT') &&
      !pending.some(e=>matches(e.from,e.action==='confirm'?'RESERVIERT':'GEBUCHT') || matches(e,'GEBUCHT'))
  }
  if(!matches(order.s,'RESERVIERT')) return true
  return (await googleDays(env,slug,date,endDate,null,signal,{eventId:id})).size>0
}
module.exports.reviewConflict=reviewConflict
module.exports.accessToken=accessToken
