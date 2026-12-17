// HB-DEV-020 · no material, clock or dispatch row exists before conversion.
// Use the caller's single transaction for the decision, hold and projections.
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {models} from './booking.mjs'
import {appointment,requested} from './plan.mjs'
import {requireThat as check,text} from './capacity.mjs'
import {catalog,pack} from '../lager/catalog.mjs'
import {currentBomVersion,withCurrentBom} from '../lager/current-bom.mjs'

const reasons=['site','equipment','availability','other']
const alternatives=['ground','fixed','other']

const contactFields=['firstName','lastName','email','phone','otherDelivery','venueStreet','venuePostal',
  'venueCity','deliveryStreet','addressPostal','deliveryCity','anchoringUnclear']

export function inquiryView(record,personal=true) {
  const {reference:ref,s,v,receivedAt,status,version,reason,reasonCode,alternative,
    site,orderRef,decidedAt,decidedBy}=record
  const model=models.get(s.slug)
  check(record.test===true && model && ['open','declined','converted'].includes(status),
    'Anfrage prüfen.','STORAGE')
  const wish=requested({date:s.date,endDate:s.endDate,delivery:s.fulfilment==='delivery',timeSlot:v.timeSlot},record.wish)
  const values=personal?Object.fromEntries(contactFields.filter(k=>Object.hasOwn(v,k)).map(k=>[k,v[k]])):{}
  return {ref,model,surface:v.surface,extras:s.extras,notes:personal?v.notes:'',wish,receivedAt,status,version,values,
    ...status!=='open' && {decidedAt,...personal && {reason,decidedBy}},
    ...status==='declined' && {reasonCode},
    ...status==='converted' && {alternative,orderRef,...personal && {site}}}
}

function counts(items) {
  const groups=new Map()
  for(const {model,surface,status,reasonCode=null,alternative=null} of items) {
    // Never use customer text, addresses or the operator's free-text reason.
    const group={model,surface,status,reasonCode,alternative}
    const key=JSON.stringify(group)
    if(!groups.has(key)) groups.set(key,{...group,count:0})
    groups.get(key).count++
  }
  return [...groups.values()]
}

function convert(dispatch,project,item,c,at) {
  const {ref,model,surface,extras,wish}=item
  check(c.verified===true && text(c.site) && alternatives.includes(c.alternative) && c.slot,
    'Bitte Standort, geprüfte Verankerung und Termin angeben.')
  check(!extras.includes('safety-set-2') || c.agreed===true,
    'Safety-Set 2 bleibt gesperrt. Bitte die Alternative mit Set 1 ohne Wassersäcke ausdrücklich abstimmen.','CONFLICT')
  check(extras.every(e=>['safety-set-1','safety-set-2','schallschutz'].includes(e)),
    'Zubehörzuordnung prüfen.','BOM')
  const slot=appointment(wish,c.slot,c.agreed)
  check(slot.start>=at,'Übergabe liegt bereits in der Vergangenheit.','CONFLICT')
  const mats=extras.includes('safety-set-1') || extras.includes('safety-set-2')
  const noise=extras.includes('schallschutz')
  const offers=[...mats?['S1']:[],...noise?['noise']:[]]
  const bill=pack(withCurrentBom(catalog),{model,version:currentBomVersion,offers,surface})
  const qty=bill.lines.find(l=>l.id==='mat')?.qty
  check(!bill.issues.length && (!mats || Number.isSafeInteger(qty) && qty>0),
    'Stückliste der vereinbarten Ausstattung prüfen.','BOM')

  // All fields controlling stock are derived from the stored selection. An
  // explicit plan creates a fresh review clock and never starts a payment.
  const order=dispatch.run({action:'reserve',ref:'INQ-'+ref,key:'conversion/'+randomUUID(),
    r02:true,source:'inquiry',inquiryRef:ref,model,slot,surface,wish,timeSlot:wish.timeSlot,
    kit:true,noise,...mats && {mats:qty},weekend:c.weekend,reason:c.reason,
    site:c.site,alternative:c.alternative,verified:true,agreed:c.agreed===true})
  project(order,'reserve')
  return order
}

export function inquiries(db,dispatch,project,c,rights,actor,at) {
  const {action,ref,key}=c
  check(db.isTransaction,'Transaktion fehlt.','STORAGE')
  check(rights.includes('read'),'Keine Berechtigung.','DENIED')
  const mutation=action==='declineInquiry' || action==='convertInquiry'
  check(mutation || action==='inquiry' || action==='inquiries','Aktion unbekannt.')
  if(mutation) {
    if(action==='convertInquiry') check(rights.includes('inspect'),'Prüfberechtigung erforderlich.','DENIED')
    check(rights.includes('plan'),'Keine Berechtigung.','DENIED')
    check(text(key),'Vorgangsschlüssel fehlt.')
    const past=db.prepare('SELECT * FROM dis_keys WHERE id=?').get(key)
    if(past) {
      check(past.actor===actor && isDeepStrictEqual(JSON.parse(past.request),c),
        'Schlüssel bereits mit anderen Angaben verwendet.','KEY')
      return JSON.parse(past.response)
    }
  }
  const rows=db.prepare("SELECT object_key,body,etag FROM booking_objects WHERE object_key LIKE 'test/inquiries/%' ORDER BY object_key").all()
    .map(row=>({...row,record:JSON.parse(row.body)}))
  if(action==='inquiries') {
    const list=rows.map(({record})=>inquiryView(record,rights.includes('plan'))).sort((a,b)=>b.receivedAt-a.receivedAt)
    return {inquiries:list,stats:counts(list)}
  }
  check(text(ref),'Anfragereferenz fehlt.')
  const row=rows.find(r=>r.record.reference===ref)
  check(row,'Anfrage nicht gefunden.','NOT_FOUND')
  const item=inquiryView(row.record,rights.includes('plan'))
  if(!mutation) return {inquiry:item}
  check(item.version===c.version,'Stand geändert. Bitte neu lesen.','VERSION')
  check(item.status==='open','Anfrage bereits bearbeitet.','CONFLICT')
  check(text(c.reason) && Number.isSafeInteger(at) && at>=item.receivedAt,
    'Bitte Begründung und Bearbeitungszeit prüfen.')
  const next={...row.record,version:item.version+1,reason:c.reason,decidedAt:at,decidedBy:actor}
  let order
  if(action==='declineInquiry') {
    check(reasons.includes(c.reasonCode),'Absagegrund auswählen.')
    Object.assign(next,{status:'declined',reasonCode:c.reasonCode})
  } else {
    order=convert(dispatch,project,item,c,at)
    Object.assign(next,{status:'converted',orderRef:order.ref,site:c.site,alternative:c.alternative})
  }
  const update=db.prepare('UPDATE booking_objects SET body=?, etag=? WHERE object_key=? AND etag=?')
    .run(JSON.stringify(next),randomUUID(),row.object_key,row.etag)
  check(update.changes===1,'Anfrage inzwischen geändert.','VERSION')
  const result={inquiry:inquiryView(next),...order && {order}}
  db.prepare('INSERT INTO dis_keys VALUES (?,?,?,?)').run(key,actor,JSON.stringify(c),JSON.stringify(result))
  return result
}
