// The request binds calendar days. An exact appointment only exists after planning.
import {instant,midnight} from '../lager/berlin.mjs'
import {day,overlap,requireThat as check} from './capacity.mjs'
import {validateSlot} from './time.mjs'

import {minutes,requestedStart} from '../../lib/booking-time.mjs'
export {requested} from '../../lib/booking-time.mjs'

const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
export function provisional(wish) {
  return {from:midnight(requestedStart(wish)),to:midnight(shift(wish.endDate,1))}
}

const windows=new Map([['vormittag',['08','12']],['mittag',['12','15']],['nachmittag',['15','18']]])
export function requestedWindow(wish) {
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
  // Windowed delivery stores the full inbound interval, unlike a legacy point slot.
  if(delivery&&plan.plan&&plan.backFrom===end-7200000)slot.backFrom=plan.backFrom
  if(party===null){
    check(!wish.party,'Vereinbarten Feierbeginn übernehmen.')
    slot.partyDate=wish.date
  }
  validateSlot(slot)
  check(delivery===wish.delivery && collection===delivery &&
    day(start)===requestedStart(wish) && (party===null || day(party)===wish.date) && day(end)===wish.endDate,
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
