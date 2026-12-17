// The request binds calendar days. An exact appointment only exists after planning.
import {instant,midnight} from '../lager/berlin.mjs'
import {day,requireThat as check} from './capacity.mjs'
import {validateSlot} from './time.mjs'

const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const requestedStart=wish=>wish.timeSlot==='vortag'?shift(wish.date,-1):wish.date
export function provisional(wish) {
  return {from:midnight(requestedStart(wish)),to:midnight(shift(wish.endDate,1))}
}

const windows=new Map([['vormittag',['08','12']],['mittag',['12','15']],['nachmittag',['15','18']]])
export function appointment(wish,plan,agreed=false) {
  const {pack,start,party,end,ready,delivery,collection=false}=plan
  const slot={pack,start,party,end,ready,delivery,collection}
  validateSlot(slot)
  check(delivery===wish.delivery && collection===delivery &&
    day(start)===requestedStart(wish) && day(party)===wish.date && day(end)===wish.endDate,
    'Übergabezeiten passen nicht zur Buchung.')
  const window=windows.get(wish.timeSlot)
  if(window && agreed!==true) {
    const [from,to]=window.map(h=>instant(wish.date+'T'+h+':00'))
    check(start>=from && start+(delivery?7200000:1)<=to,
      'Übergabe liegt außerhalb der gewünschten Zeit. Bitte Termin abstimmen.','CONFLICT')
  }
  return slot
}
