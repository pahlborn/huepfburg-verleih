// Isolated desk simulator only. The packaged channel has no mandate provider.
// All records including the simulated deliveries commit in the desk transaction.
import {createHash,randomUUID} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'
import {requireThat as check,text,day} from './capacity.mjs'
import {midnight} from '../lager/berlin.mjs'
import {models} from './booking.mjs'
import {reservationDetail} from './reservations.mjs'
import {currentPrice} from './online.mjs'
import {windowSlot} from './windows.mjs'
import {conditions} from './test-terms.mjs'

const terms='Ich ermächtige den Hüpfburg-Verleih Ahlborn, meine über Mollie hinterlegte Kreditkarte ausschließlich bei Abholung oder Lieferung mit der vereinbarten Miete einschließlich Extras und Lieferkosten sowie der Kaution zu belasten, wenn ich dann Kartenzahlung wähle. Für Stornokosten, Nichtabholung und Nachforderungen gilt diese Erlaubnis nicht. Es gelten die Zahlungsbedingungen. Ich kann diese Zahlungsberechtigung jederzeit widerrufen.'
const scope='card-at-handover-only'
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const verify=ok=>check(ok,'Einladung, Zustimmung und Zuordnung prüfen.','CONFLICT')
const read=(db,key)=>{
  const row=db.prepare('SELECT body FROM booking_objects WHERE object_key=?').get(key)
  return row&&JSON.parse(row.body)
}
function write(db,key,value){
  db.prepare('INSERT INTO booking_objects VALUES (?,?,?) ON CONFLICT(object_key) DO UPDATE SET body=excluded.body,etag=excluded.etag')
    .run(key,JSON.stringify(value),randomUUID())
}
function valid(db,state){
  const {mandate:m,invitation:i,consent:c}=state
  return m?.status==='valid' && m.mode==='test' && m.currency==='EUR' && m.amountCents===0 &&
    (!i.slot.plan || (cardCovers(m.until,day(i.slot.end)) && c?.source==='customer' &&
      m.selection===i.selection && state.setupId===m.id && m.checkedAt>=c.at && m.checkedAt<i.expiresAt)) &&
    m.ref===i.ref && m.invitationId===i.id && text(m.id) &&
    same(read(db,'dev/card/'+m.id),m) && c?.scope===scope && c.ref===i.ref &&
    c.invitationId===i.id && c.text===terms && c.conditions===conditions && c.revision==='R03' && c.at>=i.issuedAt && c.at<i.expiresAt &&
    c.amountCents===i.amountCents && c.depositCents===i.depositCents && c.selection===i.selection
}
function selectionOf(b,order){
  const {ready,...slot}=order.slot
  // A delay in cleaning may extend ready without changing the customer's agreement.
  return digest([conditions,b.reference,b.digest,b.v,b.s,b.price,b.termsHash,slot,order.lines.map(l=>[l.id,l.part,l.held])])
}
function calendar(db,b,order,booked){
  const ref=order.ref,e=read(db,'dev/calendar/'+ref)
  const code={M:'MINI',P:'PARTY',C:'CLOWN'}[order.model]
  const end=new Date(Date.parse(b.s.endDate)+86400000).toISOString().slice(0,10)
  verify(e?.id==='ab'+ref.slice(5).replaceAll('-','').toLowerCase() && e.transparency==='opaque' &&
    e.extendedProperties?.private?.reservation===ref && e.status==='confirmed' &&
    e.summary?.startsWith('['+code+'] '+(booked?'GEBUCHT':'RESERVIERT')+' ·') &&
    e.start?.date===b.s.date && e.end?.date===end && e.version===order.version && same(e.slot,order.slot))
}
function lookup(db,ref){
  const rows=db.prepare("SELECT object_key,body FROM booking_objects WHERE object_key GLOB 'test/orders/*' AND json_extract(body,'$.reference')=?").all(ref)
  verify(rows.length<=1)
  return rows.length?{b:JSON.parse(rows[0].body),objectKey:rows[0].object_key}:{}
}
function checkPacking(db,ref,b,state,current){
  if(!b&&!state)return // Non-web orders use the ordinary material rules.
  verify(b?.reference===ref && b.test===true && b.status==='gebucht' && !b.releasePending &&
    !b.paymentIssue && !b.dispatchEffects?.length && !b.review?.release &&
    (!b.checkoutStartedAt || b.paymentDone===true) && (!b.paymentMethod || b.paymentDone===true))
  if(!state&&!b.devInvitation)return
  const order=current()
  verify(state?.invitation?.ref===ref && b.devInvitation===state.invitation.id && state.phase==='booked' &&
    valid(db,state) && b.review?.phase==='booked' && !b.payment && !b.checkoutStartedAt &&
    order.status==='booked' && selectionOf(b,order)===state.invitation.selection)
  calendar(db,b,order,true)
  for(const role of ['customer','operator']){
    const m=read(db,'dev/mail/'+ref+'-ms2-'+role)
    verify(m?.ref===ref && m.role===role && m.version===state.bookedVersion)
  }
}
export function bookingPending(db,order){
  try{
    const {b}=lookup(db,order.ref)
    verify(b)
    checkPacking(db,order.ref,b,read(db,'dev/mandate/'+order.ref),()=>order)
    return false
  }catch(e){
    if(e.code!=='CONFLICT')throw e
    return true
  }
}
const fields={
  devInvite:['expiresAt'],devConsent:['invitationId','accepted','text','amountCents','depositCents'],
  devAccept:['invitationId'],devBooking:[]
}
function checkOnline(db,b,order,at,slot){
  calendar(db,b,order,false)
  const {s,price,reference}=b
  check(same(price,currentPrice(b,at))&&price.status==='ok','Preis oder Kaution hat sich geändert.','CONFLICT')
  const holds=read(db,'test/holds/'+s.slug)
  verify(holds?.version===2 && holds.entries.filter(e=>e.reference===reference).length===1 &&
    holds.entries.some(e=>e.reference===reference&&e.date===s.date&&e.endDate===s.endDate))
  const first=day(slot.pack),last=day(slot.ready-1)
  const events=db.prepare("SELECT body FROM booking_objects WHERE object_key GLOB 'dev/calendar/*'").all()
  const own=read(db,'dev/calendar/'+reference)
  check(!events.some(({body})=>{
    const e=JSON.parse(body)
    if(e.status==='cancelled'||e.transparency==='transparent')return false
    if(e.id===own.id&&same(e,own))return false
    const from=e.start?.date??(e.start?.dateTime&&day(Date.parse(e.start.dateTime)))
    const until=e.end?.date??(e.end?.dateTime&&day(Date.parse(e.end.dateTime)-1))
    return !from||!until||((e.summary?.startsWith('[MINI]')||!/^\[(PARTY|CLOWN)\]/.test(e.summary))&&
      from<=last&&(e.end.date?until>first:until>=first))
  }),'Konflikt mit einer bestehenden Kalenderbelegung.','CONFLICT')
}
function editorFor(detail,state,offer,at){
  return {...offer,expired:at>=state?.invitation.expiresAt,phase:state?.phase??null,expiresAt:state?.invitation.expiresAt??offer.expiresAt,
    plan:detail.slot?.plan??null,proof:digest([detail,offer])}
}

function cardCovers(until,last){
  if(typeof until!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(until)||until<last)return false
  try{return day(midnight(until))===until}catch{return false}
}

// Customer actions originate only on the separate loopback storefront. The
// simulated provider result is configured by the DEV runner, never by a form.
function customerFlow(db,dispatch,project,c,rights,at){
  const callback=c.action==='localMandateResult'
  const {ref,token,step='view'}=c
  check((callback||text(token))&&text(ref)&&rights.includes('plan')&&rights.includes('stock'),'Einladung prüfen.')
  const path='dev/mandate/'+ref
  const state=read(db,path)
  const i=state?.invitation
  verify(i?.ref===ref&&i.slot?.plan&&at>=i.issuedAt)
  if(callback)verify(step==='complete'&&text(c.setupId)&&state.setupId===c.setupId&&i.id===c.invitationId)
  else verify(state.access===token&&at<i.expiresAt)
  const order=dispatch.run({action:'read',ref})
  const {b}=lookup(db,ref)
  verify(b?.devInvitation===i.id&&b.test===true&&selectionOf(b,order)===i.selection)
  verify(same(i.slot,order.slot)||state.phase==='booked'&&same(i.slot,order.original))
  const {pickup,back,start,end,party}=order.slot.plan
  const revision='R03'
  const proof=digest([i.id,i.selection,i.text,conditions,revision,scope,i.amountCents,i.depositCents])
  const view={ref,date:b.s.date,pickupDate:day(order.slot.start),pickup,back,start,end,party,expiresAt:i.expiresAt,
    amountCents:i.amountCents,depositCents:i.depositCents}
  const result=phase=>({view:{...view,phase}})
  if(state.phase==='booked'){
    checkPacking(db,ref,b,state,()=>order)
    return result('booked')
  }
  verify(order.status==='held'&&i.version===order.version&&i.text===terms&&
    b.status==='reserviert'&&b.review?.phase==='pending'&&!b.releasePending&&!b.paymentMethod&&
    !b.paymentIssue&&!b.paymentDone&&!b.payment&&!b.checkoutStartedAt&&
    i.amountCents===b.price.totalCents&&i.depositCents===b.price.depositCents)
  if(step==='view')return {view:{...view,phase:state.phase,terms,conditions,revision,proof}}
  if(!callback)verify(c.proof===proof)
  if(step==='setup'){
    verify(c.accepted===true)
    if(state.phase!=='invited')return result(state.phase)
    checkOnline(db,b,order,at,order.slot)
    verify(!order.conflict&&reservationDetail(db,order))
    const id=randomUUID()
    verify(!read(db,'dev/card/'+id))
    state.consent={ref,invitationId:i.id,at,text:terms,conditions,revision,scope,source:'customer',
      amountCents:i.amountCents,depositCents:i.depositCents,selection:i.selection}
    state.setupId=id
    state.phase='open'
    write(db,'dev/card/'+id,{id,ref,invitationId:i.id,selection:i.selection,mode:'test',
      currency:'EUR',amountCents:0,status:'open'})
    write(db,path,state)
    return result(state.phase)
  }
  verify(['cancel','complete'].includes(step)&&['open','cancelled','invalid'].includes(state.phase))
  if(state.phase!=='open')return result(state.phase)
  const key='dev/card/'+state.setupId
  const m=read(db,key)
  verify(m?.ref===ref&&m.invitationId===i.id&&m.selection===i.selection&&m.id===state.setupId&&
    m.mode==='test'&&m.currency==='EUR'&&m.amountCents===0&&m.status==='open'&&at>=state.consent.at)
  const status=step==='cancel'?'cancelled':c.provider?.status
  if(!['valid','invalid','cancelled'].includes(status))return result('open')
  if(status==='valid'&&at>=i.expiresAt)return result('open')
  if(status==='valid'&&!cardCovers(c.provider.until,b.s.endDate))return result('open')
  Object.assign(m,{status,checkedAt:at,until:c.provider?.until??null})
  write(db,key,m)
  state.mandate=m
  state.phase=status==='valid'?'consented':status
  write(db,path,state)
  if(status!=='valid')return result(status)
  // Recheck the order and accept in this same transaction. No owner click.
  checkOnline(db,b,order,at,order.slot)
  verify(reservationDetail(db,order)&&valid(db,state))
  localBooking(db,dispatch,project,{action:'devAccept',ref,invitationId:i.id,version:i.version,
    key:'accept/'+i.id},rights,'dev-customer-flow',at,true)
  return result('booked')
}

export function localBooking(db,dispatch,project,c,rights,actor,at,automatic=false){
  const {action,ref,version,key}=c
  check(typeof action==='string','Aktion prüfen.')
  if(action==='customerInvitation'||action==='localMandateResult')return customerFlow(db,dispatch,project,c,rights,at)
  if(action==='releaseReservation'||action==='read'&&c.view==='reservation'&&c.offer){
    check(rights.includes('plan')&&rights.includes('stock')&&c.offer,'Keine Berechtigung.','DENIED')
    const order=dispatch.run({action:'read',ref})
    const detail=reservationDetail(db,{...order,lines:order.lines.map(l=>({...l,positionId:JSON.stringify([ref,l.part])}))})
    const state=read(db,'dev/mandate/'+ref)
    const enabled=c.offer.expiresAt||c.offer.windows.pickup.length||c.offer.windows.back.length||order.slot?.plan
    const editor=detail&&enabled&&(!state||order.slot?.plan)?editorFor(detail,state,c.offer,at):null
    if(action==='read'){
      if(editor&&state?.access&&!editor.expired)editor.access=state.access
      return {version:order.version,reservation:detail&&{...detail,editor}}
    }
    check(text(key)&&key.length<=128,'Vorgangsschlüssel prüfen.')
    const {offer,...request}=c
    const receipt='dev/release/'+digest(key),fingerprint=digest([actor,request])
    const prior=read(db,receipt)
    if(prior){
      check(prior.fingerprint===fingerprint,'Vorgangsschlüssel prüfen.','KEY')
      verify(state?.invitation.id===prior.id)
      return {order}
    }
    check(editor&&version===order.version&&!state,'Stand geändert.','VERSION')
    check(editor.proof===c.proof,'Angebot oder Auftrag hat sich geändert.','VERSION')
    check(at<detail.dueAt&&at<offer.expiresAt,'Frist abgelaufen. Bitte persönlich klären.','CONFLICT')
    const {b}=lookup(db,ref)
    const slot=windowSlot(order.wish,c.plan,offer.windows,c.agreed)
    checkOnline(db,b,order,at,slot)
    const planned=dispatch.planWindows({action:'plan',ref,version,key:randomUUID(),slot,agreed:true,
      reason:c.agreed===true?'Zeitfenster abgestimmt':'Zeitfenster freigegeben'})
    project(planned,'plan')
    const {invitation}=localBooking(db,dispatch,project,{action:'devInvite',ref,version:planned.version,
      key:randomUUID(),expiresAt:offer.expiresAt},rights,actor,at)
    write(db,receipt,{fingerprint,id:invitation.id})
    return {order:planned}
  }
  if(c.offer&&action==='reject'){
    const order=dispatch.run({action:'read',ref})
    if(reservationDetail(db,order))calendar(db,lookup(db,ref).b,order,false)
    delete c.offer
  }
  if(c.offer&&['confirm','devInvite'].includes(action)){
    check(!reservationDetail(db,dispatch.run({action:'read',ref})),'Bitte im Reservierungsdialog freigeben.','CONFLICT')
    delete c.offer
  }
  if(['plan','edit','own','verify','propose','replace','tick','reject','cancel','devConsent','devInvite'].includes(action)){
    const state=read(db,'dev/mandate/'+ref)
    if(state?.invitation.slot?.plan&&!['booked','expired'].includes(state.phase)){
      const {invitation:i,mandate:m,phase}=state
      const unused=phase==='invited'&&!state.consent&&!m&&!state.setupId
      const terminal=['invalid','cancelled'].includes(phase)&&m?.status===phase&&m.id===state.setupId&&
        m.ref===ref&&m.invitationId===i.id&&same(read(db,'dev/card/'+m.id),m)
      verify(action==='reject'&&(unused||terminal)&&at>=i.expiresAt)
      const order=dispatch.run({action:'read',ref})
      const {b}=lookup(db,ref)
      verify(order.version===i.version&&b?.devInvitation===i.id&&b.status==='reserviert'&&
        !b.payment&&!b.checkoutStartedAt&&!b.paymentIssue&&selectionOf(b,order)===i.selection)
      calendar(db,b,order,false)
      state.phase='expired'
      delete state.access
      write(db,'dev/mandate/'+ref,state)
    }
  }
  if(['plan','edit','own','verify','propose','replace','tick'].includes(action)){
    verify(read(db,'dev/mandate/'+ref)?.phase!=='consented')
    return
  }
  const simulated=Object.hasOwn(fields,action)
  if(!simulated&&!['confirm','issue','pack','finishPack','move'].includes(action))return
  if(simulated){
    check(rights.includes('plan'),'Keine Berechtigung.','DENIED')
    check(text(ref),'Referenz fehlt.')
    verify(Object.keys(c).every(k=>['action','ref','version','key',...fields[action]].includes(k)))
  }
  const path='dev/mandate/'+ref
  let state=read(db,path)
  if(action==='devAccept'&&state?.invitation.slot?.plan)verify(automatic)
  const {b,objectKey}=lookup(db,ref)
  if(!simulated){
    if(['confirm','move'].includes(action))verify(!state&&!b?.devInvitation)
    else checkPacking(db,ref,b,state,()=>dispatch.run({action:'read',ref}))
    return
  }
  verify(b && b.reference===ref && b.test===true)
  const order=dispatch.run({action:'read',ref})
  verify(state?state.invitation?.ref===ref && b.devInvitation===state.invitation.id:!b.devInvitation)
  const stale=state && state.phase!=='booked' && (at>=state.invitation.expiresAt || state.invitation.version!==order.version ||
    !order.slot || state.invitation.selection!==selectionOf(b,order) || state.invitation.text!==terms)
  if(action==='devBooking')return {phase:state?.phase??null,invitation:state?.invitation,stale:!!stale,conditions}
  check(text(key)&&key.length<=128,'Vorgangsschlüssel prüfen.')
  const receipt='dev/ms2-receipt/'+digest(key)
  const prior=read(db,receipt)
  const fingerprint=digest([actor,c])
  if(prior){
    check(prior.fingerprint===fingerprint,'Vorgangsschlüssel bereits verwendet.','KEY')
    verify(prior.id===state?.invitation.id)
    return action==='devAccept'?{order}:{invitation:state.invitation,phase:state.phase}
  }
  check(order.version===version,'Stand geändert.','VERSION')
  verify(order.source==='online'&&order.status==='held'&&order.slot&&at<order.slot.start&&!order.conflict)
  const {s,price}=b
  verify(b.status==='reserviert' && !b.paymentMethod && !b.paymentDone &&
    !b.payment && !b.paymentIssue && !b.checkoutStartedAt && !b.releasePending &&
    b.review?.phase==='pending' && !b.review.release && b.v?.termsAccepted===true &&
    b.v.privacyAccepted===true && models.get(s.slug)===order.model &&
    (order.slot.party===null?order.slot.partyDate:day(order.slot.party))===s.date &&
    day(order.slot.end)===s.endDate && (s.fulfilment==='delivery')===order.slot.delivery)
  calendar(db,b,order,false)
  const amountCents=price.totalCents,depositCents=price.depositCents
  verify(Number.isSafeInteger(amountCents)&&amountCents>0&&Number.isSafeInteger(depositCents)&&depositCents>=0)
  const selection=selectionOf(b,order)
  const confirm={action:'confirm',ref,version,key:'ms2/'+randomUUID()}
  // Reuse the full dispatch check including safety, conflicts and weekend constraints.
  if(action==='devInvite') {
    verify((!state || stale && state.phase==='invited' && !state.mandate) && Number.isSafeInteger(c.expiresAt) && c.expiresAt>at && c.expiresAt<=order.slot.start)
    dispatch.preview(confirm)
    const invitation={ref,version,id:randomUUID(),issuedAt:at,expiresAt:c.expiresAt,text:terms,
      amountCents,depositCents,selection,slot:order.slot,castle:b.castle,lines:price.lines}
    b.devInvitation=invitation.id
    write(db,objectKey,b)
    state={phase:'invited',invitation,balanceCents:amountCents,invitedBy:actor}
    if(order.slot.plan)state.access=randomUUID()
  }else{
    const i=state?.invitation
    verify(i && i.ref===ref && i.version===version && i.id===c.invitationId && i.text===terms &&
      at>=i.issuedAt && at<i.expiresAt && i.selection===selection &&
      i.amountCents===amountCents && i.depositCents===depositCents)
    if(action==='devConsent'){
      verify(state.phase==='invited' && c.accepted===true && c.text===terms &&
        c.amountCents===amountCents && c.depositCents===depositCents)
      state.consent={ref,invitationId:i.id,at,text:terms,conditions,revision:'R03',scope,amountCents,depositCents,selection}
      // No client-supplied payment status or mandate ID. One synthetic card per invitation.
      const id=randomUUID()
      verify(!read(db,'dev/card/'+id))
      state.mandate={id,ref,invitationId:i.id,mode:'test',currency:'EUR',amountCents:0,status:'valid'}
      write(db,'dev/card/'+id,state.mandate)
      state.phase='consented'
    }else{
      verify(state.phase==='consented' && valid(db,state) && at>=state.consent.at)
      const booked=dispatch.run(confirm)
      project(booked,'confirm')
      calendar(db,b,booked,true)
      for(const role of ['customer','operator']){
        const mail='dev/mail/'+ref+'-ms2-'+role
        verify(!read(db,mail))
        write(db,mail,{ref,role,version:booked.version,at,subject:'Buchungsbestätigung',balanceCents:amountCents,depositCents})
      }
      Object.assign(state,{phase:'booked',acceptedBy:actor,acceptedAt:at,bookedVersion:booked.version})
    }
  }
  write(db,path,state)
  const result=action==='devAccept'?{order:dispatch.run({action:'read',ref})}:
    {invitation:state.invitation,phase:state.phase}
  write(db,receipt,{fingerprint,id:state.invitation.id})
  return result
}
