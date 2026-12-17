// Offline installer only. Neither the old bucket nor an external transport is
// passed to dispatch. A private in-memory journal exercises the runtime rules.
import {DatabaseSync} from 'node:sqlite'
import {openJournal} from '../lager-journal/journal.mjs'
import {openDispatch} from '../disposition/service.mjs'
import {onlineCommand,models} from '../disposition/booking.mjs'
import {ledger} from '../disposition/ledger.mjs'
import {day} from '../disposition/capacity.mjs'
import {isDeepStrictEqual} from 'node:util'

const decoder=new TextDecoder('utf8',{fatal:true,ignoreBOM:true})
const orderKey=/^test\/orders\/[a-f0-9]{64}$/
const reference=/^TEST-[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}$/i
const validTime=n=>Number.isSafeInteger(n)&&n>0&&Number.isFinite(new Date(n).valueOf())
const json=b=>JSON.parse(decoder.decode(b))
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value
function requireMatch(value,reason) {
  if(!value) throw Error(reason)
}

export function classify(objects,{at,clocks={},conflicts={},legacyPayments={}}) {
  const data=new Map(),orders=new Map(),claims=new Map(),payments=new Set()
  const active=[],cases=[],issues=[]
  const report=(row,kind)=>cases.push({row,kind})
  function inspect(row,fn) {
    try {fn()} catch(e) {
      issues.push({row,reason:e instanceof SyntaxError||e instanceof TypeError?'Format':e.message})
    }
  }
  for(const [i,{object_key,body}] of objects.entries()) inspect(i+1,()=>{
    const key=decoder.decode(object_key)
    requireMatch(key && !key.startsWith('live/'),'Falscher Datenbestand')
    data.set(key,body)
    if(key.startsWith('test/orders/')) {
      const o=json(body)
      requireMatch(orderKey.test(key)&&o?.test===true&&typeof o.reference==='string'&&
        o.reference.startsWith('TEST-')&&reference.test(o.reference),'Bestellschlüssel oder Referenz')
      requireMatch(!orders.has(o.reference),'Doppelte Referenz')
      orders.set(o.reference,{o,row:i+1,owner:key.slice(12)})
    } else if(key.startsWith('test/holds/')) {
      const h=json(body),slug=key.slice(11)
      requireMatch(models.has(slug)&&h?.version===2&&Array.isArray(h.entries),'Belegungsversion oder Modell')
      for(const entry of h.entries) {
        requireMatch(typeof entry.reference==='string'&&reference.test(entry.reference)&&!claims.has(entry.reference),'Doppelte oder ungültige Belegung')
        claims.set(entry.reference,{entry,slug,row:i+1})
      }
      report(i+1,'V2')
    } else if(key.startsWith('test/inquiries/')) throw Error('Anfrage prüfen')
  })
  for(const [ref,{o,row,owner}] of orders) inspect(row,()=>{
    const claim=claims.get(ref),event=data.get('google-events/'+ref)
    requireMatch(!o.releasePending&&!o.paymentIssue&&!o.review?.release&&!o.review?.outbox?.length&&!o.disposition,'Offene Wirkung')
    if(o.payment) {
      const {id}=o.payment
      // 022f18d linked owner <-> checkout but did not yet write attempt/.
      const attempt=data.get('test/attempt/'+ref)
      const legacy=legacyPayments[ref]
      requireMatch(attempt?json(attempt)===owner&&!legacy:
        o.holdVersion===undefined&&legacy?.source==='022f18d'&&legacy.owner===owner&&legacy.id===id,
        'Zahlungsversuch oder Altbeleg fehlt')
      requireMatch(o.paymentMethod==='direct'&&typeof id==='string'&&/^tr_[a-zA-Z0-9]+$/.test(id)&&!payments.has(id)&&o.paymentDone===true&&
        json(data.get('test/mollie/'+id))===owner&&json(data.get('test/checkout/'+owner)).id===id,'Zahlungszuordnung')
      payments.add(id)
    } else requireMatch(!o.checkoutStartedAt&&!o.paymentDone&&!data.has('test/checkout/'+owner)&&
      !data.has('test/attempt/'+ref),'Zahlungsversuch')
    if(event) requireMatch(decoder.decode(event)==='ab'+ref.slice(5).replaceAll('-','').toLowerCase(),'Kalenderbezug')
    if(o.status==='aufgehoben') {
      requireMatch(!claim&&(!o.payment||['expired','failed','canceled'].includes(o.payment.status)),'Freigabe')
      return report(row,o.payment?.status==='expired'?'expired':'history')
    }
    if(o.status==='ausstehend') {
      // A 409 cannot be inferred just from the absence of a hold.
      const collision=[...claims.values()].some(({slug,entry})=>slug===o.s.slug&&
        entry.date<=o.s.endDate&&o.s.date<=entry.endDate)
      requireMatch(collision&&date(o.s.date)&&date(o.s.endDate)&&o.s.date<=o.s.endDate&&
        !claim&&!event&&!o.payment&&[undefined,'direct'].includes(o.paymentMethod)&&o.holdVersion===2&&!o.review&&
        conflicts[ref]?.status===409&&conflicts[ref]?.code==='availability'&&
        conflicts[ref]?.direct===(o.paymentMethod==='direct')&&
        conflicts[ref]?.owner===owner&&conflicts[ref]?.digest===o.digest&&
        /^[a-f0-9]{64}$/.test(o.digest),'Konfliktbeleg fehlt oder Wirkung offen')
      return report(row,'conflict')
    }
    const paid=o.status==='gebucht'
    requireMatch(paid?o.payment?.status==='paid'&&o.paymentMethod==='direct':
      o.status==='reserviert'&&!o.payment&&!o.paymentMethod,'Status oder Zahlung')
    requireMatch(date(o.s.date)&&date(o.s.endDate)&&o.s.date<=o.s.endDate,'Mietzeitraum')
    requireMatch(event&&claim&&claim.slug===o.s.slug&&claim.entry.date===o.s.date&&
      claim.entry.endDate===o.s.endDate&&[undefined,2].includes(o.holdVersion),'V2 oder Kalender fehlt/abweichend')
    requireMatch(validTime(at),'Stichtag')
    const evidence=clocks[ref]
    if(!o.review) requireMatch(evidence?.rule==='D4'&&validTime(evidence.receivedAt)&&
      evidence.receivedAt===evidence.clock?.receivedAt&&evidence.prepareAt===evidence.clock.prepareAt&&
      evidence.extensions===evidence.clock.extensions&&evidence.confirmed===true,
      'Frist ungeklärt: Eingang, Regel, Vorbereitung und Verlängerungen belegen')
    const clock=o.review?.clock??evidence?.clock
    requireMatch((!o.review||o.review.clock&&
      (paid?['paying','booked']:['pending','approved']).includes(o.review.phase))&&
      (!evidence||isDeepStrictEqual(clock,evidence.clock))&&
      validTime(clock?.receivedAt)&&clock.receivedAt<=at&&validTime(clock.dueAt)&&
      clock.dueAt>clock.receivedAt&&validTime(clock.prepareAt)&&
      Number.isSafeInteger(clock.revision)&&clock.revision>=0&&Number.isSafeInteger(clock.extensions)&&
      clock.extensions>=0&&validTime(clock.from)&&clock.from>=clock.receivedAt&&clock.from<=at&&
      typeof clock.personal==='boolean'&&typeof clock.entered==='boolean'&&
      Array.isArray(clock.reminders)&&clock.reminders.every(h=>Number.isFinite(h)&&h>0)&&Array.isArray(clock.sent),'Fristnachweis fehlt oder widersprüchlich')
    if(o.review?.phase==='approved') requireMatch(validTime(o.review.expiresAt)&&
      o.review.expiresAt>at,'Abgelaufene Einladung abgleichen')
    requireMatch(clock.personal||clock.dueAt>at&&clock.prepareAt>at,'Fristfortschreibung offen')
    requireMatch(!o.s.extras.includes('safety-set-2')&&typeof o.digest==='string'&&
      /^[a-f0-9]{64}$/.test(o.digest),'Auswahl oder Auftragskennung')
    const command=onlineCommand({...o,status:'ausstehend'},null,o.wish)
    active.push({command,clock,row,s:o.s})
    report(row,paid?'paid':'reserved')
  })
  for(const [ref,h] of claims) if(!orders.has(ref)) issues.push({row:h.row,reason:'Verwaiste Belegung'})
  for(const [i,{object_key,body}] of objects.entries()) inspect(i+1,()=>{
    const key=decoder.decode(object_key)
    if(key.startsWith('test/orders/')||key.startsWith('test/holds/')||key.startsWith('test/inquiries/')||
      key.startsWith('live/')) return
    if(key.startsWith('submission-lock')) {
      const suffix=key.slice('submission-lock/'.length)
      const legacy=suffix==='mini-zirkus'
      requireMatch(key.startsWith('submission-lock/')&&body.equals(Buffer.from('{}'))&&
        (legacy||orderKey.test(suffix)&&data.has(suffix)),'Unbekannte oder aktive Sperre')
      return report(i+1,legacy?'legacy-slug':'order-lock')
    } else if(key.startsWith('google-events/')) {
      requireMatch(orders.has(key.slice(14)),'Verwaister Kalenderbezug')
    } else if(key.startsWith('test/reconcile/')) {
      requireMatch(payments.has(key.slice(15))&&body.equals(Buffer.from('{}')),'Zahlungssperre')
    } else if(key==='test/payment-queue') {
      const queue=json(body)
      requireMatch(Array.isArray(queue)&&!queue.length,'Zahlungsabgleich offen')
    } else if(key.startsWith('test/mollie/')) {
      requireMatch(payments.has(key.slice(12)),'Verwaiste Zahlung')
    } else if(key.startsWith('test/attempt/')) {
      requireMatch(orders.has(key.slice(13)),'Verwaister Versuch')
    } else if(key.startsWith('test/checkout/')) {
      requireMatch(data.has('test/orders/'+key.slice(14)),'Verwaister Checkout')
    } else if(key.startsWith('test/routes/')) {
      requireMatch(data.has('test/orders/'+key.slice(12))&&json(body).kind==='order','Unklare Route')
    } else if(key.startsWith('test/calendar-conflicts/')) {
      const entries=json(body)
      requireMatch(models.has(key.slice('test/calendar-conflicts/'.length))&&
        Array.isArray(entries)&&!entries.length,'Offener Kalenderkonflikt')
    } else if(key.startsWith('smtp/')||key.startsWith('mail/')) {
      const order=orders.get(key.slice(5,46))?.o
      requireMatch(order&&order.status!=='ausstehend'&&key[46]==='-'&&key.length>47&&
        (key.startsWith('smtp/')?json(body)==='zum Versand angenommen':decoder.decode(body)==='accepted'),
        'Versandbeleg prüfen')
    } else requireMatch(key.startsWith('terms/'),'Unbekannter Marker')
    report(i+1,key.startsWith('terms/')?'archive':'linked')
  })
  return {active,cases,issues}
}

export function stage(active,{stock=[],at},tables) {
  const actor='migration24'
  requireMatch(Array.isArray(stock),'Anfangsbestand prüfen')
  if(!active.length&&!stock.length) return new Map()
  requireMatch(validTime(at)&&stock.length&&stock.every(e=>['article','in','inspect'].includes(e.kind)&&
    e.date<=day(at)),'Freigegebener Anfangsbestand fehlt oder ungültig')
  const db=new DatabaseSync(':memory:')
  try {
    const journal=openJournal(db,{[actor]:['catalog','stock','inspection']})
    journal.batch(actor,stock,false,()=>true)
    const dispatch=openDispatch(db,{actor,now:()=>at})
    const project=ledger(db)
    db.exec('BEGIN')
    // Only the existing local ledger sees these disposable mirrors. They
    // are excluded from the insert list, along with all booking_objects.
    const mirror=db.prepare("INSERT OR IGNORE INTO booking_objects VALUES (?,?,'shadow')")
    for(const {command,clock,row,s} of active) {
      const reference=command.ref
      mirror.run('test/orders/'+reference,JSON.stringify({reference,s}))
      mirror.run('test/holds/'+s.slug,JSON.stringify({version:2,entries:[]}))
      mirror.run('dev/calendar/'+reference,JSON.stringify({start:{},end:{},summary:''}))
      const o=dispatch.run({...command,r02:true,source:'online',workerClock:clock})
      requireMatch(!o.conflict&&!o.missingFan&&!o.mat?.missing,'Engpass bei Zeile '+row)
      // No new clock, dispatch of old reminders or simulated customer receipt.
      requireMatch(isDeepStrictEqual(o.clock,clock),'Friständerung bei Zeile '+row)
      project({...o,notices:[]},'online')
    }
    const result=new Map()
    for(const name of tables) {
      if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name)) continue
      const rows=db.prepare('SELECT * FROM '+name+' ORDER BY 1,2').all()
      if(name==='events') for(const r of rows) r.recorded=new Date(at).toISOString()
      if(rows.length) result.set(name,rows)
    }
    return result
  } finally {db.close()}
}
