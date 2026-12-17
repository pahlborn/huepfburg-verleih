// Inputs are Berlin wall times. Reject ambiguous and nonexistent local minutes.
const formatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})
export const local = ms => formatter.format(ms).replace(' ', 'T')
export function instant(text) {
  const utc = Date.parse(text + ':00Z')
  const candidates = [1, 2].map(hours => utc - hours * 3600000)
    .filter(ms => Number.isFinite(ms) && local(ms) === text)
  if (candidates.length !== 1) throw Error('Bitte eine eindeutige Berliner Ortszeit wählen.')
  return candidates[0]
}
export const midnight = date => instant(date + 'T00:00')

// Customer and operator use the same local-minute checks before any write.
function check(ok,message) {
  if(!ok) throw Object.assign(Error(message),{code:'INVALID'})
}

const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
export const requestedStart=wish=>wish.timeSlot==='vortag'?shift(wish.date,-1):wish.date

export function minutes(wish) {
  const values={}
  for(const [key,date] of [['start',requestedStart(wish)],['party',wish.date],['end',wish.endDate]]) {
    if(Object.hasOwn(wish,key)) values[key]=instant(date+'T'+wish[key])
  }
  return values
}

export function requested(selection,times={}) {
  check(times && typeof times==='object' && !Array.isArray(times) &&
    Object.entries(times).every(([k,v])=>['start','party','end'].includes(k) &&
      typeof v==='string' && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(v)),
    'Zeitwünsche als Berliner Uhrzeit HH:mm angeben.')
  const wish={...selection,...times}
  const {start,party,end}=minutes(wish)
  check((start===undefined || party===undefined || start<=party) &&
    (party===undefined || end===undefined || party<end) &&
    (start===undefined || end===undefined || start+(wish.delivery?7200000:1)<=end),
    'Reihenfolge der Zeitwünsche prüfen.')
  return wish
}
