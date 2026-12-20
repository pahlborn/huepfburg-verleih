// DEV only. The optional wall times are preserved separately from the outer
// bounds used to reserve stock. Missing buffer times cover the entire date.
import {instant,midnight,requestedStart} from '../../lib/booking-time.mjs'
import {requireThat as check} from './capacity.mjs'
import {appointment,requestedWindow} from './plan.mjs'

export function windowSlot(wish,p,windows,agreed){
  const fields=['packDate','readyDate','pickup','back','pack','start','party','end','ready']
  check(p&&fields.every(k=>typeof p[k]==='string')&&Object.keys(p).length===fields.length,'Zeitplan prüfen.')
  const at=(d,k)=>p[k]?instant(d+'T'+p[k]):null
  function range(key,d,k){
    check(windows[key].includes(p[key]),'Bitte ein aktuelles Zeitfenster auswählen.','CONFLICT')
    const [from,to]=p[key].split('-').map(t=>instant(d+'T'+t))
    const exact=at(d,k)
    check(exact===null||from<=exact&&exact<=to,'Uhrzeit liegt außerhalb des Zeitfensters.')
    return [from,to,exact]
  }
  const [start,pickupTo,pickupExact]=range('pickup',requestedStart(wish),'start')
  const [backFrom,end,backExact]=range('back',wish.endDate,'end')
  const preferred=requestedWindow(wish)
  check(agreed===true||!preferred||start>=preferred[0]&&pickupTo<=preferred[1],
    'Abweichendes Zeitfenster bitte ausdrücklich abstimmen.','CONFLICT')
  const party=at(wish.date,'party')
  check(pickupTo<=backFrom && (party===null||(pickupExact??start)<=party&&party<(backExact??end)),
    'Reihenfolge der Übergaben und Feier prüfen.')
  midnight(p.readyDate)
  const next=new Date(Date.parse(p.readyDate)+86400000).toISOString().slice(0,10)
  const pack=at(p.packDate,'pack')??midnight(p.packDate)
  const ready=at(p.readyDate,'ready')??midnight(next)
  check(p.packDate<=requestedStart(wish)&&p.readyDate>=wish.endDate,'Packdatum und Einsatzbereitschaft prüfen.')
  const delivery=wish.delivery
  const slot={pack,start,party,end,ready,delivery,collection:delivery}
  if(delivery){
    check(pickupTo-start===7200000&&end-backFrom===7200000,'Zweistündige Lieferfenster prüfen.')
    check(party===null||party<backFrom,'Feierbeginn vor der Rückholung eintragen.')
    appointment(wish,{...slot,end:backFrom},agreed)
    return {...slot,plan:p,pickupTo,backFrom}
  }
  // Check wishes against the selected times, never mistake a bound for an agreement.
  appointment(wish,{...slot,start:pickupExact??start,end:backExact??end},agreed)
  check(agreed===true||(!wish.start||wish.start===p.start)&&(!wish.end||wish.end===p.end),
    'Abweichende Wunschzeit bitte ausdrücklich abstimmen.','CONFLICT')
  return {...slot,plan:p,pickupTo,backFrom}
}
