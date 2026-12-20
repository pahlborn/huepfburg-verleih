// The booking Worker owns the order and its CAS token. Inventory never overwrites
// that token while the Worker is holding a submission or reconciliation lease.
import {randomUUID} from 'node:crypto'
import {onlineCommand} from './booking.mjs'
import {requireThat as check,day} from './capacity.mjs'
import clock from '../../worker/review-clock.js'

export function entryClock(order,at,config,wish) {
  return order.review?.clock??clock.createClock(order,{
    preparationHours:2,handoverHour:10,...config,wishStart:wish?.start},at)
}

function find(db,ref) {
  const rows=db.prepare("SELECT object_key,body FROM booking_objects WHERE object_key GLOB 'test/orders/*' AND json_extract(body,'$.reference')=? FOR UPDATE").all(ref)
  check(rows.length===1,'Buchung nicht eindeutig.','STORAGE')
  const order=JSON.parse(rows[0].body)
  check(order.test===true && order.reference===ref,'Buchung prüfen.','STORAGE')
  return {order,key:rows[0].object_key}
}
function save(db,key,value) {
  db.prepare('INSERT INTO booking_objects VALUES (?,?,?) ON CONFLICT(object_key) DO UPDATE SET body=excluded.body,etag=excluded.etag')
    .run(key,JSON.stringify(value),randomUUID())
}
function claim(db,order,projection) {
  const {reference,s}=order
  const key='test/holds/'+s.slug
  const row=db.prepare('SELECT body FROM booking_objects WHERE object_key=? FOR UPDATE').get(key)
  const data=row?JSON.parse(row.body):{version:2,entries:[]}
  check(data.version===2 && Array.isArray(data.entries),'Belegungen prüfen.','STORAGE')
  const entries=data.entries.filter(h=>h.reference!==reference)
  if(['held','booked'].includes(projection.status)) {
    const date=projection.slot?.party!=null?day(projection.slot.party):s.date
    const endDate=projection.slot?day(projection.slot.end):s.endDate
    check(!entries.some(h=>h.date<=endDate && h.endDate>=date),'Termin belegt.','CONFLICT')
    entries.push({reference,date,endDate})
  }
  save(db,key,{version:2,entries})
}

export function bindOrder(db,dispatch,project,{order,wish,config},at) {
  const ref=order.reference
  const stored=find(db,ref).order
  check(stored.digest===order.digest && stored.status==='ausstehend' &&
    !stored.s.extras.includes('safety-set-2'),'Buchungsweg prüfen.','CONFLICT')
  const prior=db.prepare('SELECT body FROM dis_orders WHERE ref=?').get(ref)
  if(prior) {
    const current=dispatch.run({action:'read',ref})
    check(current.source==='online' && current.status==='held' && !current.conflict,
      'Bestehende Bindung prüfen.','CONFLICT')
    return {ok:true,order:current}
  }
  const command=onlineCommand(stored,null,wish)
  const held=dispatch.run({...command,reason:'Onlinebuchung',r02:true,source:'online',
    workerClock:entryClock(order,at,config,wish)})
  check(!held.conflict,'Termin oder Bestand prüfen.','CONFLICT')
  project(held,'online')
  return {ok:true,order:held}
}

// Only the payment worker calls this under its reconciliation lease. Re-read
// the verified credit inside the same transaction as the inventory change.
export function confirmPaid(db,dispatch,project,{ref,id}) {
  const {order}=find(db,ref)
  check(order.paymentMethod==='direct' && order.payment?.status==='paid' &&
    order.payment.id===id && !order.paymentIssue && !order.releasePending &&
    ['reserviert','gebucht'].includes(order.status),'Zahlung prüfen.','CONFLICT')
  const current=dispatch.run({action:'read',ref})
  check(current.source==='online','Zuordnung prüfen.','CONFLICT')
  if(current.status==='booked') return {ok:true}
  const booked=dispatch.confirmPaid({action:'confirm',ref,version:current.version,key:'paid/'+ref})
  project(booked,'paid')
  return {ok:true}
}

export function releaseOrder(db,dispatch,project,{ref}) {
  const current=dispatch.run({action:'read',ref})
  check(current.source==='online','Zuordnung prüfen.','CONFLICT')
  if(current.status==='cancelled') return {ok:true}
  const order=dispatch.run({action:'cancel',ref,key:'online-release/'+ref,
    version:current.version,reason:'Bestätigte Freigabe der Onlinebuchung'})
  project(order,'online-release')
  return {ok:true}
}

export function syncOrder(db,ref,projection,action) {
  const {order,key}=find(db,ref)
  if(action==='paid') return // Worker retains the CAS token and the existing hold.
  if(action!=='online' && action!=='online-release') {
    const lease=db.prepare('SELECT body FROM booking_objects WHERE object_key=? FOR UPDATE').get('submission-lock/'+key)
    check(!lease || !(JSON.parse(lease.body).until>Date.now()),'Buchung wird bearbeitet.','BUSY')
    check(order.status!=='ausstehend' && !order.releasePending && !order.review?.release &&
      !order.paymentIssue && (!order.checkoutStartedAt || order.paymentDone===true) &&
      (order.paymentMethod!=='direct' || order.paymentDone===true),'Vorgang zuerst abgleichen.','CONFLICT')
    if(['pack','finishPack','issue'].includes(action))
      check(order.status==='gebucht' && !order.dispatchEffects?.length && !order.devInvitation,
        'Kalender und beide Bestätigungen zuerst abgleichen.','CONFLICT')
    const {slot,bom,status}=projection
    if(slot) check(slot.delivery===(order.s.fulfilment==='delivery') && !!slot.collection===slot.delivery &&
      Date.parse(day(slot.end))-Date.parse(slot.party===null?slot.partyDate:day(slot.party))===Date.parse(order.s.endDate)-Date.parse(order.s.date),
      'Leistungsänderung erfordert Preisprüfung.','CONFLICT')
    if(bom) check(bom.offers.includes('S1')===order.s.extras.includes('safety-set-1') &&
      bom.offers.includes('noise')===order.s.extras.includes('schallschutz'),'Zubehöränderung erfordert Preisprüfung.','CONFLICT')
    if(['confirm','move','cancel'].includes(action)) {
      const {date,endDate}=order.s
      if(action==='move') {
        order.submittedDates={date,endDate}
        order.s.date=day(slot.party)
        order.s.endDate=day(slot.end)
      }
      // Persist intent with the inventory change. Each revision owns its
      // original dates even if a later command arrives before recovery.
      order.dispatchEffects??=[]
      order.dispatchEffects.push({action,version:projection.version,from:{date,endDate},
        date:order.s.date,endDate:order.s.endDate})
    }
    order.disposition=projection
    const released=['cancelled','closed','rejected'].includes(status)
    if(order.review && status==='held') order.review.clock=projection.clock
    if(order.review && (released || status==='booked')) {
      order.review.phase=released?'rejected':'booked'
      order.review.outbox=[]
      if(order.review.receipt) {
        delete order.review.receipt
        order.review.receiptUnconfirmed=true
      }
    }
    order.status=released?'aufgehoben':status==='booked' || order.status==='gebucht'?'gebucht':'reserviert'
    save(db,key,order)
  }
  claim(db,order,projection)
}

// Same 540-day horizon as lib/booking-rules.ts. The packer checks this value.
export function lastBookable(at) {
  return new Date(Date.parse(day(at))+540*86400000).toISOString().slice(0,10)
}
