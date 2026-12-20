// DEV only. The caller owns an IMMEDIATE transaction for Worker, journal and dispatch.
import {createHash,generateKeyPairSync,randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {bookingStore} from '../../deploy/netcup/storage.cjs'
import {requireThat as check} from './capacity.mjs'
import clockService from '../../worker/review-clock.js'
import {local} from '../lager/berlin.mjs'

const origin='https://dev.invalid'
const calendar='synthetic@group.calendar.google.com'
const day=t=>local(t).slice(0,10)
let bundle,credentials

// Per request, isolate the clock, module caches and transports. Expose the
// packaged entry and its own module loader without patching any business logic.
function load(now,fetch) {
  if (!bundle) {
    const source=readFileSync(new URL('../../dist/server/index.js',import.meta.url),'utf8')
    bundle=new Script('"use strict";\n'+source.replace(/^export default /m,'globalThis.site = ')+'\n;globalThis.load=require')
  }
  class Clock extends Date {
    constructor(...args) {super(...(args.length?args:[now]))}
    static now(){return now}
  }
  const context={Date:Clock,fetch,AbortSignal,URL,URLSearchParams,Request,Response,
    Headers,TextEncoder,crypto,btoa,atob,structuredClone}
  bundle.runInNewContext(context)
  return context
}

export function currentPrice({s,v},now){
  const {load:lib}=load(now)
  const castle=lib('@/lib/castles').getCastle(s.slug)
  return JSON.parse(JSON.stringify(lib('@/lib/pricing').calculatePrice({...s,castle,business:v.business})))
}

export function lastBookable(now) {
  return load(now).load('@/lib/booking-rules').latestBookableDate(day(now))
}

export async function sample(model,slot,extras=['safety-set-1'],options={}) {
  const {load:lib}=load(Date.now())
  const slug={M:'mini-zirkus',P:'partyburg',C:'clown-standard'}[model]
  const castle=lib('@/lib/castles').getCastle(slug)
  if(!castle) throw Error('Unbekannte Burg.')
  const values={...lib('@/lib/booking-validation').emptyBookingForm,
    firstName:'DEV',lastName:'Beispiel',addressPostal:'85778',deliveryStreet:'Test 1',deliveryCity:'Test',
    email:'test@example.invalid',phone:'00000000',termsAccepted:true,privacyAccepted:true,
    surface:options.surface??'rasen',timeSlot:options.timeSlot??'vormittag',...options.values}
  const selection={slug,date:day(slot.party),endDate:day(slot.end),extras,
    fulfilment:slot.delivery?'delivery':'pickup',
    ...slot.delivery && {postalCode:values.otherDelivery?values.venuePostal:values.addressPostal}}
  const price=lib('@/lib/pricing').calculatePrice({...selection,castle,business:values.business})
  if (price.status!=='ok') throw Error('Kein gültiger Beispielpreis.')
  return {key:options.key??randomUUID(),selection,values,totalCents:price.totalCents,
    paymentMethod:options.paymentMethod??'reserve'}
}

// Production CAS adapter with the SQLite dialect substitution used in tests/fixture.mjs.
function bucket(db) {
  if(db.dialect==='innodb') return bookingStore(db)
  if(db.dialect!=='innodb') db.exec('CREATE TABLE IF NOT EXISTS booking_objects(object_key TEXT PRIMARY KEY, body TEXT NOT NULL, etag TEXT NOT NULL)')
  return bookingStore({
    async execute(sql,args) {
      const stmt=db.prepare(sql.replace('ON DUPLICATE KEY UPDATE','ON CONFLICT(object_key) DO UPDATE SET'))
      if (sql.startsWith('SELECT')) return [stmt.all(...args)]
      try {return [{affectedRows:stmt.run(...args).changes}]}
      catch(e) {if(e.errcode===1555) e.code='ER_DUP_ENTRY'; throw e}
    }
  })
}
function read(db,key) {
  const row=db.prepare('SELECT body FROM booking_objects WHERE object_key=?').get(key)
  return row && JSON.parse(row.body)
}
function save(db,key,item) {
  db.prepare('INSERT INTO booking_objects VALUES (?,?,?) ON CONFLICT(object_key) DO UPDATE SET body=excluded.body,etag=excluded.etag')
    .run(key,JSON.stringify(item),randomUUID())
}

function transports(db) {
  return async (target,init={})=>{
    const url=new URL(target)
    if(url.href==='https://oauth2.googleapis.com/token') return Response.json({access_token:'local',expires_in:3600})
    if(url.origin==='https://www.googleapis.com' && url.pathname==='/calendar/v3/calendars/'+encodeURIComponent(calendar)+'/events'){
      if(init.method==='POST'){
        const event=JSON.parse(init.body)
        const key='dev/calendar/'+event.extendedProperties.private.reservation
        if(read(db,key)) return new Response(null,{status:409})
        save(db,key,event)
        return Response.json(event)
      }
      const q=url.searchParams.get('q')
      const items=db.prepare("SELECT body FROM booking_objects WHERE object_key GLOB 'dev/calendar/*'").all()
        .map(row=>JSON.parse(row.body)).filter(e=>!q || e.extendedProperties.private.reservation===q)
      return Response.json({accessRole:'writer',items})
    }
    if(url.href==='https://api.mollie.com/v2/payments' && init.method==='POST'){
      const {amount,metadata}=JSON.parse(init.body)
      const key='dev/payment/'+metadata.reference
      const payment=read(db,key)??{id:'tr_'+randomUUID().replaceAll('-',''),amount,metadata,
        status:'open',mode:'test',_links:{checkout:{href:origin+'/checkout'}}}
      save(db,key,payment)
      return Response.json(payment)
    }
    throw Error('Unbekannter DEV-Transport.')
  }
}

const reviewTimes={preparationHours:2,handoverHour:10,phone:'00000000'}
export function entryClock(order,now,slot) {
  // A direct checkout has no review. Keep its booking protected while unpaid.
  return order.review?.clock??(slot?undefined:clockService.createClock(order,reviewTimes,now))
}

export async function submit(db,payload,accept,now) {
  if(!db.isTransaction) throw Error('Gemeinsame Transaktion erforderlich.')
  credentials??=JSON.stringify({client_email:'test@example.invalid',
    private_key:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'})})
  const env={GOOGLE_TEST_CALENDAR_ID:calendar,GOOGLE_CALENDAR_SERVICE_ACCOUNT:credentials,
    PUBLIC_ORIGIN:origin,ORDER_RECIPIENT:'team@example.invalid',MOLLIE_TEST_KEY:'test_dummy',BUCKET:bucket(db),
    REVIEW:{clock:{...reviewTimes,wishStart:payload.wish?.start},trustedEmail:'trusted@example.invalid'},
    async sendBookingMail(id,{subject,text}) {
      const match=/^(TEST-[A-F0-9-]+)-(eingang|vermieter)$/.exec(id)
      const customer=match?.[2]==='eingang'
      save(db,'dev/mail/'+id,{subject,...match&&{ref:match[1],role:customer?'customer':'operator',
        kind:customer?'MAIL-01':'MAIL-02',sentAt:now,text}})
      return 'zum Versand angenommen'
    },
    async reviewCalendar(_,order,e) {save(db,'dev/reminder/'+order.reference+'/'+e.id,{at:e.at,kind:e.kind})}}
  const {site,load:lib}=load(now,transports(db))
  const api=lib('google-calendar')
  const reserve=api.ensureReservationEvent
  let conflict
  api.ensureReservationEvent=(env,order,signal)=>{
    // The Worker has already checked payload, price and replay, and initialized review.
    try {accept(structuredClone(order))}
    catch(error) {conflict=error; throw error}
    return reserve(env,order,signal)
  }
  const response=await site.fetch(new Request(origin+'/api/bestellen',{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)
  }),env)
  if(conflict) throw conflict
  const body=await response.json()
  if(!response.ok) throw Object.assign(Error(body.message),{status:response.status,
    code:response.status===409 ? (['KEY','RESELECT'].includes(body.code)?body.code:'CONFLICT')
      : response.status<500?'INVALID':'WORKER'})
  if(body.inquiry===true) {
    const key='test/inquiries/'+createHash('sha256').update(payload.key).digest('hex')
    const record=read(db,key)
    check(record?.reference===body.reference && record.test===true,'Eingangsbeleg fehlt.','STORAGE')
    return {receipt:body,reference:record.reference,inquiry:record}
  }
  const orderKey='test/orders/'+createHash('sha256').update(payload.key).digest('hex')
  const {reference}=read(db,orderKey)
  const receipt={reference,test:true,callRequested:body.callRequested===true,
    ...(body.callRequested===true && body.callPhone && {callPhone:body.callPhone}),
    ...(body.mail && {mail:body.mail}),...(body.checkout && {checkout:true})}
  return {receipt,reference,orderKey}
}

// Keep s, v, digest, price and the original selection intact. The dated
// claim and local calendar mirror the current disposition, including moves.
export function syncOrder(db,ref,projection) {
  if(!db.isTransaction) throw Error('Gemeinsame Transaktion erforderlich.')
  const row=db.prepare("SELECT object_key,body FROM booking_objects WHERE object_key GLOB 'test/orders/*' AND json_extract(body,'$.reference')=?").get(ref)
  if(!row) throw Error('DEV-Auftrag fehlt.')
  const order=JSON.parse(row.body)
  const {status,slot}=projection
  const released=['cancelled','rejected','closed'].includes(status)
  if(!released && !['held','booked'].includes(status)) throw Error('Unbekannter Dispositionsstatus.')
  const date=slot?.party!=null?day(slot.party):order.s.date, endDate=slot?day(slot.end):order.s.endDate
  if(projection.version>1 && order.paymentMethod==='direct')
    check(order.paymentDone===true,'Zahlung noch offen. Vor einer Änderung Zahlung klären.','CONFLICT')
  const duration=(start,end)=>Date.parse(end)-Date.parse(start)
  if(slot) check(slot.delivery===(order.s.fulfilment==='delivery') && !!slot.collection===slot.delivery &&
    duration(date,endDate)===duration(order.s.date,order.s.endDate),
    'Leistungsänderung erfordert eine neue Preisprüfung.','CONFLICT')
  if(projection.bom) {
    const offers=projection.bom.offers
    check(offers.includes('S1')===order.s.extras.includes('safety-set-1') &&
      offers.includes('noise')===order.s.extras.includes('schallschutz'),
      'Geändertes Zubehör erfordert eine neue Preisprüfung.','CONFLICT')
  }
  if(order.review) {
    if(status==='held' && projection.clock) order.review.clock=projection.clock
    if(released || status==='booked') {
      order.review.phase=released?'rejected':'booked'
      order.review.outbox=[]
    }
  }
  const claim='test/holds/'+order.s.slug
  const holds=read(db,claim)
  const calendarKey='dev/calendar/'+ref
  const event=read(db,calendarKey)
  if(!event || holds?.version!==2) throw Error('DEV-Kalender oder Belegung fehlt.')
  holds.entries=holds.entries.filter(item=>item.reference!==ref)
  if(!released){
    if(holds.entries.some(item=>item.date<=endDate && item.endDate>=date))
      throw Object.assign(Error('Belegung im Buchungskalender prüfen.'),{code:'CONFLICT'})
    holds.entries.push({reference:ref,date,endDate})
  }
  order.disposition=projection
  order.status=released?'aufgehoben':status==='booked'?'gebucht':'reserviert'
  event.status=released?'cancelled':'confirmed'
  event.start.date=date
  event.end.date=new Date(Date.parse(endDate)+86400000).toISOString().slice(0,10)
  event.summary=event.summary.replace(/\] (RESERVIERT|GEBUCHT) ·/,'] '+order.status.toUpperCase()+' ·')
  event.slot=slot
  if(projection.wish) Object.assign(event,{wish:projection.wish,pendingPlan:projection.pendingPlan})
  event.version=projection.version
  save(db,row.object_key,order)
  save(db,claim,holds)
  save(db,calendarKey,event)
}
