import {validateSlot} from './time.mjs'
import {interval,day,positive,requireThat as check,text} from './capacity.mjs'

const rest={
  issue:l=>l.held-l.issued,
  return:l=>l.issued-l.returned,
  check:l=>l.returned-l.checked,
  release:l=>l.checked-l.cleared
}

export function handover(o,c,now,journal,actor,available) {
  check(o.status==='booked','Bitte zuerst die Buchung bestätigen.')
  if (c.action==='issue') {
    check(now>=o.slot.start && now<o.slot.end,'Ausgabe außerhalb der vereinbarten Zeit.')
    check(available,'Material gesperrt oder nicht durchgehend verfügbar.','CONFLICT')
  }
  if (c.action==='check') check(text(c.reason),'Bitte Reinigung, Trocknung und Kontrolle dokumentieren.')
  const limit=rest[c.action]
  const items=c.all===true ? o.lines.filter(limit).map(l=>({part:l.part,qty:limit(l)})) : c.items
  check(Array.isArray(items) && items.length && !(c.all===true && c.items!==undefined),
    'Bitte alle offenen Positionen oder einzelne Mengen wählen.')
  const selected=new Set()
  const stock=journal.snapshot(day(now))
  for (const {part,qty} of items) {
    const l=o.lines.find(l=>l.part===part)
    check(l && !selected.has(part) && positive(qty) && qty<=limit(l),'Bitte jede Position nur einmal wählen und höchstens die offene Menge eintragen.')
    selected.add(part)
    if (c.action==='issue') {
      l.issued+=qty
      l.issuedAt=now
    } else if (c.action==='return') {
      check(now>=l.issuedAt,'Die Rückgabe liegt vor der Ausgabe.')
      l.returned+=qty
      l.returnedAt=now
      const a=stock.catalog.articles.find(a=>a.id===l.id)
      if (a?.mode==='single' && a.inspection?.uses) {
        const p=stock.scenario.stock[l.id].find(p=>p.id===part)
        const start=day(l.issuedAt),end=day(now)
        const n=a.inspection.count==='day'?1+(Date.parse(end)-Date.parse(start))/86400000:1
        const counter={previous:p.uses??null,previousCheck:!!p.needsCheck,last:p.last??null,
          after:(p.uses??0)+n,needsCheck:!!p.needsCheck||!!(p.last&&start<p.last)}
        l.usageId=JSON.stringify(['dis',c.key,part])
        journal.write(actor,{id:l.usageId,kind:'hireUse',articleId:l.id,part,start,end,date:end,issued:true,counter})
      }
    } else {
      const p=stock.scenario.stock[l.id]?.find(p=>p.id===part)
      check(now>=l.returnedAt && p?.state==='ready' && ['Geprüft','Prüffrei'].includes(p.checkStatus),
        'Zustand und erforderliche Freigabeprüfung klären.')
      if (c.action==='check') l.checked+=qty
      else l.cleared+=qty
    }
  }
}

export function presentLine(l,canIssue) {
  const outside=rest.return(l)
  return {...l,outside,toIssue:rest.issue(l),toReturn:outside,toCheck:rest.check(l),toRelease:rest.release(l),
    canIssue:canIssue && rest.issue(l)>0}
}

// Route by booking, never by the apparent completeness of a client or storage row.
export const usesPackList=o=>o.kit || o.r02 || o.source==='online' || o.lines.some(l=>l.packed)

function verifyAssignment(db,o,catalog,journal) {
  guard(o.status==='booked' && o.slot && !o.pendingPlan && o.kit && !o.missingFan &&
    (!o.safety || o.safety.verified),'Geplante Buchung mit vollständiger Ausstattung erforderlich.')
  validateSlot(o.slot)
  const {components,roles,equipment}=catalog
  const offers=o.bom?.offers
  guard(o.bom?.model===o.model && o.bom.version===3 && Array.isArray(offers) &&
    new Set(offers).size===offers.length && offers.every(x=>x==='S1'||x==='noise') &&
    offers.includes('S1')===(o.mats!=null) && offers.includes('noise')===!!o.noise,
    'Gebuchte Ausstattung stimmt nicht mit der Stückliste überein.')
  const required=new Map()
  for(const row of components) {
    if(row.model!==o.model || (row.offer && !offers.includes(row.offer)))continue
    const id=roles[row.purpose]
    guard(id && !required.has(id),'Artikelzuordnung ist unvollständig.')
    let qty=row.qty
    if(row.purpose==='mat') {
      guard(o.need===qty && o.mats===qty-(o.own?.verified?o.own.qty:0),'Mattenmenge prüfen.')
      qty=o.mats
    }
    required.set(id,qty)
  }
  const {scenario,catalog:stock}=journal.snapshot(day(o.slot.pack),false)
  const parts=new Set()
  for(const l of o.lines) {
    const article=stock.articles.find(a=>a.id===l.id)
    guard(positive(l.held) && required.get(l.id)>=l.held && !parts.has(l.part) &&
      (l.cleared===l.held || scenario.stock[l.id]?.some(p=>p.id===l.part)) &&
      (article?.mode==='bulk'||l.held===1),
      'Fremde, doppelte oder überzählige Materialposition.')
    if(l.id===roles.bag||l.id===roles.fan) {
      const role=l.id===roles.bag?'bag':'fan'
      guard(equipment.some(e=>e.model===o.model && e.part===l.part && e.purpose===role) &&
        (role!=='fan'||o.fan===l.part),'Tasche oder Gebläse passt nicht zur Buchung.')
    }
    parts.add(l.part)
    required.set(l.id,required.get(l.id)-l.held)
  }
  guard(required.size>=3 && [...required.values()].every(n=>n===0),'Unvollständige Packliste.')
  // The committed version fixes even interchangeable lots and their individual quantities.
  const row=db.prepare('SELECT `after` AS saved FROM dis_log WHERE ref=? ORDER BY seq DESC LIMIT 1').get(o.ref)
  const saved=row && JSON.parse(row.saved)
  const identity=order=>JSON.stringify(order.lines.map(l=>[l.id,l.part,l.held,l.issued,l.returned,l.checked,l.cleared,l.packedAt,l.failedAt]))
  guard(saved?.model===o.model && saved.version===o.version && saved.status===o.status && saved.ref===o.ref &&
    !!saved.packComplete===!!o.packComplete && identity(saved)===identity(o),
    'Zuordnung oder Materialstand weicht vom letzten Beleg ab.')
}

// Quantities held by different bookings may share a lot, never the same units.
// Include earlier reservations up to pack time without summing disjoint intervals.
function checkCustody(o,orders,stock,now) {
  for(const l of o.lines) {
    const piece=stock[l.id]?.find(p=>p.id===l.part)
    const claims=[]
    for(const other of orders) {
      if(other.ref===o.ref || other.status==='cancelled')continue
      const x=other.lines.find(x=>x.part===l.part)
      if(!x)continue
      const {from,to}=interval(other)
      if(x.issued>x.cleared || x.packed&&!x.issued)
        claims.push({from:now,to:Infinity,qty:x.issued?x.issued-x.cleared:x.held})
      else if(from<o.slot.pack && now<to && !x.issued)
        claims.push({from:Math.max(now,from),to,qty:x.held})
    }
    for(const at of [now,...claims.map(x=>x.from)]) {
      const taken=claims.reduce((n,x)=>n+(x.from<=at && at<x.to?x.qty:0),0)
      guard(piece && piece.qty>=l.held+taken,'Material ist noch gebunden.')
    }
  }
}

export const position=(o,l)=>JSON.stringify([o.ref,l.part])
const guard=(ok,message)=>check(ok,message,'CONFLICT')

function settled(db,o) {
  if(o.source!=='online') return
  const rows=db.prepare("SELECT object_key,body FROM booking_objects WHERE object_key GLOB 'test/orders/*' AND json_extract(body,'$.reference')=?").all(o.ref)
  guard(rows.length===1,'Buchung nicht eindeutig.')
  const b=JSON.parse(rows[0].body)
  guard(b.test===true && b.reference===o.ref && b.status==='gebucht' &&
    !b.dispatchEffects?.length && !b.paymentIssue && !b.releasePending && !b.review?.release &&
    (!(b.paymentMethod==='direct'||b.checkoutStartedAt) || b.paymentDone===true),
    'Buchungsergebnis zuerst abgleichen.')
}

// Match the last *effective* batch for this position. A later return or check can
// follow a partial release, so the largest nonzero counter is not the last step.
export function lastBatch(db,o,l) {
  const rows=db.prepare('SELECT request,`before` AS prior,`after` AS saved FROM dis_log WHERE ref=? ORDER BY seq DESC').all(o.ref)
  let undone=0
  for(const r of rows) {
    const c=JSON.parse(r.request)
    if(!c.positionIds?.includes(position(o,l)))continue
    if(c.action==='correct'){undone++;continue}
    if(!['return','check','release'].includes(c.action))continue
    if(undone){undone--;continue}
    const after=JSON.parse(r.saved).lines.find(x=>x.part===l.part)
    const before=JSON.parse(r.prior).lines.find(x=>x.part===l.part)
    guard(before && after && after.returned===l.returned && after.checked===l.checked &&
      after.cleared===l.cleared && !!after.failed===!!l.failed,'Letzte Teilmenge prüfen.')
    return {step:c.action,before}
  }
}

function undo(db,journal,o,l,c,now,actor,orders) {
  const {step}=c
  const batch=l.returned?lastBatch(db,o,l):null
  const last=l.returned?batch?.step:l.issued?'issue':o.packComplete?'finishPack':l.packed?'pack':null
  guard(last===step,'Nur den letzten Schritt zurücknehmen.')
  if(step==='release') {
    const piece=journal.snapshot(day(now),false).scenario.stock[l.id]?.find(p=>p.id===l.part)
    guard(piece?.qty>=l.held && Number.isSafeInteger(l.releaseSeq),'Bestand oder Freigabenachweis fehlt.')
    const later=db.prepare('SELECT body FROM events WHERE seq>? ORDER BY seq').all(l.releaseSeq)
    guard(!later.some(r=>{
      const e=JSON.parse(r.body)
      return e.articleId===l.id && (!e.part||e.part===l.part)
    }) && !db.prepare('SELECT 1 FROM lag_stock WHERE part=? AND on_day>? AND qty=0 LIMIT 1').get(l.part,day(now)),
      'Spätere Lageränderung zuerst prüfen.')
    const concurrent=orders.filter(other=>other.ref!==o.ref && other.status!=='cancelled' &&
      other.lines.some(x=>x.part===l.part) && interval(other).from>=o.slot.pack)
    // An overlapping share was reserved from the same lot independently.
    // Later hires may already rely on this release and remain protected.
    guard(!concurrent.some(other=>interval(other).from>=o.slot.ready) &&
      concurrent.reduce((n,other)=>n+other.lines.find(x=>x.part===l.part).held,l.held)<=piece.qty,
      'Folgebelegung zuerst klären.')
    const before=batch.before
    l.cleared=before.cleared
    l.releaseSeq=before.releaseSeq
  } else if(step==='check') {
    l.checked=batch.before.checked
    l.failed=!!batch.before.failed
    l.failedAt=batch.before.failedAt
  } else if(step==='return') {
    if(l.usageId) {
      const row=db.prepare('SELECT seq,body FROM events WHERE id=?').get(l.usageId)
      guard(row,'Nutzungsnachweis fehlt.')
      const use=JSON.parse(row.body)
      const later=db.prepare('SELECT body FROM events WHERE seq>? ORDER BY seq').all(row.seq)
      guard(use.kind==='hireUse' && use.part===l.part && use.articleId===l.id &&
        !later.some(r=>{
          const e=JSON.parse(r.body)
          return e.articleId===l.id && (!e.part||e.part===l.part)
        }),'Spätere Lageränderung zuerst prüfen.')
      journal.write(actor,{id:JSON.stringify(['undoHire',c.key,l.part]),kind:'undoHire',
        articleId:l.id,part:l.part,date:day(now),original:l.usageId,...use.counter})
      delete l.usageId
    }
    const before=batch.before
    l.returned=before.returned
    l.returnedAt=before.returnedAt
  } else if(step==='issue') {
    l.issued=0
    delete l.issuedAt
  } else if(step==='pack') {
    l.packed=false
    delete l.packedAt
    delete l.packedBy
  }
}

export function materialStep(db,journal,o,c,now,actor,orders,view,catalog) {
  const {action,positionIds:ids}=c
  const correcting=action==='correct'
  const step=correcting?c.step:action
  verifyAssignment(db,o,catalog,journal)
  if(c.qty!==undefined) check(!correcting && ['return','check','release'].includes(step) &&
    Array.isArray(ids) && ids.length===1 && positive(c.qty),'Genau eine Position und eine positive ganze Menge wählen.')
  check(c.items===undefined && c.all===undefined,'Nur stabile Positions-IDs verwenden.')
  if(correcting) check(c.confirmed===true && text(c.reason),'Korrektur bestätigen und begründen.')
  let selected=o.lines
  if(step==='finishPack') check(ids===undefined,'Packabschluss gilt für die gesamte Liste.')
  else {
    check(Array.isArray(ids) && ids.length && new Set(ids).size===ids.length &&
      (!(correcting||step==='pack') || ids.length===1),'Positionen eindeutig auswählen.')
    selected=ids.map(id=>o.lines.find(l=>position(o,l)===id))
    check(selected.every(Boolean),'Fremde Position.')
  }
  if(correcting) {
    guard(selected.every(l=>l.packed && l.packedBy && Number.isSafeInteger(l.packedAt)),
      'Kein korrigierbarer MS2-Packnachweis.')
    for(const l of selected) undo(db,journal,o,l,c,now,actor,orders)
    if(step==='finishPack') o.packComplete=false
  } else if(step==='pack'||step==='finishPack'||step==='issue') {
    settled(db,o)
    guard(!view.conflict && now<o.slot.end,'Material oder Termin gesperrt.')
    checkCustody(o,orders,journal.snapshot(day(now),false).scenario.stock,now)
    if(step==='pack') {
      const [l]=selected
      guard(!o.packComplete && !l.packed && !l.issued,'Position bereits gepackt.')
      Object.assign(l,{packed:true,packedAt:now,packedBy:actor})
    } else if(step==='finishPack') {
      guard(!o.packComplete && o.lines.every(l=>l.packed&&!l.issued),'Packliste unvollständig oder abgeschlossen.')
      o.packComplete=true
    } else {
      guard(o.packComplete && o.lines.every(l=>l.packed) &&
        selected.length===o.lines.filter(l=>!l.issued).length && selected.every(l=>!l.issued),
        'Alle offenen Positionen der abgeschlossenen Packliste wählen.')
      handover(o,{...c,items:selected.map(l=>({part:l.part,qty:l.held}))},now,journal,actor,selected.every(l=>view.lines.find(x=>x.part===l.part)?.canIssue))
    }
  } else {
    if(step==='release') guard(selected.every(l=>!l.failed),'Beanstandung zuerst klären.')
    if(step==='check') {
      check(text(c.reason) && [c.clean,c.dry,c.passed].every(v=>typeof v==='boolean'),
        'Reinigung, Trocknung und Prüfergebnis dokumentieren.')
      guard(selected.every(l=>rest.check(l)>0 && !l.failed && (c.qty===undefined || c.qty<=rest.check(l))),'Zuerst zurücknehmen oder Prüfung korrigieren.')
      if(!c.passed) {
        guard(selected.every(l=>c.qty===undefined || c.qty===rest.check(l)),'Beanstandung für die offene Prüfmenge bestätigen.')
        for(const l of selected) Object.assign(l,{failed:true,failedAt:now})
      }
      else guard(c.clean && c.dry,'Nur sauber und trocken freigeben.')
    }
    if(step!=='check'||c.passed)
      handover(o,{...c,items:selected.map(l=>({part:l.part,qty:c.qty??rest[step](l)}))},now,journal,actor,false)
  }
  if(action==='release') for(const l of selected) l.releaseSeq=journal.version()
  for(const l of selected) Object.assign(l,{materialAt:now,materialActor:actor})
}
