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
import {defaultHours,deadline,documentFor} from './test-effects.mjs'
import {conditions} from './test-terms.mjs'

const terms='Ich ermächtige den Hüpfburg-Verleih Ahlborn, meine über Mollie hinterlegte Kreditkarte ausschließlich bei Abholung oder Lieferung mit der vereinbarten Miete einschließlich Extras und Lieferkosten sowie der Kaution zu belasten, wenn ich dann Kartenzahlung wähle. Für Stornokosten, Nichtabholung und Nachforderungen gilt diese Erlaubnis nicht. Es gelten die Zahlungsbedingungen. Ich kann diese Zahlungsberechtigung jederzeit widerrufen.'
const scope='card-at-handover-only'
const authorization={decision:'ENT-05-B',when:'handover',method:'creditcard',requiresCardChoice:true,
  included:['rent','booked-extras','delivery','separate-deposit'],otherClaims:false,chargeAtSetup:false}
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
    (!i.slot.plan || (cardCovers(m.until,day(m.checkedAt)) && c?.source==='customer' &&
      m.selection===i.selection && state.setupId===m.id &&
      (state.binding&&m.customerId===state.binding.customerId&&m.paymentId===state.binding.paymentId&&
        text(m.mandateId)&&read(db,'dev/provider/'+m.mandateId)?.setupId===state.setupId&&same(c.authorization,authorization)) && m.checkedAt>=c.at && m.checkedAt<i.expiresAt)) &&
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
    const state=read(db,'dev/mandate/'+order.ref)
    verify(!state?.awaitingDelivery)
    checkPacking(db,order.ref,b,state,()=>order)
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
    return !from||!until||((e.summary?.startsWith(own.summary.split(' ')[0])||!/^\[(MINI|PARTY|CLOWN)\]/.test(e.summary))&&
      from<=last&&(e.end.date?until>first:until>=first))
  }),'Konflikt mit einer bestehenden Kalenderbelegung.','CONFLICT')
}
function offerFor(order,offer){
  if(!order.wish?.delivery)return offer
  const ranges=key=>(offer.times?.[key]??[]).filter(t=>Number(t.slice(0,2))<=21)
    .map(t=>t+'-'+String(Number(t.slice(0,2))+2).padStart(2,'0')+t.slice(2))
  return {...offer,windows:{pickup:ranges('delivery'),back:ranges('collection')}}
}
function editorFor(detail,state,offer,at){
  return {windows:offer.windows,hours:state?.invitation.hours??offer.hours??defaultHours,sentAt:state?.invitation.sentAt,expired:at>=state?.invitation.expiresAt,phase:state?.phase??null,expiresAt:state?.invitation.expiresAt??null,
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
  verify(i?.ref===ref&&i.slot?.plan&&Number.isSafeInteger(i.sentAt)&&at>=i.sentAt)
  if(callback)verify(step==='complete'&&text(c.setupId)&&[state.setupId,state.change?.setupId].includes(c.setupId)&&i.id===c.invitationId)
  else verify(state.access===token&&at<i.expiresAt)
  const order=dispatch.run({action:'read',ref})
  const {b}=lookup(db,ref)
  if(i.sentAt!=null){
    const mail=read(db,'dev/mail/'+ref+'-invitation')
    verify(mail?.invitationId===i.id&&mail.sentAt===i.sentAt&&mail.hours===i.hours&&
      mail.expiresAt===i.expiresAt&&deadline(i.sentAt,i.hours).expiresAt===i.expiresAt)
  }
  verify(b?.devInvitation===i.id&&b.test===true&&selectionOf(b,order)===i.selection)
  verify(same(i.slot,order.slot)||state.phase==='booked'&&same(i.slot,order.original))
  const {pickup,back,start,end,party}=order.slot.plan
  const revision='R03'
  const proof=digest([i.id,i.selection,i.text,conditions,revision,scope,authorization,i.amountCents,i.depositCents])
  const address=b.v.otherDelivery?[b.v.venueStreet,b.v.venuePostal,b.v.venueCity]:[b.v.deliveryStreet,b.v.addressPostal,b.v.deliveryCity]
  const view={ref,model:order.model,delivery:order.slot.delivery,address:order.slot.delivery?address:null,
    endDate:b.s.endDate,lines:b.price.lines,date:b.s.date,pickupDate:day(order.slot.start),pickup,back,start,end,party,expiresAt:i.expiresAt,
    amountCents:i.amountCents,depositCents:i.depositCents}
  const result=phase=>({view:{...view,phase}})
  if(state.phase==='booked'){
    checkPacking(db,ref,b,state,()=>order)
    const warning=!cardCovers(state.mandate.until,day(i.slot.start))
    if(step==='replace'){
      verify(warning&&c.proof===proof&&c.accepted===true)
      state.change??={setupId:randomUUID(),startedAt:at}
      write(db,path,state)
    }
    if(callback&&state.change&&state.change.setupId===c.setupId){
      const {binding,setupId}=state.change,p=c.provider
      verify(binding&&p?.customerId===binding.customerId&&p.paymentId===binding.paymentId&&
        read(db,'dev/provider/'+p.paymentId)?.setupId===setupId&&at<i.expiresAt)
      if(p.status==='valid'&&cardCovers(p.until,day(i.slot.start))){
        verify(/^mdt_[A-Za-z0-9]+$/.test(p.mandateId)&&!read(db,'dev/provider/'+p.mandateId))
        write(db,'dev/provider/'+p.mandateId,{ref,setupId,paymentId:p.paymentId,customerId:p.customerId})
        state.previousMandate=state.mandate
        state.setupId=setupId
        state.binding=binding
        state.mandate={...state.mandate,id:setupId,customerId:p.customerId,paymentId:p.paymentId,
          mandateId:p.mandateId,until:p.until,checkedAt:at}
        write(db,'dev/card/'+setupId,state.mandate)
        delete state.change
        delete state.claim30
        delete state.review30
        verify(valid(db,state))
      }else if(['invalid','cancelled','valid'].includes(p.status))delete state.change
      write(db,path,state)
    }
    return {view:{...view,phase:'booked',warning:!cardCovers(state.mandate.until,day(i.slot.start)),proof}}
  }
  verify(order.status==='held'&&i.version===order.version&&i.text===terms&&
    b.status==='reserviert'&&b.review?.phase==='pending'&&!b.releasePending&&!b.paymentMethod&&
    !b.paymentIssue&&!b.paymentDone&&!b.payment&&!b.checkoutStartedAt&&
    i.amountCents===b.price.totalCents&&i.depositCents===b.price.depositCents)
  if(step==='view')return {view:{...view,phase:state.phase,terms,conditions,revision,proof}}
  if(!callback)verify(c.proof===proof)
  if(step==='check')return result(state.phase)
  if(step==='setup'){
    verify(c.accepted===true)
    if(state.phase!=='invited')return result(state.phase)
    checkOnline(db,b,order,at,order.slot)
    verify(!order.conflict&&reservationDetail(db,order,true))
    const id=randomUUID()
    verify(!read(db,'dev/card/'+id))
    state.consent={ref,invitationId:i.id,at,text:terms,conditions,revision,scope,authorization,source:'customer',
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
  verify(state.binding&&read(db,'dev/provider/'+state.binding.paymentId)?.setupId===state.setupId)
  verify(callback&&c.provider?.customerId===state.binding.customerId&&c.provider.paymentId===state.binding.paymentId&&
      ['return','webhook','background'].includes(c.trigger))
  state.lastTrigger=c.trigger
  state.checkedAt=at
  write(db,path,state)
  const status=c.provider.status
  if(!['valid','invalid','cancelled'].includes(status))return result('open')
  if(status==='valid'&&at>=i.expiresAt)return result('open')
  if(status==='valid'&&!cardCovers(c.provider.until,day(at)))return result('open')
  if(status==='valid'){
    const {customerId,paymentId,mandateId}=c.provider
    verify(/^mdt_[A-Za-z0-9]+$/.test(mandateId)&&!read(db,'dev/provider/'+mandateId))
    write(db,'dev/provider/'+mandateId,{ref,setupId:state.setupId,paymentId,customerId})
    Object.assign(m,{customerId,paymentId,mandateId})
  }
  Object.assign(m,{status,checkedAt:at,until:c.provider?.until??null})
  write(db,key,m)
  state.mandate=m
  state.phase=status==='valid'?'consented':status
  write(db,path,state)
  if(status!=='valid')return result(status)
  // Recheck the order and accept in this same transaction. No owner click.
  checkOnline(db,b,order,at,order.slot)
  verify(reservationDetail(db,order,true)&&valid(db,state))
  localBooking(db,dispatch,project,{action:'devAccept',ref,invitationId:i.id,version:i.version,
    key:'accept/'+i.id},rights,'dev-customer-flow',at,true)
  return result('booked')
}

export function localBooking(db,dispatch,project,c,rights,actor,at,automatic=false){
  const {action,ref,version,key}=c
  check(typeof action==='string','Aktion prüfen.')
  if(action==='plan')verify(!c.slot?.plan&&c.slot?.backFrom===undefined)
  if(action==='deliveryConfirmed'){
    const path='dev/mandate/'+ref,state=read(db,path)
    verify(rights.includes('plan')&&rights.includes('stock')&&state?.phase==='booked'&&
      state.invitation.ref===ref&&state.bookedVersion===version&&valid(db,state))
    if(state.awaitingDelivery){
      for(const [role,kind] of [['customer','MAIL-04'],['operator','MAIL-05']]){
        const key='dev/mail/'+ref+'-ms2-'+role,doc=read(db,key)
        const receipt=c.confirmations.find(r=>r.id===ref+'-'+kind)
        verify(doc?.ref===ref&&doc.kind===kind&&receipt?.status==='accepted'&&
          Number.isSafeInteger(receipt.sentAt)&&receipt.sentAt>=state.acceptedAt)
        write(db,key,{...doc,sentAt:receipt.sentAt})
      }
      delete state.awaitingDelivery
      write(db,path,state)
    }
    return {accepted:true}
  }
  if(action==='deliveryJob'||action==='deliveryAccepted'){
    verify(rights.includes('plan')&&rights.includes('stock')&&text(ref))
    const order=dispatch.run({action:'read',ref}),{b}=lookup(db,ref)
    const event=read(db,'dev/calendar/'+ref),state=read(db,'dev/mandate/'+ref)
    verify(b?.test&&event?.extendedProperties?.private?.reservation===ref&&event.version===order.version)
    const i=state?.invitation
    const path='dev/mail/'+ref+'-invitation'
    if(action==='deliveryAccepted'){
      const mail=read(db,path)
      verify(i?.id===c.invitationId&&mail?.invitationId===i.id&&c.id===ref+'-MAIL-03'&&
        c.sentAt>=i.issuedAt&&c.sentAt<=at&&i.hours===c.hours)
      if(state.phase!=='sending'){
        verify(i.sentAt===c.sentAt)
        return {accepted:state.phase!=='deliveryConflict'}
      }
      const timing=deadline(c.sentAt,i.hours)
      verify(order.status==='held'&&i.version===order.version)
      Object.assign(i,timing)
      state.phase=timing.expiresAt<=i.slot.start?'invited':'deliveryConflict'
      if(state.phase==='deliveryConflict')delete state.access
      write(db,path,{...mail,...timing})
      write(db,'dev/mandate/'+ref,state)
      return {accepted:state.phase!=='deliveryConflict'}
    }
    const docs=['eingang','vermieter','invitation','ms2-customer','ms2-operator']
      .map(suffix=>read(db,'dev/mail/'+ref+'-'+suffix)).filter(m=>m?.ref===ref&&m.kind)
    const status=order.status
    verify(['held','booked','cancelled'].includes(status))
    const window=order.slot?.plan
    const description=[event.description,window&&JSON.stringify(window)].filter(Boolean).join('\n')
    return {docs,calendar:{ref,eventId:event.id,model:order.model,date:b.s.date,endDate:b.s.endDate,
      version:status==='booked'?state.bookedVersion:order.version,status,description},access:state?.phase==='sending'?state.access:null}
  }
  if(['reviewQueue','claimReviews','reviewResult'].includes(action)){
    verify(rights.includes('plan')&&rights.includes('stock'))
    const jobs=[],tasks=[]
    const rows=db.prepare("SELECT body FROM booking_objects WHERE object_key LIKE 'dev/mandate/%'").all()
    for(const row of rows){
      const state=JSON.parse(row.body),r=state.invitation.ref
      if(!state.binding||state.phase!=='booked'||(action==='reviewResult'&&r!==ref))continue
      if(action==='reviewQueue'&&state.review30?.status!=='invalid')continue
      const {b}=lookup(db,r)
      if(b?.status!=='gebucht'||b.devInvitation!==state.invitation.id)continue
      const due=new Date(Date.parse(b.s.date)-30*86400000).toISOString().slice(0,10)
      if(state.review30?.status==='invalid')tasks.push(r)
      if(day(state.acceptedAt)>due||day(at)<due||day(at)>=b.s.date||
         ['valid','invalid'].includes(state.review30?.status)||!valid(db,state))continue
      if(action==='reviewQueue')continue
      if(action==='claimReviews'){
        if(state.claim30?.until>at||c.visited?.includes(r))continue
        const claim=randomUUID()
        state.claim30={claim,until:at+60000}
        write(db,'dev/mandate/'+r,state)
        jobs.push({ref:r,claim,invitationId:state.invitation.id,setupId:state.setupId,binding:state.binding})
        break
      }
      if(state.setupId!==c.setupId||!c.claim||state.claim30?.claim!==c.claim||state.claim30.until<=at)continue
      delete state.claim30
      const m=state.mandate,p=c.provider
      const bound=p&&p.customerId===m.customerId&&p.paymentId===m.paymentId&&p.mandateId===m.mandateId
      const status=bound&&p.status==='invalid'?'invalid':
        bound&&p.status==='valid'&&cardCovers(p.until,day(at))?'valid':p?.status==='open'?'pending':'error'
      state.review30={due,checkedAt:at,status,attempts:(state.review30?.attempts??0)+1}
      write(db,'dev/mandate/'+r,state)
    }
    return {jobs,tasks}
  }
  if(action==='paymentOwner'){
    const owner=read(db,'dev/provider/'+c.paymentId)
    verify(rights.includes('plan')&&rights.includes('stock')&&/^tr_[A-Za-z0-9]+$/.test(c.paymentId)&&owner&&
      [read(db,'dev/mandate/'+owner.ref)?.setupId,read(db,'dev/mandate/'+owner.ref)?.change?.setupId].includes(owner.setupId))
    return {ref:owner.ref}
  }
  if(action==='mandateJob'||action==='bindSetup'){
    const path='dev/mandate/'+ref,state=read(db,path),i=state?.invitation
    verify(rights.includes('plan')&&rights.includes('stock')&&i?.ref===ref&&i.slot?.plan&&
      state.consent?.invitationId===i.id&&state.consent.revision==='R03'&&state.consent.text===terms&&
      state.consent.conditions===conditions&&state.consent.scope===scope&&same(state.consent.authorization,authorization)&&text(state.setupId))
    const current=state.change??state
    if(action==='bindSetup'){
      const {customerId,paymentId}=c.binding
      verify((state.phase==='open'||state.change)&&c.setupId===current.setupId&&
        /^cst_[A-Za-z0-9]+$/.test(customerId)&&/^tr_[A-Za-z0-9]+$/.test(paymentId))
      if(current.binding)verify(same(current.binding,c.binding))
      else{
        verify(!read(db,'dev/provider/'+paymentId))
        write(db,'dev/provider/'+paymentId,{ref,setupId:current.setupId})
        current.binding=c.binding
        write(db,path,state)
      }
    }
    return {job:{ref,invitationId:i.id,setupId:current.setupId,startedAt:current.startedAt??state.consent.at,
      expiresAt:i.expiresAt,binding:current.binding}}
  }
  if(action==='customerInvitation'||action==='localMandateResult')return customerFlow(db,dispatch,project,c,rights,at)
  if(action==='releaseReservation'||action==='read'&&c.view==='reservation'&&c.offer){
    check(rights.includes('plan')&&rights.includes('stock')&&c.offer,'Keine Berechtigung.','DENIED')
    const order=dispatch.run({action:'read',ref})
    const enabled=c.offer.windows.pickup.length||c.offer.windows.back.length||order.slot?.plan||c.offer.enabled
    if(enabled)c.offer=offerFor(order,c.offer)
    const detail=reservationDetail(db,{...order,lines:order.lines.map(l=>({...l,positionId:JSON.stringify([ref,l.part])}))},!!enabled)
    const state=read(db,'dev/mandate/'+ref)
    const editor=detail&&enabled&&(!state||order.slot?.plan)?editorFor(detail,state,c.offer,at):null
    if(action==='read'){
      if(editor&&state?.access&&state.phase!=='sending'&&!editor.expired)editor.access=state.access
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
    check(at<detail.dueAt,'Frist abgelaufen. Bitte persönlich klären.','CONFLICT')
    const {b}=lookup(db,ref)
    const slot=windowSlot(order.wish,c.plan,offer.windows,c.agreed)
    checkOnline(db,b,order,at,slot)
    check(editor.proof===c.proof,'Angebot oder Auftrag hat sich geändert.','VERSION')
    const planned=dispatch.planWindows({action:'plan',ref,version,key:randomUUID(),slot,agreed:true,
      reason:c.agreed===true?'Zeitfenster abgestimmt':'Zeitfenster freigegeben'})
    project(planned,'plan')
    check(!offer.sendResult||['accepted','deferred'].includes(offer.sendResult),'Versand nicht bestätigt. Keine Einladung erstellt.','CONFLICT')
    const {sentAt,hours,expiresAt}=deadline(at,offer.hours)
    const {invitation}=localBooking(db,dispatch,project,{action:'devInvite',ref,version:planned.version,
      key:randomUUID(),expiresAt},rights,actor,at)
    write(db,'dev/mail/'+ref+'-invitation',{...documentFor(b,slot,'MAIL-03'),sentAt,hours,
      invitationId:invitation.id,expiresAt:invitation.expiresAt,slot,amountCents:invitation.amountCents,
      depositCents:invitation.depositCents,lines:invitation.lines})
    if(offer.sendResult==='deferred'){
      const path='dev/mandate/'+ref,pending=read(db,path),mail='dev/mail/'+ref+'-invitation'
      pending.phase='sending'
      pending.awaitingDelivery=true
      for(const field of ['expiresAt','sentAt'])delete pending.invitation[field]
      write(db,path,pending)
      write(db,mail,{...read(db,mail),expiresAt:null,sentAt:null})
    }
    write(db,receipt,{fingerprint,id:invitation.id})
    return {order:planned}
  }
  if(c.offer&&action==='reject'){
    const order=dispatch.run({action:'read',ref})
    if(reservationDetail(db,order,true))calendar(db,lookup(db,ref).b,order,false)
    delete c.offer
  }
  if(c.offer&&['confirm','devInvite'].includes(action)){
    check(!reservationDetail(db,dispatch.run({action:'read',ref}),true),'Bitte im Reservierungsdialog freigeben.','CONFLICT')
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
    else {
      verify(!state?.awaitingDelivery)
      checkPacking(db,ref,b,state,()=>dispatch.run({action:'read',ref}))
    }
    return
  }
  verify(b && b.reference===ref && b.test===true)
  const order=dispatch.run({action:'read',ref})
  verify(state?state.invitation?.ref===ref && b.devInvitation===state.invitation.id:!b.devInvitation)
  const stale=state && state.phase!=='booked' && (at>=state.invitation.expiresAt || state.invitation.version!==order.version ||
    !order.slot || state.invitation.selection!==selectionOf(b,order) || state.invitation.text!==terms)
  if(action==='devBooking'){
    const mail=[]
    for(const suffix of ['eingang','vermieter','invitation','ms2-customer','ms2-operator']){
      const record=read(db,'dev/mail/'+ref+'-'+suffix)
      if(record?.kind&&record.ref===ref)mail.push({kind:record.kind,role:record.role,sentAt:record.sentAt})
    }
    return {phase:state?.phase??null,invitation:state?.invitation,stale:!!stale,conditions,mail,review30:state?.review30}
  }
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
    if(order.slot.plan){
      state.access=randomUUID()
      invitation.sentAt=at
      invitation.hours=(invitation.expiresAt-at)/3600000
    }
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
        write(db,mail,{ref,role,version:booked.version,at,subject:'Buchungsbestätigung',balanceCents:amountCents,depositCents,
          ...order.slot.plan&&{...documentFor(b,order.slot,role==='customer'?'MAIL-04':'MAIL-05'),sentAt:state.awaitingDelivery?null:at}})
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
