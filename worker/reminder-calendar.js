const {accessToken,resolveCalendarId} = require('google-calendar')

// Only emit a point-in-time notice once a stage has become due. No future
// reminders on the occupancy calendar, no guests and no customer details.
async function remind(env, order, effect) {
  const {operatorCalendar, trustedCalendar} = env.REVIEW
  const target = effect.to === 'operator' ? operatorCalendar :
    effect.to === 'trusted' && effect.kind === 'preparation' ? trustedCalendar : null
  const calendars = [operatorCalendar,trustedCalendar,env.bookingCalendarId,resolveCalendarId({},false)]
  if (!effect.calendar || !target || !effect.id ||
      calendars.some(v=>typeof v!=='string' || !/^[^\s/@]+@[^\s/@]+$/.test(v)) ||
      new Set(calendars.map(id=>id.toLowerCase())).size!==calendars.length)
    throw Error('Getrennte Prüfungskalender erforderlich.')

  const payload = new TextEncoder().encode(JSON.stringify([order.reference,effect.id,target]))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',payload))
  const id = Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('')
  const event = {
    id, summary:effect.subject, description:effect.text,
    visibility:'private', transparency:'transparent',
    extendedProperties:{private:{reviewStage:id}},
    start:{dateTime:new Date(effect.at).toISOString()},
    end:{dateTime:new Date(effect.at+60000).toISOString()},
    reminders:{useDefault:false,overrides:[{method:'popup',minutes:0}]}
  }
  const signal = AbortSignal.timeout(15000)
  const token = await accessToken(JSON.parse(env.GOOGLE_CALENDAR_SERVICE_ACCOUNT),signal)
  const url = 'https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(target)+'/events'
  const headers = {Authorization:'Bearer '+token,'Content-Type':'application/json'}
  let response = await fetch(url,{headers,signal,redirect:'error',method:'POST',body:JSON.stringify(event)})
  if (response.status===409) {
    response = await fetch(url+'/'+id,{headers,signal,redirect:'error'})
  }
  if (!response.ok) throw Error('Kalenderhinweis ausstehend.')
  const actual = await response.json()
  if (actual.id!==id || actual.extendedProperties?.private?.reviewStage!==id ||
      actual.status==='cancelled' || actual.visibility!=='private' || actual.attendees?.length ||
      actual.transparency!=='transparent' || Date.parse(actual.start?.dateTime)!==effect.at)
    throw Error('Kalenderhinweis nicht bestätigt.')
  return true
}

module.exports = {remind}
