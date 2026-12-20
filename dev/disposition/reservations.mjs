import {readValues} from '../lager-journal/values.mjs'
import {links} from '../lager-journal/links.mjs'
import {day,active,interval,requireThat as check} from './capacity.mjs'

export function orders(db) {
  const lines=db.prepare('SELECT * FROM lag_line ORDER BY idx').all()
  const records=db.prepare('SELECT o.ref,o.body,r.model,r.start_ms,r.end_ms,r.enabled FROM dis_orders o LEFT JOIN lag_reservation r ON r.ref=o.ref ORDER BY o.ref').all()
  return records.map(r=>{
    const o=JSON.parse(r.body)
    check(r.model===o.model&&r.ref===o.ref&&!!r.enabled===active(o)&&interval(o).from===r.start_ms&&interval(o).to===r.end_ms,
      'Reservierungsstand prüfen.','STORAGE')
    o.lines=lines.filter(l=>l.ref===r.ref).map(l=>({id:l.article,part:l.part,unit:'Stück',held:l.held,
      ...l.packed_ms!=null&&{packed:true},...l.failed_ms!=null&&{failed:true},
      ...l.packed_ms!=null&&{packedAt:l.packed_ms,packedBy:l.packed_by},
      ...l.failed_ms!=null&&{failedAt:l.failed_ms},
      ...l.material_ms!=null&&{materialAt:l.material_ms,materialActor:l.material_actor},
      ...l.release_seq!=null&&{releaseSeq:l.release_seq},
      ...l.usage_id!=null&&{usageId:l.usage_id},
      issued:l.issued,returned:l.returned,checked:l.checked,cleared:l.cleared,
      ...l.issued_ms!=null&&{issuedAt:l.issued_ms},...l.returned_ms!=null&&{returnedAt:l.returned_ms}}))
    return o
  })
}

export function storeOrder(db,{lines,...o}) {
  const {ref,model}=o
  const {from,to}=interval(o)
  const values=[model,3,from,to,Number(active(o))]
  if(db.prepare('SELECT 1 FROM dis_orders WHERE ref=?').get(ref)) {
    db.prepare('UPDATE dis_orders SET body=? WHERE ref=?').run(JSON.stringify(o),ref)
    db.prepare('DELETE FROM lag_line WHERE ref=?').run(ref)
    db.prepare('UPDATE lag_reservation SET model=?,rev=?,start_ms=?,end_ms=?,enabled=? WHERE ref=?').run(...values,ref)
  } else {
    db.prepare('INSERT INTO dis_orders VALUES (?,?)').run(ref,JSON.stringify(o))
    db.prepare('INSERT INTO lag_reservation VALUES (?,?,?,?,?,?)').run(ref,...values)
  }
  lines.forEach((l,i)=>db.prepare('INSERT INTO lag_line VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(ref,l.part,l.id,i,l.held,l.issued,l.returned,l.checked,l.cleared,l.issuedAt??null,l.returnedAt??null,
      l.packedAt??null,l.packedBy??null,l.failedAt??null,l.materialAt??null,l.materialActor??null,l.usageId??null,l.releaseSeq??null))
}

function reservationCase(o,extended) {
  if(extended){
    const w=o.wish,days=w&&(Date.parse(w.endDate)-Date.parse(w.date))/86400000
    return o.source==='online'&&o.status==='held'&&['M','P','C'].includes(o.model)&&
      o.surface==='rasen'&&[0,1].includes(days)&&o.kit&&o.bom?.offers?.every(k=>k==='S1')&&
      o.lines.every(l=>Number.isSafeInteger(l.held)&&l.held>0)
  }
  const w=o.wish
  return o.source==='online' && o.status==='held' && o.model==='M' &&
    o.surface==='rasen' && w?.delivery===false && !!w.date && w.date===w.endDate &&
    o.kit && o.bom?.offers?.length===0 && o.lines.length===3 && o.lines.every(l=>l.held===1)
}

const cents=n=>Number.isSafeInteger(n)&&n>=0?n:null
function customer(v,delivery) {
  const fields=['firstName','lastName','deliveryStreet','addressPostal','deliveryCity','phone','email','notes']
  if(delivery&&v.otherDelivery)fields.push('venueStreet','venuePostal','venueCity')
  if(v.business===true) fields.push('company')
  if(v.otherRecipient===true || v.separateBilling===true) fields.push('recipient')
  if(v.separateBilling===true) fields.push('street','postalCode','city','billingEmail','billingPhone')
  return {business:typeof v.business==='boolean'?v.business:null,
    ...Object.fromEntries(fields.map(k=>[k,typeof v[k]==='string'?v[k].trim()||null:null]))}
}

// Called only for an authorized single read inside the desk transaction.
// Use the existing dialect mapping, without the booking writer's FOR UPDATE.
export function reservationDetail(db,o,extended=false) {
  if(!reservationCase(o,extended)) return null
  const rows=db.prepare("SELECT object_key,body FROM booking_objects WHERE object_key GLOB 'test/orders/*' AND json_extract(body,'$.reference')=?").all(o.ref)
  check(rows.length===1,'Onlineauftrag nicht eindeutig.','STORAGE')
  const booking=JSON.parse(rows[0].body)
  check(booking.test===true && booking.reference===o.ref,'Onlineauftrag prüfen.','STORAGE')
  const {s,v,price}=booking
  if(booking.paymentMethod==='direct' || booking.status!=='reserviert' ||
    s?.slug!==({M:'mini-zirkus',P:'partyburg',C:'clown-standard'})[o.model] ||
    s.fulfilment!==(o.wish.delivery?'delivery':'pickup') || s.date!==o.wish.date ||
    s.endDate!==o.wish.endDate || !Array.isArray(s.extras) || v?.surface!=='rasen'||
    JSON.stringify(s.extras)!==JSON.stringify(o.bom.offers.length?['safety-set-1']:[]))return null

  // Resolve exactly the frozen parts, never substitute another available item.
  const asOf=day(interval(o).from)
  const {roles}=links(db,asOf)
  const {articles,parts}=readValues(db,asOf)
  const required=[o.model,'bag','fan',...o.bom.offers.length?['mat','vest','wind']:[]]
  if(required.some(k=>!o.lines.some(l=>l.id===roles[k])))return null
  const lines=o.lines.map(line=>{
    const {id,part,positionId,held}=line
    const article=articles.find(a=>a.id===id)
    const piece=parts.find(p=>p.articleId===id && p.id===part)
    if(extended&&(!article||!required.some(k=>roles[k]===id)||article.mode==='single'&&(!piece||held!==1)))return null
    return {id,part,positionId,held,name:article?.name??null,number:article?.number??null,
      inventory:piece?.inventory??null}
  })
  if(lines.includes(null) || new Set(lines.map(l=>l.part)).size!==lines.length) return null
  return {ref:o.ref,version:o.version,receivedAt:o.originalClock?.receivedAt??o.clock.receivedAt,
    dueAt:o.dueAt,wish:o.wish,slot:o.slot,surface:o.surface,conflict:o.conflict,
    ...extended&&{model:o.model,price:{days:price.days,lines:price.lines.map(({label,cents})=>({label,cents}))}},
    customer:customer(v,o.wish.delivery),rent:cents(price?.totalCents),deposit:cents(price?.depositCents),lines}
}
