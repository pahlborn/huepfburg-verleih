import {check} from './inspection.mjs'

export function link(db,e,a) {
  const role=e.fields?.bookingRole
  if(role!==undefined && ['edit','article'].includes(e.kind)) {
    const current=db.prepare('SELECT purpose FROM lag_assignment WHERE article=?').get(a.id)?.purpose
    if((current??'')!==role) {
      check(!db.prepare('SELECT 1 FROM lag_line l JOIN lag_reservation r ON l.ref=r.ref WHERE l.article=? AND r.enabled=1 LIMIT 1').get(a.id),
        'Zuordnung ist in einer Buchung gebunden.')
      check(!db.prepare('SELECT 1 FROM lag_equipment WHERE article=?').get(a.id),'Zuerst die Zuordnung der Einzelstücke lösen.')
      if(current) db.prepare('DELETE FROM lag_assignment WHERE article=?').run(a.id)
      if(role!=='') {
        check(typeof role==='string' && db.prepare('SELECT 1 FROM lag_role WHERE purpose=?').get(role),'Buchungsrolle prüfen.')
        check(!db.prepare('SELECT 1 FROM lag_assignment WHERE purpose=?').get(role),'Buchungsrolle bereits vergeben.')
        db.prepare('INSERT INTO lag_assignment VALUES (?,?)').run(role,a.id)
      }
    }
  }
  const purpose=db.prepare('SELECT purpose FROM lag_assignment WHERE article=?').get(a.id)?.purpose
  if(purpose) check(a.mode===(['mat','vest','noise'].includes(purpose)?'bulk':'single'),'Bestandsführung passt nicht zur Buchungsrolle.')
  if(e.equipment===undefined) return
  check(['in','inventory','correction'].includes(e.kind)&&Array.isArray(e.equipment)&&['bag','fan'].includes(purpose),
    'Zuordnung erfordert Tasche oder Gebläse.')
  check(!db.prepare('SELECT 1 FROM lag_line l JOIN lag_reservation r ON l.ref=r.ref WHERE l.part=? AND r.enabled=1 LIMIT 1').get(e.part),
    'Einzelstück ist gebunden.')
  db.prepare('DELETE FROM lag_equipment WHERE article=? AND part=?').run(a.id,e.part)
  for(const key of e.equipment) {
    check(typeof key==='string' && (purpose==='bag'?/^[MPC]-bag$/:/^(?:[MPC]-fan|[PC]-spare)$/).test(key),'Modell und Funktion prüfen.')
    const [model,slot]=key.split('-')
    check(!db.prepare('SELECT 1 FROM lag_equipment WHERE model=? AND slot_id=?').get(model,slot),'Einzelstück für diese Funktion bereits zugeordnet.')
    db.prepare('INSERT INTO lag_equipment VALUES (?,3,?,?,?,?)').run(model,slot,purpose,a.id,e.part)
  }
}

export function links(db) {
  const roles=Object.fromEntries(db.prepare('SELECT * FROM lag_assignment').all().map(r=>[r.purpose,r.article]))
  const equipment=db.prepare('SELECT * FROM lag_equipment WHERE rev=3').all()
  const components=db.prepare('SELECT * FROM lag_component WHERE rev=3').all()
  return {roles,equipment,components}
}

export function attach(db,s,catalog) {
  const {roles,equipment,components}=links(db)
  for(const [role,id] of Object.entries(roles)) {
    const a=s.articles.find(x=>x.id===id)
    if(a) a.bookingRole=role
  }
  for(const p of s.parts) {
    const keys=equipment.filter(r=>r.part===p.id).map(r=>r.model+'-'+r.slot_id)
    if(keys.length) p.equipment=keys
  }
  const item=r=>({id:roles[r.purpose]??'Zuordnung fehlt · '+r.purpose,qty:r.qty,purpose:r.purpose})
  const models=components.filter(r=>r.purpose===r.model).map(r=>({
    id:r.model,version:r.rev,items:[item(r)],offers:{S1:1,noise:1},
    quantities:{entrance:components.find(x=>x.model===r.model&&x.purpose==='mat')?.qty}
  }))
  const offers=['S1','noise'].map(id=>({id,version:1,name:id==='S1'?'Safety-Set 1':'Schallschutz',
    items:components.filter(r=>r.model==='M'&&r.offer===id).map(r=>r.purpose==='mat'?{...item(r),quantityKey:'entrance'}:item(r))}))
  return {...catalog,models:[...models,...catalog.models.filter(m=>m.version!==3)],
    offers:[...offers,...catalog.offers.filter(o=>!['S1','noise'].includes(o.id))],roles,equipment}
}
