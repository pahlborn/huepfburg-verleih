import {definitions} from './schema.mjs'
import {midnight} from '../lager/berlin.mjs'
import {check} from './inspection.mjs'

function boundary(db,day) {
  return db.prepare('SELECT MAX(on_day) AS d FROM lag_links WHERE on_day<=?').get(day).d
}

export function link(db,e,a) {
  const d=e.date
  const previous=boundary(db,d)
  const {roles,equipment}=links(db,d)
  const role=Object.keys(roles).find(k=>roles[k]===a.id)
  const release=['out','correction'].includes(e.kind)&&e.qty<0 && equipment.some(x=>x.part===e.part)
  if(e.fields?.bookingRole===undefined && !release && e.equipment===undefined) {
    if(role) check(a.mode===(['mat','vest','noise'].includes(role)?'bulk':'single'),'Bestandsführung prüfen.')
    return
  }
  if(previous!==d) {
    db.prepare('INSERT INTO lag_links VALUES (?)').run(d)
    if(previous) {
      db.prepare('INSERT INTO lag_assignment SELECT ?,purpose,article FROM lag_assignment WHERE on_day=?').run(d,previous)
      db.prepare('INSERT INTO lag_equipment SELECT ?,model,rev,slot_id,purpose,article,part FROM lag_equipment WHERE on_day=?').run(d,previous)
    }
  }
  if(release) e={...e,equipment:[]}
  for(const {on_day} of db.prepare('SELECT on_day FROM lag_links WHERE on_day>=? ORDER BY on_day').all(d)) {
    if(on_day>d) {
      const field=e.equipment!==undefined?'equipment':'bookingRole'
      if(db.prepare('SELECT 1 FROM lag_override WHERE article=? AND on_day=? AND target_id=? AND field_id=?').get(a.id,on_day,e.part??'',field)) break
    }
    assign(db,e,a,on_day)
  }
}

function assign(db,e,a,d) {
  const role=e.fields?.bookingRole
  if(role!==undefined && ['edit','article'].includes(e.kind)) {
    const current=db.prepare('SELECT purpose FROM lag_assignment WHERE on_day=? AND article=?').get(d,a.id)?.purpose
    if((current??'')!==role) {
      check(!db.prepare('SELECT 1 FROM lag_line l JOIN lag_reservation r ON l.ref=r.ref WHERE l.article=? AND r.enabled=1 AND (r.end_ms>? OR l.issued>l.cleared) LIMIT 1').get(a.id,midnight(d)),
        'Zuordnung ist in einer Buchung gebunden.')
      check(!db.prepare('SELECT 1 FROM lag_equipment WHERE on_day=? AND article=?').get(d,a.id),'Zuerst die Zuordnung der Einzelstücke lösen.')
      if(current) db.prepare('DELETE FROM lag_assignment WHERE on_day=? AND article=?').run(d,a.id)
      if(role!=='') {
        check(typeof role==='string' && db.prepare('SELECT 1 FROM lag_role WHERE purpose=?').get(role),'Verwendungszweck prüfen.')
        check(!db.prepare('SELECT 1 FROM lag_assignment WHERE on_day=? AND purpose=?').get(d,role),'Verwendungszweck bereits vergeben.')
        db.prepare('INSERT INTO lag_assignment VALUES (?,?,?)').run(d,role,a.id)
      }
    }
  }
  const purpose=db.prepare('SELECT purpose FROM lag_assignment WHERE on_day=? AND article=?').get(d,a.id)?.purpose
  if(purpose) check(a.mode===(['mat','vest','noise'].includes(purpose)?'bulk':'single'),'Bestandsführung passt nicht zum Verwendungszweck.')
  if(e.equipment===undefined) return
  check(['in','out','inventory','correction'].includes(e.kind)&&Array.isArray(e.equipment)&&['bag','fan'].includes(purpose),
    'Zuordnung erfordert Tasche oder Gebläse.')
  check(!db.prepare('SELECT 1 FROM lag_line l JOIN lag_reservation r ON l.ref=r.ref WHERE l.part=? AND r.enabled=1 AND (r.end_ms>? OR l.issued>l.cleared) LIMIT 1').get(e.part,midnight(d)),
    'Einzelstück ist gebunden.')
  db.prepare('DELETE FROM lag_equipment WHERE on_day=? AND article=? AND part=?').run(d,a.id,e.part)
  for(const key of e.equipment) {
    check(typeof key==='string' && (purpose==='bag'?/^[MPC]-bag$/:/^(?:[MPC]-fan|[PC]-spare)$/).test(key),'Modell und Funktion prüfen.')
    const [model,slot]=key.split('-')
    check(!db.prepare('SELECT 1 FROM lag_equipment WHERE on_day=? AND model=? AND slot_id=?').get(d,model,slot),'Einzelstück für diese Funktion bereits zugeordnet.')
    db.prepare('INSERT INTO lag_equipment VALUES (?,?,3,?,?,?,?)').run(d,model,slot,purpose,a.id,e.part)
  }
}

export function links(db,day) {
  const d=boundary(db,day)
  const roles=Object.fromEntries(db.prepare('SELECT * FROM lag_assignment WHERE on_day=?').all(d).map(r=>[r.purpose,r.article]))
  const equipment=db.prepare('SELECT * FROM lag_equipment WHERE rev=3 AND on_day=?').all(d)
  const components=db.prepare('SELECT * FROM lag_component WHERE rev=3').all()
  const expected=definitions().lag_component
  check(components.length===expected.length && components.every(r=>expected.some(row=>
    row.every((x,i)=>x===Object.values(r)[i]))),'Stückliste unvollständig oder abweichend.')
  return {roles,equipment,components}
}

export function attach(db,s,day,catalog) {
  const {roles,equipment,components}=links(db,day)
  for(const [role,id] of Object.entries(roles)) {
    const a=s.articles.find(x=>x.id===id)
    if(a) a.bookingRole=role
  }
  for(const p of s.parts) {
    const keys=equipment.filter(r=>r.part===p.id).map(r=>r.model+'-'+r.slot_id)
    if(keys.length) p.equipment=keys
  }
  const item=r=>({id:roles[r.purpose]??'Zuordnung fehlt · '+r.purpose,qty:r.qty,purpose:r.purpose==='vest'?'Aufsicht':r.purpose})
  const models=components.filter(r=>r.purpose===r.model).map(r=>({
    id:r.model,version:r.rev,items:[item(r)],offers:{S1:1,S2:1,noise:1},
    quantities:{entrance:components.find(x=>x.model===r.model&&x.purpose==='mat')?.qty}
  }))
  const offers=['S1','noise'].map(id=>({id,version:1,name:id==='S1'?'Safety-Set 1':'Schallschutz',
    items:components.filter(r=>r.model==='M'&&r.offer===id).map(r=>r.purpose==='mat'?{...item(r),quantityKey:'entrance'}:item(r))}))
  return {...catalog,models:[...models,...catalog.models.filter(m=>m.version!==3)],
    offers:[...offers,...catalog.offers.filter(o=>!['S1','noise'].includes(o.id))],roles,equipment}
}
