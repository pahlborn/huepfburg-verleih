const safety=require('safety')
const {requiresInquiry}=require('@/lib/booking-validation')
const restricted=order=>requiresInquiry(order.v,order.s.extras)
// TEST only. The existing V2 order is the single decision record. Persist
// intent before I/O, then repair unfinished effects by their stable IDs.
const {createClock,tickClock,replanClock}=require('review-clock')
const {remind}=require('reminder-calendar')
const {reviewPage}=require('review-pages')
const {invitationPayment}=require('direct-payment')
const {reviewConflict,updatePaidCalendar,changeHold}=require('google-calendar')
const {calculatePrice}=require('@/lib/pricing')
const {getCastle}=require('@/lib/castles')
const {sanitizeExtras}=require('@/lib/extras')
const {todayISO}=require('@/lib/dates')
const accepted='zum Versand angenommen'
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(message,status=409)=>json({message},status)
const changed=()=>fail('Der Vorgang hat sich geändert. Bitte aktualisieren Sie die Ansicht.')
const prefix='test/orders/'
const berlin=ms=>new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'long'}).format(ms)

function initialize(order,env) {
  const clock=createClock(order,env.REVIEW.clock,Date.now())
  order.review={version:1,phase:'pending',clock,assigned:null,history:[],receipt:true,outbox:tickClock(clock,clock.receivedAt)}
}
function phase(order) {
  if(order.status==='gebucht') return 'booked'
  if(order.review.phase==='paying' && order.status==='aufgehoben') return 'expired'
  return order.review.phase
}
function summary(order) {
  const {reference,castle,price,s:{date,endDate,fulfilment,extras},review:{expiresAt}}=order
  return {reference,castle,price,date,endDate,fulfilment,extras,expiresAt,phase:phase(order)}
}
async function conflict(env,order,signal) {
  const {s,v,price}=order
  const castle=getCastle(s.slug)
  if(!castle || s.date<todayISO() || JSON.stringify(sanitizeExtras(s.extras,s.fulfilment))!==JSON.stringify(s.extras)) return true
  const current=calculatePrice({...s,castle,business:v.business})
  if(current.status!=='ok' || JSON.stringify(current)!==JSON.stringify(price)) return true
  return reviewConflict(env,order,signal)
}

function permitted(actor,order) {
  const r=order.review
  if(r.assigned && r.assigned!==actor.id)
    return r.phase==='pending' && actor.rights.includes('claim') ? ['claim'] : []
  const actions=r.phase==='pending' ? ['approve','reject',...(!r.assigned?['claim']:[]),
    ...(!r.clock.personal && Date.now()<r.clock.prepareAt?['replan']:[])] :
    r.phase==='approved' && Date.now()<r.expiresAt ? ['replace'] : []
  return actions.filter(a=>actor.rights.includes(a) &&
    (!['approve','replace'].includes(a) || !restricted(order)))
}
async function listing(env,actor) {
  const items=[]
  for(const {order} of await env.BUCKET.reviews(true)) {
    // Pre-review reservations are read-only. Do not invent a decision or replay their effects.
    if(!order.review) {
      items.push({...summary({...order,review:{phase:'legacy'}}),actions:[],conflict:null,
        safety:{required:true,confirmed:false,surface:order.v.surface,notes:order.v.notes,timeSlot:order.v.timeSlot},
        issues:['Altvorgang ohne Prüfnachweis zur Eigenlösung. Belegung und Zahlungsstand persönlich klären.']})
      continue
    }
    const r=order.review
    const issues=[]
    const check=await safety.inspect(order)
    const {surface,notes,timeSlot}=order.v
    const stale=r.phase==='approved' && !await safety.valid(order)
    if(!check.intact) issues.push('Auswahl geändert. Preis und Belegung mit einer neuen Anfrage prüfen.')
    if(check.required && !check.confirmed) issues.push('Hartfläche ohne Safety-Set 2 · Prüfnachweis zur Eigenlösung fehlt.')
    if(restricted(order) && ['pending','approved'].includes(r.phase))
      issues.push('Bestehende Vormerkung persönlich prüfen. Keine neue Zahlungseinladung für diese Auswahl.')
    if(stale) issues.push('Einladung gesperrt. Prüflauf zur erneuten Prüfung ausführen.')
    if(r.receiptUnconfirmed) issues.push('Früheren Eingangsversand anhand der Versandmarker prüfen')
    if(r.receipt) issues.push('Eingangsversand prüfen')
    if(r.outbox.length) issues.push('Versand oder Kalenderhinweis offen')
    if(r.release || order.releasePending) issues.push('Freigabe der Belegung offen')
    if(r.clock.personal && r.phase==='pending') issues.push('Persönliche Klärung erforderlich')
    if(order.paymentIssue || (r.phase==='paying' && !order.paymentDone && !order.payment)) issues.push('Zahlungszuordnung prüfen')
    if(order.dispatchEffects?.length || (order.status==='gebucht' && !order.paymentDone && !order.disposition)) issues.push('Bestätigung ausstehend')
    let blocked=null
    if(['pending','approved'].includes(r.phase)) {
      try { blocked=await conflict(env,order,AbortSignal.timeout(10000)) }
      catch { issues.push('Belegung konnte nicht überprüft werden') }
    }
    items.push({...summary(order),revision:r.history.length,assigned:r.assigned,dueAt:r.clock.dueAt,issues,
      safety:{...check,surface,notes,timeSlot},conflict:blocked,actions:stale?[]:permitted(actor,order)})
  }
  return json({items})
}

async function flush(ctx) {
  const {order,env,signal,save,sendNotice,receipt}=ctx
  const r=order.review
  if(r.release) {
    // The rejection is final even when Google has not acknowledged deletion.
    // Checkpoint positive evidence before the independently retryable local CAS.
    if(!r.deleted) {
      signal.throwIfAborted()
      try {
        await updatePaidCalendar(env,order,false)
        r.deleted=true
      } catch { /* No deletion proof. Keep the claim and show the outstanding task. */ }
      if(r.deleted) await save()
    }
    if(r.deleted) {
      try {
        if (env.releaseReservation) await env.releaseReservation(order)
        else await changeHold(env.BUCKET,order,false,signal)
        order.status='aufgehoben'
        delete r.release
      } catch { /* Retry only the local release. */ }
      if(!r.release) await save()
    }
  }
  if(r.receipt) {
    signal.throwIfAborted()
    const result=await receipt(env,order)
    if(result.customerMail===accepted && result.operatorMail===accepted) {
      delete r.receipt
      await save()
    }
  }
  for(const e of [...r.outbox]) {
    signal.throwIfAborted()
    if(e.kind==='invite' && (restricted(order) || Date.now()>=r.expiresAt || !await safety.valid(order))) break
    const to=e.to==='customer'?order.v.email.trim():e.to==='trusted'?env.REVIEW.trustedEmail:env.ORDER_RECIPIENT
    if(!e.mailDone && e.kind!=='entry') {
      try { e.mailDone=await sendNotice(env,order,e.id,to,e.subject,e.text+'\n\n'+order.reference)===accepted }
      catch { e.mailDone=false }
    }
    if(e.calendar && !e.calendarDone) {
      signal.throwIfAborted()
      try { await (env.reviewCalendar || remind)(env,order,e); e.calendarDone=true }
      catch { e.calendarDone=false }
    }
    if((e.mailDone || e.kind==='entry') && (!e.calendar || e.calendarDone)) r.outbox.splice(r.outbox.indexOf(e),1)
    await save()
  }
}

async function expire(ctx) {
  const r=ctx.order.review
  if(r.phase==='approved' && Date.now()>=r.expiresAt) {
    r.phase='expired'
    r.release=true
    r.outbox=[]
    await ctx.save()
    await flush(ctx)
    return true
  }
  return false
}
async function decide(ctx,actor,data) {
  const {order,env,signal,hash,save}=ctx
  const r=order.review
  const action=data.action
  const decision={action,actor:actor.id}
  if(!permitted(actor,order).includes(action)) return changed()
  if(action==='claim') r.assigned=actor.id
  else if(action==='replan') {
    if(!Number.isSafeInteger(data.dueAt) || !Number.isFinite(new Date(data.dueAt).getTime())) return changed()
    try { replanClock(r.clock,data.dueAt,Date.now()) } catch { return changed() }
    // Only the old deadline is obsolete. Keep due one-off notices and their
    // original IDs so the mailer can distinguish refusal from uncertain delivery.
    r.outbox=r.outbox.filter(e=>!['entry','reminder','extension'].includes(e.kind))
  } else if(action==='reject') {
    r.phase='rejected'
    r.release=true
    r.outbox=[{id:'absage',kind:'reject',to:'customer',subject:'Ihre Anfrage',
      text:'Vielen Dank für Ihre Anfrage. Leider können wir Ihnen diesen Termin nicht anbieten. Gerne prüfen wir einen anderen Termin für Sie.'}]
  } else {
    const check=await safety.inspect(order)
    if(!check.intact || (action==='replace' && !await safety.valid(order))) return changed()
    if(action==='approve' && check.required &&
       (data.safetyConfirmed!==true || data.selection!==check.selection || data.revision!==r.history.length))
      return fail('Bitte die Eigenlösung für diese Auswahl ausdrücklich prüfen und bestätigen.')
    const ms=env.REVIEW.linkHours*3600000
    if(!Number.isFinite(env.REVIEW.linkHours) || !Number.isSafeInteger(ms) || ms<=0 ||
       !env.MOLLIE_TEST_KEY?.match(/^test_[A-Za-z0-9]+$/)) return fail('Zahlungsweg oder Linkfrist fehlt.',503)
    if(await conflict(env,order,signal)) return fail('Preis oder Belegung prüfen.')
    if(!permitted(actor,order).includes(action)) return changed()
    if(action==='replace' && data.revision!==r.history.length) return changed()
    if(action==='approve') {
      r.approvedSelection=check.selection
      if(check.required) {
        decision.selection=check.selection
        decision.at=Date.now()
        r.safety={confirmed:true,selection:check.selection,actor:actor.id,at:decision.at}
      }
    }
    const token=crypto.randomUUID()+crypto.randomUUID()
    if(r.tokenHash) (r.retired ||= []).push(r.tokenHash)
    r.tokenHash=await hash(token)
    r.expiresAt=Date.now()+ms
    r.phase='approved'
    r.outbox=[{id:'einladung-'+r.history.length,kind:'invite',to:'customer',subject:'Ihre Zahlungseinladung',
      text:'Ihre Anfrage ist freigegeben. Bitte starten Sie die Zahlung vor dem '+berlin(r.expiresAt)+' Uhr (Europe/Berlin). Die Kaution bleibt separat.\n'+env.PUBLIC_ORIGIN+'/api/einladung#'+token}]
  }
  if(r.phase!=='pending' && r.receipt) {
    // Do not announce a pending review after its decision. Keep transport evidence.
    delete r.receipt
    r.receiptUnconfirmed=true
  }
  r.history.push({at:Date.now(),...decision,dueAt:r.clock.dueAt})
  await save()
  await flush(ctx)
  return null
}

async function payment(ctx,token,start) {
  const {order,env,owner,sendNotice}=ctx
  const result=await invitationPayment(env,order,owner,token,env.PUBLIC_ORIGIN,updatePaidCalendar,sendNotice,start)
  const state=result.status==='gebucht'?'booked':result.status==='aufgehoben'?'expired':'paying'
  return json({...summary(order),phase:state,checkout:result.checkout})
}
async function customer(ctx,data,digest) {
  const {order,env,signal}=ctx
  const r=order.review
  if(r.tokenHash!==digest) return json({phase:'replaced'})
  await expire(ctx)
  // A prior hold keeps its own deadline. Never restart payment for a
  // selection which now requires a feasibility inquiry.
  if(r.phase==='approved' && restricted(order))
    return fail('Bitte kontaktieren Sie uns zur Prüfung Ihrer Anfrage. Über diesen Link ist keine Zahlung möglich.')
  if(r.phase==='approved' && data.action==='start') {
    if(!/^test_[A-Za-z0-9]+$/.test(env.MOLLIE_TEST_KEY || '')) return fail('Zahlung nicht verfügbar.',503)
    if(await conflict(env,order,signal)) return fail('Bitte lassen Sie den Termin erneut prüfen.')
    if(await expire(ctx)) return json({phase:'expired'})
    order.paymentMethod='invitation'
    order.checkoutOrigin=env.PUBLIC_ORIGIN
    order.checkoutStartedAt=Date.now()
    if(order.checkoutStartedAt>=r.expiresAt) return json({phase:'expired'})
    r.phase='paying'
    r.outbox=[]
    await ctx.save()
  }
  if(r.phase==='paying') return payment(ctx,data.token,data.action==='start' && Date.now()<r.expiresAt)
  return json(summary(order))
}

async function tick(ctx) {
  const r=ctx.order.review
  if(r.phase==='paying') {
    if(!ctx.order.paymentDone) await payment(ctx,null,false)
    return
  }
  if(await expire(ctx)) return
  if(r.phase==='pending') {
    const effects=tickClock(r.clock,Date.now())
    if(effects.length) {
      if(r.clock.personal) r.outbox=[]
      else if(effects.some(e=>e.kind==='extension')) r.outbox=r.outbox.filter(e=>e.kind!=='reminder')
      r.outbox.push(...effects)
      await ctx.save()
    }
  }
  await flush(ctx)
}

async function handle(request,env,hooks) {
  const {pathname,origin}=new URL(request.url)
  if(!env.REVIEW || env.BOOKING_LIVE==='yes' || origin!==env.PUBLIC_ORIGIN || !origin.startsWith('https://'))
    return fail('Nicht verfügbar.',404)
  if(request.method==='GET' && ['/api/pruefen','/api/einladung'].includes(pathname))
    return reviewPage(pathname==='/api/pruefen')
  const rows=()=>env.BUCKET.reviews()
  const run=(owner,fn)=>hooks.lease(env.BUCKET,prefix+owner,async(record,signal)=>{
    const order=record.value
    if(!order?.test || order.review?.version!==1) return changed()
    async function save() {
      signal.throwIfAborted()
      const onlyIf=new Headers({'If-Match':'"'+record.etag+'"'})
      const saved=await env.BUCKET.put(prefix+owner,JSON.stringify(order),{onlyIf})
      if(!saved) throw Error('Überholter Prüfstand')
      record.etag=saved.etag
    }
    // Retire stale invitations under the same lease, even on a status check.
    // Never rewind a payment already in progress or release its hold.
    const r=order.review
    if(r.phase==='approved' && !await safety.valid(order)) {
      if(r.tokenHash) (r.retired ||= []).push(r.tokenHash)
      delete r.tokenHash
      delete r.expiresAt
      delete r.safety
      delete r.approvedSelection
      r.phase='pending'
      r.outbox=r.outbox.filter(e=>e.kind!=='invite')
      r.history.push({action:'invalidate',at:Date.now()})
      await save()
    }
    return fn({...hooks,owner,order,signal,save,env})
  })
  if(request.method!=='POST') return fail('Unbekannter Aufruf.',404)
  if(pathname==='/api/review-tick' && env.reviewTick===true) {
    let failed=false
    for(const {owner,order} of await rows()) {
      if(order.paymentDone || (['expired','rejected'].includes(order.review.phase) && !order.review.release && !order.review.outbox.length && !order.review.receipt)) continue
      try {
        const response=await run(owner,tick)
        if(response && !response.ok) failed=true
      } catch { failed=true }
    }
    return failed ? fail('Prüflauf unvollständig.',503) : json({ok:true})
  }
  if(request.headers.get('Origin')!==origin) return fail('Ungültiger Ursprung.',403)
  const data=await request.json().catch(()=>null)
  if(!data || typeof data.action!=='string') return fail('Eingabe prüfen.',400)
  if(pathname==='/api/invite') {
    if(!['status','start'].includes(data.action) || typeof data.token!=='string' || !/^[a-f0-9-]{72}$/.test(data.token))
      return fail('Ungültige Einladung.',403)
    const digest=await hooks.hash(data.token)
    const entry=(await rows()).find(({order:{review:r}})=>r.tokenHash===digest || r.retired?.includes(digest))
    if(!entry) return fail('Ungültige Einladung.',403)
    if(entry.order.review.tokenHash!==digest) return json({phase:'replaced'})
    if(data.action==='status' && !restricted(entry.order) && entry.order.review.phase==='approved' && Date.now()<entry.order.review.expiresAt && await safety.valid(entry.order))
      return json(summary(entry.order))
    return run(entry.owner,ctx=>customer(ctx,data,digest))
  }
  if(pathname!=='/api/review') return fail('Unbekannter Aufruf.',404)
  const key=request.headers.get('X-Review-Key')
  const digest=key && await hooks.hash(key)
  const people=env.REVIEW.people
  const actors=people.filter(p=>p.hash===digest)
  const actor=actors[0]
  if(!key || key.length<32 || actors.length!==1 || typeof actor.id!=='string' || !actor.id.trim() ||
     people.filter(p=>p.id===actor.id).length!==1 || !Array.isArray(actor.rights) ||
     !actor.rights.includes('list') || !actor.rights.includes(data.action)) return fail('Zugriff verweigert.',403)
  if(data.action!=='list') {
    const entry=(await rows()).find(({order})=>order.reference===data.reference)
    if(!entry) return fail('Unbekannte Anfrage.',404)
    const response=await run(entry.owner,ctx=>decide(ctx,actor,data))
    if(response) return response
  }
  return listing(env,actor)
}
module.exports={handle,initialize,flush}
