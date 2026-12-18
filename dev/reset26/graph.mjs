// Closed set of supported shapes. Never infer ownership from a date or title.
import {createHash} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'
import {day} from '../disposition/capacity.mjs'
import {catalog,pack} from '../lager/catalog.mjs'
import {withCurrentBom} from '../lager/current-bom.mjs'

export function check(value,code) {
  if(!value) throw Object.assign(Error(code),{resetCode:code})
}
export const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex')
const refPattern=/TEST-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/ig
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const codes=new Map([['mini-zirkus','MINI'],['partyburg','PARTY'],['clown-standard','CLOWN']])
const date=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&
  new Date(x).toISOString().slice(0,10)===x
const tomorrow=x=>new Date(Date.parse(x)+86400000).toISOString().slice(0,10)
const eventKey=ref=>'ab'+ref.slice(5).replaceAll('-','').toLowerCase()
const parse=JSON.parse
function unique(map,key,value,code) {
  check(!map.has(key),code)
  map.set(key,value)
}
function links(value,ref) {
  if(typeof value==='string') {
    for(const found of value.match(refPattern)??[]) check(found===ref,'JSON_REFERENCE')
  } else if(value&&typeof value==='object') {
    for(const [k,v] of Object.entries(value)) {
      if(['ref','reference','reservation','orderRef','inquiryRef','bookingRef'].includes(k))
        check(ref&&v===ref,'JSON_OWNER')
      links(k,ref)
      links(v,ref)
    }
  }
}

function warehouse(db,orders,owned,keep) {
  const events=new Map(),parts=new Map(),articles=new Set(),batches=new Map()
  for(const row of db.events) {
    const e=parse(row.body)
    links(row)
    links(e)
    check(e.id===row.id&&e.date===row.effective&&date(e.date)&&
      ['article','edit','inventory','place','split','expected','zero','in','out','correction','state','use','inspect'].includes(e.kind)&&
      !row.id.startsWith('["dis",'),'JOURNAL_LINK')
    if(e.kind==='article') {check(!articles.has(e.articleId),'ARTICLE');articles.add(e.articleId)}
    check(articles.has(e.articleId),'ARTICLE')
    if(e.kind==='in'||e.kind==='correction'&&!parts.has(e.part)) unique(parts,e.part,e.articleId,'PART')
    if(e.kind==='split') unique(parts,e.newPart,e.articleId,'PART')
    if(e.part) check(parts.get(e.part)===e.articleId,'JOURNAL_PART')
    if(e.expectedId) check(events.get(e.expectedId)?.articleId===e.articleId,'EXPECTED')
    events.set(e.id,e)
    keep(row,['article','edit','inventory'].includes(e.kind)?'master':'movement')
  }
  for(const row of db.batch_members) {
    check(events.has(row.id)&&events.has(row.first_id)&&row.size>1,'BATCH')
    const group=batches.get(row.first_id)??[]
    group.push(row)
    batches.set(row.first_id,group)
    keep(row,'technical')
  }
  for(const [first,group] of batches) {
    group.sort((a,b)=>a.position-b.position)
    check(group[0].id===first&&group.every((r,i)=>r.size===group.length&&r.position===i),'BATCH')
  }
  const state=new Map(),blocks=new Map(),keys=new Map(),last=new Map()
  for(const row of db.dis_blocks) {
    const b=parse(row.body)
    check(row.ref===b.ref&&!orders.has(row.ref)&&['full','handover'].includes(b.type)&&
      Number.isSafeInteger(b.from)&&Number.isSafeInteger(b.to)&&b.to>b.from,'BLOCK')
    check(!b.ref.startsWith('TEST-'),'BLOCK_REF')
    links(b,b.ref)
    blocks.set(b.ref,b)
    keep(row,'control')
  }
  for(const row of db.dis_orders) {
    const o=parse(row.body),a=orders.get(row.ref)
    check(a&&o.ref===row.ref&&o.source==='online'&&o.version>=1&&
      (a.active?['held','booked'].includes(o.status):a.o.status==='aufgehoben'&&o.status==='cancelled'),
    'DISPOSITION')
    const s=a.o.s
    check(o.model===codes.get(s.slug)[0]&&o.bom.model===o.model&&o.bom.version===3&&
      (o.slot?day(o.slot.party)===s.date&&day(o.slot.end)===s.endDate:
        o.wish.date===s.date&&o.wish.endDate===s.endDate&&o.pendingPlan),'DISPOSITION_RANGE')
    const offers=s.extras.map(e=>({'safety-set-1':'S1',schallschutz:'noise'})[e])
    check(same(offers.sort(),[...o.bom.offers].sort()),'OFFER')
    const bill=pack(withCurrentBom(catalog),o.bom)
    check(!bill.issues.length,'BOM')
    const need=new Map(bill.lines.map(l=>[l.id,l.qty]))
    need.set('fan',1)
    need.set('bag',1)
    const used=new Set()
    for(const l of o.lines) {
      check(parts.get(l.part)===l.id&&!used.has(l.part)&&Number.isSafeInteger(l.held)&&l.held>0&&
        l.issued===0&&l.cleared===0&&l.returned===0&&l.checked===0,'STOCK_LINK')
      if(l.id==='bag') check(l.part==='bag-'+o.model,'BAG')
      if(l.id==='fan') check(l.part===o.fan,'FAN')
      used.add(l.part)
      need.set(l.id,need.get(l.id)-l.held)
    }
    check([...need.values()].every(n=>n===0),'ALLOCATION')
    if(a.o.disposition) check(a.o.disposition.version===o.version&&a.o.disposition.status===o.status,'ORDER_PROJECTION')
    state.set(o.ref,o)
    owned(row,o.ref,'movement',o)
  }
  for(const [ref,a] of orders) if(a.active) check(state.has(ref),'MISSING_DISPOSITION')
  for(const table of ['business','local_calendar','local_reminders','local_mail']) {
    const projection=['business','local_calendar'].includes(table)
    if(projection) check(db[table].length===state.size,'PROJECTION_COUNT')
    for(const row of db[table]) {
      const o=state.get(row.ref),v=parse(row.body)
      check(o&&v.ref===o.ref,'PROJECTION_REF')
      if(projection) {
        check(row.version===o.version&&v.version===o.version&&v.model===o.model&&v.status===o.status&&
          same(v.slot,o.slot)&&same(v.hold,o.hold)&&same(v.wish,o.wish),'PROJECTION')
        if(table==='business') check(same(v.bom,o.bom)&&same(v.items,o.lines.map(
          ({id,part,held,issued,returned,checked,cleared})=>({id,part,held,issued,returned,checked,cleared}))),'ITEMS')
      } else {
        check(row.id&&(!v.id||v.id===row.id)&&!v.pending&&!v.retry,'LOCAL_EFFECT')
        if(table==='local_reminders') check(o.notices.some(n=>n.id===row.id),'REMINDER')
      }
      owned(row,o.ref,'technical',v)
    }
  }
  for(const row of db.dis_keys) {
    const q=parse(row.request),response=parse(row.response)
    check(q.key===row.id&&q.ref===response.ref,'REPLAY_KEY')
    keys.set(row.id,{row,q,response})
  }
  for(const row of db.dis_log) {
    const q=parse(row.request),after=parse(row.after),before=parse(row.before)
    const entry=keys.get(q.key)
    check(entry&&entry.row.actor===row.actor&&same(q,entry.q)&&q.ref===row.ref&&
      same(before,last.get(row.ref)??null),'AUDIT_CHAIN')
    keys.delete(q.key)
    last.set(row.ref,after)
    if(['block','unblock'].includes(q.action)) {
      check(!orders.has(q.ref),'SHARED_BLOCK')
      for(const value of [row,entry.row,q,after,before,entry.response]) links(value,q.ref)
      keep(row,'control')
      keep(entry.row,'control')
    } else {
      check(state.has(row.ref)&&after.ref===row.ref&&after.version===(before?.version??0)+1&&
        entry.response.version===after.version&&entry.response.status===after.status,'AUDIT_LINK')
      owned(row,row.ref,'technical',[q,before,after])
      owned(entry.row,row.ref,'technical',[q,entry.response])
    }
  }
  check(!keys.size,'ORPHAN_KEY')
  for(const [ref,o] of [...state,...blocks]) check(same(last.get(ref),o),'MISSING_LOG')
  for(const [ref,o] of last) if(o) check(state.has(ref)||blocks.has(ref),'ORPHAN_LOG')
  for(const row of db.web_receipts) {
    const receipt=parse(row.body),a=orders.get(receipt.reference)
    check(a&&state.has(receipt.reference)&&receipt.test===true&&hash(row.id)===a.owner&&digest(row.digest),'RECEIPT')
    owned(row,receipt.reference,'technical',receipt)
  }
  keep(db.hb_gate[0],'control')
}

// Exceptions require an independently attested source row bound to this owner.
const preV2='022f18d1309b5c27e988c5a826084ffdd3e4c4b3'
const beforeRoutes='afd82b3e7cd676a40d8823a0c8284eee547651e3'
function bindings(records,scope,ref,o,owner) {
  const historical=scope.history?.[ref]
  const lock='submission-lock/test/orders/'+owner,route='test/routes/'+owner
  if(historical!==undefined) {
    check(historical?.source===(o.holdVersion===2?beforeRoutes:preV2)&&
      historical.owner===owner&&historical.order===hash(records.get('test/orders/'+owner))&&
      digest(historical.receipt)&&!o.disposition&&!o.review&&
      (o.holdVersion===2||o.status!=='ausstehend'),'SOURCE')
  }
  check(o.holdVersion===2||historical,'SOURCE')
  check((o.lock===undefined||o.lock===owner)&&(o.route===undefined||o.route===owner),'BINDING')
  if(o.holdVersion===2) check(records.has(lock),'LEASE_REQUIRED')
  else check(!records.has(lock)&&o.lock===undefined&&
    records.get('submission-lock/'+o.s.slug)?.body==='{}','LEGACY_LEASE')
  check(historical?!records.has(route)&&o.route===undefined:records.has(route),'ROUTE_REQUIRED')
}

export function confirmed(row,calendar,id) {
  return typeof id==='string'&&id.length>0&&typeof calendar==='string'&&calendar.length>0&&
    same(row,{calendar,id,http:200,status:'cancelled'})
}

export function analyze(db,events,scope) {
  const orders=new Map(),owners=new Map(),payments=new Map(),claims=new Map(),calendar=new Map()
  const records=new Map(db.booking_objects.map(r=>[r.object_key,r]))
  const classes=new Map(),refs=new Map(),holds=new Map()
  const keep=(row,kind)=>classes.set(row,kind)
  function owned(row,ref,kind,value) {
    check(orders.has(ref),'ORPHAN')
    links(row,ref)
    links(value,ref)
    refs.set(row,ref)
    keep(row,kind)
  }
  const read=k=>records.get(k)?.body
  for(const [k,row] of records) {
    if(k.startsWith('test/orders/')) {
      const o=parse(row.body),owner=k.slice(12),ref=o.reference
      check(digest(owner)&&digest(o.digest)&&o.test===true&&typeof ref==='string'&&
        ref.match(refPattern)?.[0]===ref&&ref===ref.toUpperCase(),'NOT_TEST')
      check(codes.has(o.s.slug)&&date(o.s.date)&&date(o.s.endDate)&&o.s.date<=o.s.endDate&&
        Array.isArray(o.s.extras),'ORDER_RANGE')
      check(digest(o.termsHash)&&records.has('terms/'+o.termsHash),'TERMS')
      check(!o.review||['pending','booked','rejected','expired'].includes(o.review.phase)&&
        (!o.review.outbox||Array.isArray(o.review.outbox)),'REVIEW')
      check(!o.outbox?.length&&!o.callbackPending&&(!o.callback||o.callback==='closed')&&
        (!o.mail||o.mail==='done')&&(!o.reminder||o.reminder==='done'),'PENDING_EFFECT')
      check(!o.releasePending&&!o.paymentIssue&&!o.review?.release&&!o.review?.outbox?.length&&
        !o.review?.receipt&&!o.review?.receiptUnconfirmed&&!['paying','approved'].includes(o.review?.phase),'OPEN')
      const active=['reserviert','gebucht'].includes(o.status)
      check(active||['aufgehoben','ausstehend'].includes(o.status),'STATUS')
      unique(orders,ref,{o,owner,active},'DUPLICATE_REFERENCE')
      owners.set(owner,ref)
      owned(row,ref,'movement',o)
      check([undefined,2].includes(o.holdVersion)&&!o.live&&
        (!o.disposition||db.hb_gate&&o.disposition.ref===ref),'VARIANT')
      if(o.payment) {
        const {id,status}=o.payment
        check(typeof id==='string'&&/^tr_[a-zA-Z0-9]+$/.test(id)&&o.paymentDone===true&&o.paymentMethod==='direct'&&
          (status==='paid'?o.status==='gebucht':['failed','expired','canceled'].includes(status)&&o.status==='aufgehoben'),
        'PAYMENT_STATUS')
        unique(payments,id,ref,'SHARED_PAYMENT')
      } else check(!o.paymentMethod||o.paymentMethod==='direct'&&o.status==='ausstehend','METHOD')
    }
    if(k.startsWith('test/holds/')) {
      const h=parse(row.body),slug=k.slice(11)
      check(codes.has(slug)&&h.version===2&&Array.isArray(h.entries)&&Object.keys(h).length===2,'HOLD_VERSION')
      for(const e of h.entries) {
        check(Object.keys(e).sort().join()==='date,endDate,reference','HOLD_FORMAT')
        unique(claims,e.reference,{e,slug},'DUPLICATE_HOLD')
      }
      holds.set(row,h)
      keep(row,'movement')
    }
  }
  for(const [ref,{o,owner,active}] of orders) {
    bindings(records,scope,ref,o,owner)
    const claim=claims.get(ref),marker=read('google-events/'+ref)
    check(o.status!=='aufgehoben'||marker,'DELETION_PROOF')
    check(active?claim?.slug===o.s.slug&&claim.e.date===o.s.date&&claim.e.endDate===o.s.endDate&&marker:
      !claim,'HOLD_LINK')
    if(o.payment) {
      const id=o.payment.id,attempt=read('test/attempt/'+ref)
      check(parse(read('test/mollie/'+id)??'null')===owner&&parse(read('test/checkout/'+owner)??'null')?.id===id&&
        (o.holdVersion===2?attempt&&parse(attempt)===owner&&scope.legacyPayments?.[ref]===undefined:
          !records.has('test/attempt/'+ref)&&scope.legacyPayments?.[ref]===id),'PAYMENT_LINK')
    } else check(!o.paymentDone&&!o.checkoutStartedAt&&o.status!=='gebucht','OPEN_PAYMENT')
    if(o.status==='ausstehend') {
      const proof=scope.conflicts?.[ref]
      check(!marker&&!o.review&&proof?.owner===owner&&proof.digest===o.digest&&proof.status===409&&
        proof.code==='availability'&&proof.direct===(o.paymentMethod==='direct'),'CONFLICT_PROOF')
    }
    if(marker) unique(calendar,marker,ref,'SHARED_EVENT')
  }
  for(const [ref,a] of claims) {
    check(orders.has(ref),'ORPHAN_HOLD')
    for(const [other,b] of claims) if(ref!==other&&a.slug===b.slug)
      check(a.e.endDate<b.e.date||b.e.endDate<a.e.date,'OVERLAP')
  }
  for(const [k,row] of records) {
    if(classes.has(row)) continue
    const {body}=row
    let ref
    if(k.startsWith('terms/')) {
      check(k==='terms/'+hash(body),'TERMS_HASH')
      keep(row,'master')
      continue
    }
    if((k.startsWith('submission-lock/')&&codes.has(k.slice(16)))||k==='test/payment-queue'||k.startsWith('test/calendar-conflicts/')) {
      check(k.startsWith('submission-')?body==='{}':body==='[]'&&
        (k==='test/payment-queue'||codes.has(k.slice('test/calendar-conflicts/'.length))),'PENDING_QUEUE')
      keep(row,'control')
      continue
    }
    if(k.startsWith('submission-lock/test/orders/')) {
      ref=owners.get(k.slice('submission-lock/test/orders/'.length))
      check(body==='{}','LEASE')
    } else if(k.startsWith('test/mollie/')) {
      ref=payments.get(k.slice(12))
      check(owners.get(parse(body))===ref,'PAYMENT_OWNER')
    } else if(k.startsWith('test/attempt/')) {
      ref=k.slice(13)
      check(orders.get(ref)?.o.payment&&owners.get(parse(body))===ref,'ATTEMPT')
    } else if(k.startsWith('test/checkout/')) {
      ref=owners.get(k.slice(14))
      check(payments.get(parse(body).id)===ref,'CHECKOUT')
      links(parse(body),ref)
      check(Object.keys(parse(body)).every(k=>['id','url'].includes(k)),'CHECKOUT_SHAPE')
    } else if(k.startsWith('test/reconcile/')) {
      ref=payments.get(k.slice(15))
      check(body==='{}','RECONCILE')
    } else if(k.startsWith('google-events/')) {
      ref=k.slice(14)
      check(calendar.get(body)===ref,'CALENDAR_MARKER')
    } else if(k.startsWith('test/routes/')) {
      ref=owners.get(k.slice(12))
      check(body===JSON.stringify({kind:'order'}),'ROUTE')
    } else if(k.startsWith('smtp/')||k.startsWith('mail/')) {
      ref=k.slice(5,46)
      check(k[46]==='-'&&/^(eingang|vermieter|bezahlt-kunde|bezahlt-vermieter|absage|einladung-\d+|review-[a-z0-9-]+)$/.test(k.slice(47))&&(k.startsWith('smtp/')?parse(body)==='zum Versand angenommen':
        body==='accepted')&&orders.get(ref)?.o.status!=='ausstehend','DELIVERY')
    } else check(false,'UNKNOWN_OBJECT')
    owned(row,ref,'technical')
  }
  if(db.hb_gate) warehouse(db,orders,owned,keep)
  const actions=new Map(),seen=new Set(),manual=new Set()
  const externalIds=Object.keys(scope.foreign??{})
  check(externalIds.every(id=>events.some(e=>e.id===id&&e.origin==='foreign')),'FOREIGN_PROOF')
  const localIds=new Set([...calendar.keys(),...[...orders.keys()].map(eventKey)])
  const cancelled=id=>scope.gone.includes(id)&&
    scope.cancellations?.some(row=>confirmed(row,scope.calendar,id))
  for(const event of events) {
    check(event.id&&!seen.has(event.id),'DUPLICATE_EVENT')
    seen.add(event.id)
    const ref=event.extendedProperties?.private?.reservation
    if(event.origin==='foreign') {
      const evidence=scope.foreign?.[event.id],email=event.creator?.email
      const raw=JSON.stringify(event).toLowerCase()
      check(evidence?.digest===hash(event)&&digest(evidence.receipt)&&
        event.calendar===scope.calendar&&typeof email==='string'&&email.trim()===email&&email.length>0&&
        email.toLowerCase()!==scope.creator.toLowerCase()&&!event.extendedProperties?.private?.reviewStage&&
        (ref===undefined||typeof ref==='string'&&ref.trim().length>0)&&
        !raw.match(refPattern)&&![...localIds].some(id=>raw.includes(id.toLowerCase()))&&
        ![...owners.keys()].some(owner=>raw.includes(owner)),'FOREIGN_PROOF')
      continue
    }
    if(ref===undefined) {
      check(event.origin==='manual'&&event.creator?.email?.toLowerCase()!==scope.creator.toLowerCase()&&!event.extendedProperties?.private?.reviewStage&&
        !calendar.has(event.id),'UNOWNED_EVENT')
      const previous=[...orders.keys()].find(r=>eventKey(r)===event.id)
      if(previous) {
        const restored=scope.restored?.[previous]
        check(event.origin==='manual'&&restored?.old===event.id&&restored.verified===true&&
          restored.current===read('google-events/'+previous)&&restored.current!==event.id,'UNOWNED_EVENT')
        manual.add(event.id)
      }
      continue
    }
    const a=orders.get(ref)
    links(event,ref)
    check(!event.start?.dateTime&&!event.end?.dateTime,'EVENT_RANGE')
    check(a&&event.origin==='application'&&event.creator?.email===scope.creator&&event.etag&&
      event.status==='confirmed'&&event.visibility==='private'&&event.transparency==='opaque'&&!event.attendees?.length&&!event.recurringEventId&&!event.recurrence&&a.active,'EVENT_OWNER')
    const {s,status}=a.o,original=eventKey(ref)
    const rebound=scope.restored?.[ref]
    check(event.id===original||rebound?.old===original&&rebound.current===event.id&&
      rebound.verified===true,'RESTORE_ID')
    const marker=read('google-events/'+ref)
    check(marker===event.id&&
      event.start.date===s.date&&event.end.date===tomorrow(s.endDate)&&
      event.summary.startsWith('['+codes.get(s.slug)+'] '+(status==='gebucht'?'GEBUCHT':'RESERVIERT')+' ·'),
    'EVENT_MISMATCH')
    unique(actions,ref,{id:event.id,etag:event.etag,ref,proof:hash(event)},'DUPLICATE_EVENT_REFERENCE')
  }
  for(const [ref,a] of orders) {
    const id=read('google-events/'+ref)
    if(a.active) {
      check(actions.has(ref),'MISSING_EVENT')
      if(actions.get(ref).id!==eventKey(ref)) check(cancelled(eventKey(ref))||manual.has(eventKey(ref)),'RESTORE_OLD_ID')
    }
    else if(id) check(id===eventKey(ref)&&cancelled(id)&&!seen.has(id),'DELETION_PROOF')
  }
  return {orders,classes,refs,holds,actions}
}
