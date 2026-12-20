import {instant, local} from '../lager/berlin.mjs'
import clockService from '../../worker/review-clock.js'

const hour=3600000
const day=t=>local(t).slice(0,10)
const time=t=>local(t).slice(11)
function shift(date,days) {
  const d=new Date(date+'T00:00Z')
  d.setUTCDate(d.getUTCDate()+days)
  return d.toISOString().slice(0,10)
}
function timestamp(t) {
  if (!Number.isSafeInteger(t) || !Number.isFinite(new Date(t).valueOf()))
    throw Error('Zeitpunkt in Millisekunden erforderlich.')
}

export function validateSlot({pack,start,party,partyDate,end,ready,delivery,collection=false,backFrom}) {
  for (const t of [pack,start,end,ready]) timestamp(t)
  if(party===null) {
    if(typeof partyDate!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(partyDate) ||
      day(instant(partyDate+'T00:00'))!==partyDate || day(start)>partyDate || day(end)<partyDate ||
      end<=instant(partyDate+'T00:00')) throw Error('Miettag prüfen.')
  } else timestamp(party)
  if(collection&&backFrom!==undefined){
    if(backFrom!==end-2*hour||ready<end)throw Error('Rückholfenster prüfen.')
    end=backFrom
  }
  if (typeof delivery!=='boolean' || typeof collection!=='boolean' ||
      (delivery && start+2*hour>end) || (collection && end+2*hour>ready) || !(pack<=start && start<end && (party===null || start<=party && party<end) && end<=ready))
    throw Error('Packbeginn, Übergabe, Feier, Rückgabe und Wiederverwendbarkeit prüfen.')
}

export function newClock(slot,now) {
  validateSlot(slot)
  timestamp(now)
  // Reuse the booking clock's initial Berlin calendar deadline. The actual
  // preparation boundary is known precisely here, including partial hours.
  const clock=clockService.createClock({s:{date:day(slot.start)},v:{}},
    {handoverHour:Number(time(slot.start).slice(0,2)),preparationHours:0},now)
  clock.prepareAt=slot.pack
  return clock
}

export function tick(clock,now) {
  timestamp(now)
  if (now<clock.receivedAt) throw Error('Prüfzeitpunkt vor dem Eingang.')
  return clockService.tickClock(clock,now)
}

export function checkMove(original,next,now) {
  validateSlot(original)
  validateSlot(next)
  timestamp(now)
  // PK-18: the delivery offset affects only the seven-day cut-off.
  const reference=original.start-(original.delivery?hour:0)
  const deadline=instant(shift(day(reference),-7)+'T'+time(reference)) + reference%60000
  if (now>deadline) throw Error('Die reguläre Umbuchungsfrist ist abgelaufen.')
  if (day(next.start)<day(original.start) || day(next.start)>shift(day(original.start),90))
    throw Error('Ersatztermin außerhalb der 90 Tage ab dem ursprünglichen Miettermin.')
  if (next.pack<now) throw Error('Die Vorbereitung des Ersatztermins müsste bereits laufen.')
}

export function checkWeekend(a,b,proof) {
  validateSlot(a)
  validateSlot(b)
  const [first,second]=a.start<b.start?[a,b]:[b,a]
  const saturday=day(first.end)
  if (new Date(saturday).getUTCDay()!==6 || shift(saturday,1)!==(second.party===null?second.partyDate:day(second.party))) return
  if ((first.backFrom??first.end)<instant(saturday+'T18:00') || first.end>instant(saturday+'T20:00') ||
      second.party===null || time(second.party)<'10:00' || day(second.start)!==day(second.party))
    throw Error('Anschluss nur bei Samstagsrückgabe von 18 bis 20 Uhr und Feier am Sonntag ab 10 Uhr ohne Vorabendabholung.')
  if (first.ready>second.pack)
    throw Error('Die Aufbereitung reicht in die nächste Vorbereitung hinein.')
  if (proof?.checked!==true || proof.personAvailable!==true ||
      typeof proof.by!=='string' || !proof.by.trim())
    throw Error('Für den Wochenendanschluss fehlen Einzelprüfung oder Personalbestätigung.')
}
