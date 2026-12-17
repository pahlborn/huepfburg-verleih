// The request binds calendar days. An exact appointment only exists after planning.
import {instant,midnight} from '../lager/berlin.mjs'
import {day,overlap,requireThat as check} from './capacity.mjs'
import {validateSlot} from './time.mjs'

const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const requestedStart=wish=>wish.timeSlot==='vortag'?shift(wish.date,-1):wish.date
export function provisional(wish) {
  return {from:midnight(requestedStart(wish)),to:midnight(shift(wish.endDate,1))}
}

function minutes(wish) {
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

const windows=new Map([['vormittag',['08','12']],['mittag',['12','15']],['nachmittag',['15','18']]])
function requestedWindow(wish) {
  return windows.get(wish.timeSlot)?.map(h=>instant(wish.date+'T'+h+':00'))
}

// Missing times still require a warning for possible handover conflicts.
// A through-rental can bridge a block on an intermediate calendar day.
export function handoverWarning(wish,blocks) {
  const {start,end}=minutes(wish)
  const duration=wish.delivery?7200000:1
  const wholeDay=date=>[midnight(date),midnight(shift(date,1))]
  const outbound=start===undefined?requestedWindow(wish)??wholeDay(requestedStart(wish)):[start,start+duration]
  const inbound=end===undefined?wholeDay(wish.endDate):[end,end+duration]
  return blocks.some(b=>b.type==='handover' &&
    (overlap(...outbound,b.from,b.to) || overlap(...inbound,b.from,b.to)))
}

export function appointment(wish,plan,agreed=false) {
  const {pack,start,party,end,ready,delivery,collection=false}=plan
  const slot={pack,start,party,end,ready,delivery,collection}
  validateSlot(slot)
  check(delivery===wish.delivery && collection===delivery &&
    day(start)===requestedStart(wish) && day(party)===wish.date && day(end)===wish.endDate,
    'Übergabezeiten passen nicht zur Buchung.')
  check(agreed===true || Object.entries(minutes(wish)).every(([k,v])=>slot[k]===v),
    'Abweichende Wunschzeit bitte ausdrücklich abstimmen.','CONFLICT')
  const window=requestedWindow(wish)
  if(window && agreed!==true) {
    const [from,to]=window
    check(start>=from && start+(delivery?7200000:1)<=to,
      'Übergabe liegt außerhalb der gewünschten Zeit. Bitte Termin abstimmen.','CONFLICT')
  }
  return slot
}
