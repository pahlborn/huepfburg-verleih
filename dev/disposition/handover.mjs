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

// MS2 uses the existing reservation positions. Never resolve a display label.
export const miniKit=o=>o.model==='M' && o.kit && o.lines.length===3 &&
  o.lines.every(l=>l.held===1) && new Set(o.lines.map(l=>l.part)).size===3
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

function undo(db,journal,o,l,c,now,actor,orders) {
  const {step}=c
  const last=l.cleared?'release':l.checked||l.failed?'check':l.returned?'return':
    l.issued?'issue':o.packComplete?'finishPack':l.packed?'pack':null
  guard(last===step,'Nur den letzten Schritt zurücknehmen.')
  if(step==='release') {
    const piece=journal.snapshot(day(now),false).scenario.stock[l.id]?.find(p=>p.id===l.part)
    guard(piece?.qty===1 && Number.isSafeInteger(l.releaseSeq),'Bestand oder Freigabenachweis fehlt.')
    const later=db.prepare('SELECT body FROM events WHERE seq>? ORDER BY seq').all(l.releaseSeq)
    guard(!later.some(r=>{
      const e=JSON.parse(r.body)
      return e.articleId===l.id && (!e.part||e.part===l.part)
    }) && !db.prepare('SELECT 1 FROM lag_stock WHERE part=? AND on_day>? AND qty=0 LIMIT 1').get(l.part,day(now)),
      'Spätere Lageränderung zuerst prüfen.')
    guard(!orders.some(other=>other.ref!==o.ref && other.status!=='cancelled' &&
      other.lines.some(x=>x.part===l.part) && interval(other).from>=o.slot.pack),
      'Folgebelegung zuerst klären.')
    l.cleared=0
    delete l.releaseSeq
  } else if(step==='check') {
    l.checked=0
    l.failed=false
    delete l.failedAt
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
    l.returned=0
    delete l.returnedAt
  } else if(step==='issue') {
    l.issued=0
    delete l.issuedAt
  } else if(step==='pack') {
    l.packed=false
    delete l.packedAt
    delete l.packedBy
  }
}

export function materialStep(db,journal,o,c,now,actor,orders,view) {
  const {action,positionIds:ids}=c
  const correcting=action==='correct'
  const step=correcting?c.step:action
  guard(miniKit(o) && o.status==='booked' && o.slot && !o.pendingPlan,'Geplante Mini-Zirkus-Buchung erforderlich.')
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
    guard(!orders.some(other=>other.ref!==o.ref && other.status!=='cancelled' &&
      other.lines.some(x=>((x.packed&&!x.issued)||x.issued>x.cleared||
        (interval(other).from<o.slot.pack && !x.cleared && interval(other).to>now)) &&
        o.lines.some(l=>l.part===x.part))),'Stück ist noch gebunden.')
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
      handover(o,{...c,items:selected.map(l=>({part:l.part,qty:1}))},now,journal,actor,view.lines.some(l=>l.canIssue))
    }
  } else {
    if(step==='check') {
      check(text(c.reason) && [c.clean,c.dry,c.passed].every(v=>typeof v==='boolean'),
        'Reinigung, Trocknung und Prüfergebnis dokumentieren.')
      guard(selected.every(l=>l.returned && !l.checked && !l.failed),'Zuerst zurücknehmen oder Prüfung korrigieren.')
      if(!c.passed) for(const l of selected) Object.assign(l,{failed:true,failedAt:now})
      else guard(c.clean && c.dry,'Nur sauber und trocken freigeben.')
    }
    if(step!=='check'||c.passed)
      handover(o,{...c,items:selected.map(l=>({part:l.part,qty:1}))},now,journal,actor,false)
  }
  if(action==='release') for(const l of selected) l.releaseSeq=journal.version()
  for(const l of selected) Object.assign(l,{materialAt:now,materialActor:actor})
}
