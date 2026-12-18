import {active,interval,requireThat as check} from './capacity.mjs'

export function orders(db) {
  const lines=db.prepare('SELECT * FROM lag_line ORDER BY idx').all()
  const records=db.prepare('SELECT o.ref,o.body,r.model,r.start_ms,r.end_ms,r.enabled FROM dis_orders o LEFT JOIN lag_reservation r ON r.ref=o.ref ORDER BY o.ref').all()
  return records.map(r=>{
    const o=JSON.parse(r.body)
    check(r.model===o.model&&r.ref===o.ref&&!!r.enabled===active(o)&&interval(o).from===r.start_ms&&interval(o).to===r.end_ms,
      'Reservierungsstand prüfen.','STORAGE')
    o.lines=lines.filter(l=>l.ref===r.ref).map(l=>({id:l.article,part:l.part,unit:'Stück',held:l.held,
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
  lines.forEach((l,i)=>db.prepare('INSERT INTO lag_line VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(ref,l.part,l.id,i,l.held,l.issued,l.returned,l.checked,l.cleared,l.issuedAt??null,l.returnedAt??null))
}
