// Only called for the worker's validated, server-side DEV order. No customer
// form fields except catalogue selectors cross into dispatch.
import {instant} from '../lager/berlin.mjs'
import {catalog,pack} from '../lager/catalog.mjs'
import {withCurrentBom,currentBomVersion} from '../lager/current-bom.mjs'
import {day,requireThat as check} from './capacity.mjs'
import {validateSlot} from './time.mjs'

const models=new Map([['mini-zirkus','M'],['partyburg','P'],['clown-standard','C']])
const known=new Map([['safety-set-1','S1'],['safety-set-2','S2'],['schallschutz','noise']])

export function onlineCommand(order,plan) {
  const {reference,s,v}=order
  const model=models.get(s?.slug)
  check(order.test===true && order.status==='ausstehend' &&
    /^TEST-[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}$/.test(reference) &&
    model && ['pickup','delivery'].includes(s.fulfilment),'Offene DEV-Buchung und Burg prüfen.')
  check(Array.isArray(s.extras) && s.extras.every(e=>known.has(e)) &&
    new Set(s.extras).size===s.extras.length,'Zubehörzuordnung fehlt oder ist doppelt.')
  const offers=s.extras.map(e=>known.get(e))
  check(!(offers.includes('S2') && offers.includes('S1')),'Nur ein Safety-Set auswählen.')
  const {surface,timeSlot}=v
  check(['rasen','hartflaeche','sonstiges'].includes(surface) &&
    ['vormittag','mittag','nachmittag','absprache','vortag'].includes(timeSlot),
    'Untergrund oder Wunschzeit ungeklärt.')
  const {pack:begin,start,party,end,ready,delivery,collection=false}=plan
  const slot={pack:begin,start,party,end,ready,delivery,collection}
  validateSlot(slot)
  const expected=timeSlot==='vortag'?new Date(Date.parse(s.date)-86400000).toISOString().slice(0,10):s.date
  check(delivery===(s.fulfilment==='delivery') && collection===delivery &&
    day(start)===expected && day(party)===s.date && day(end)===s.endDate,
    'Übergabezeiten passen nicht zur Buchung.')
  const window=new Map([['vormittag',['08','12']],['mittag',['12','15']],['nachmittag',['15','18']]]).get(timeSlot)
  if(window) {
    const [from,to]=window.map(h=>instant(s.date+'T'+h+':00'))
    check(start>=from && start+(delivery?7200000:1)<=to,
      'Übergabe liegt außerhalb der gewünschten Zeit. Bitte Termin abstimmen.','CONFLICT')
  }
  const bill=pack(withCurrentBom(catalog),{model,version:currentBomVersion,offers,surface})
  check(!bill.issues.length,bill.issues.join(' '),'BOM')
  const mats=bill.lines.find(l=>l.id==='mat')?.qty
  if (offers.includes('S1') || offers.includes('S2'))
    check(Number.isSafeInteger(mats) && mats>0,'Stückliste prüfen.','BOM')
  return {action:'reserve',ref:reference,key:'online-hold/'+reference,
    model,slot,...mats!==undefined && {mats},kit:true,surface,timeSlot,
    noise:offers.includes('noise'),reason:'DEV · Onlineanfrage'}
}

// #54 compatibility entry for pickup and Safety-Set 1 only.
export function pickupHold(dispatch,order,plan,{preview=false}={}) {
  const {s}=order
  check(s?.fulfilment==='pickup' && s.extras?.length===1 && s.extras[0]==='safety-set-1',
    'Nur DEV-Selbstabholungen mit Safety-Set 1 unterstützt.')
  const command=onlineCommand({...order,v:{surface:'rasen',timeSlot:'vormittag',...order.v}},plan)
  // A retry can return a historical receipt. Always read the current state.
  if(preview===true) return dispatch.preview(command)
  check(preview===false,'Vorschau prüfen.')
  dispatch.run(command)
  return dispatch.run({action:'read',ref:order.reference})
}
