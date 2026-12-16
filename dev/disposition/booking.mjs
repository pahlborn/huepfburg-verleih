// DEV only. Input is a server-side worker/service.js order and a separately
// planned pickup slot. Never pass customer data or unplanned times to dispatch.
import {catalog,pack} from '../lager/catalog.mjs'
import {withCurrentBom,currentBomVersion} from '../lager/current-bom.mjs'
import {day,requireThat as check} from './capacity.mjs'
import {validateSlot} from './time.mjs'

const models=new Map([['mini-zirkus','M'],['partyburg','P'],['clown-standard','C']])

export function pickupHold(dispatch,order,plan,{preview=false}={}) {
  const {reference,s}=order
  const model=models.get(s?.slug)
  check(order.test===true && order.status==='ausstehend' &&
    /^TEST-[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}$/.test(reference) &&
    model && s.fulfilment==='pickup' && Array.isArray(s.extras) &&
    s.extras.length===1 && s.extras[0]==='safety-set-1',
    'Nur offene DEV-Selbstabholungen mit Safety-Set 1 unterstützt.')
  const {pack:begin,start,party,end,ready,delivery,collection=false}=plan
  const slot={pack:begin,start,party,end,ready,delivery,collection}
  validateSlot(slot)
  check(!delivery && !collection && day(start)===s.date && day(end)===s.endDate,
    'Übergabezeiten passen nicht zur Buchung.')
  const bill=pack(withCurrentBom(catalog),{model,version:currentBomVersion,offers:['S1']})
  const mats=bill.lines.find(l=>l.id==='mat')?.qty
  check(!bill.issues.length && Number.isSafeInteger(mats) && mats>0,'Stückliste prüfen.')
  const command={action:'reserve',ref:reference,key:'online-hold/'+reference,
    model,slot,mats,kit:true,reason:'DEV · Onlineanfrage mit Safety-Set 1'}
  // A retry can return a historical receipt. Always read the current state.
  if(preview===true) return dispatch.preview(command)
  check(preview===false,'Vorschau prüfen.')
  dispatch.run(command)
  return dispatch.run({action:'read',ref:reference})
}
