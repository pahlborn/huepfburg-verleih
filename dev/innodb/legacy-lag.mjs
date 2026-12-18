// Offline only. Run against a restored copy with all application writers stopped.
// The untouched source remains the rollback target until new writes are allowed.
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'
import {layouts,schema} from './upgrade22.mjs'
import {verifyLag} from './verify-lag.mjs'
import {layout,ddl,insert} from '../lager-journal/schema.mjs'
import {check,date} from '../lager-journal/inspection.mjs'
import {apply,openJournal} from '../lager-journal/journal.mjs'
import {change,readValues} from '../lager-journal/values.mjs'
import {link} from '../lager-journal/links.mjs'
import {orders,storeOrder} from '../disposition/reservations.mjs'

const decode=value=>Buffer.isBuffer(value)?new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(value):value
const rowValues=row=>Object.values(row).map(decode)
const sorted=rows=>rows.map(row=>JSON.stringify(rowValues(row))).sort()

export async function proof(c,database) {
  const [[state]]=await c.query('SELECT DATABASE() AS db')
  check(database && state.db===database,'Zieldatenbank prüfen.')
  await schema(c)
  const hash=createHash('sha256')
  const counts={}
  for(const name of Object.keys(layouts)) {
    const [rows]=await c.query('SELECT * FROM '+name)
    counts[name]=rows.length
    hash.update(name).update(JSON.stringify(rows.map(r=>JSON.stringify(r)).sort()))
  }
  return {counts,digest:hash.digest('hex')}
}

export function importEvents(db,rows) {
  const old={articles:[],parts:[],known:new Set(),exceptions:new Map(),bulkDue:new Map(),expected:[],movements:[],inspections:[]}
  const days=[]
  // Compare the old calculation with direct SQL at every change boundary.
  for(const [index,row] of rows.entries()) {
    const e=JSON.parse(row.body)
    check(e.id===decode(row.id)&&date(e.date)===row.effective,'Beleg und Stichtag abweichend.')
    apply(old,e)
    change(db,e,apply,true)
    if(rows[index+1]?.effective===e.date) continue
    const actual=readValues(db,e.date,true)
    const compact=s=>({
      parts:s.parts.map(p=>[p.id,p.articleId,p.qty,p.state,p.last,p.due,p.uses,p.locations]).sort(),
      articles:s.articles.map(a=>[a.id,a.number,a.mode,a.name]).sort(),
      movements:s.movements,inspections:s.inspections,known:s.known,
      expected:s.expected.sort((a,b)=>a.id.localeCompare(b.id))
    })
    check(same(compact(actual),compact(structuredClone(old))),'Stichtagsbestand abweichend.')
    days.push(e.date)
  }
  return {days,exceptions:[...old.exceptions.keys()]}
}

function stage(db,events,records,mapping) {
  openJournal(db)
  const audit=db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?)')
  for(const r of events) audit.run(...rowValues(r))
  const result=importEvents(db,events)
  const s=readValues(db,'9999-12-31')
  check(Array.isArray(mapping)&&mapping.length===s.articles.length,'Jeden Altartikel ausdrücklich zuordnen oder als frei bestätigen.')
  for(const a of s.articles) {
    const matches=mapping.filter(x=>x.article===a.id)
    check(matches.length===1 && typeof matches[0].role==='string','Artikelzuordnung ungeklärt.')
    const {role,equipment=[]}=matches[0]
    check(Array.isArray(equipment)&&new Set(equipment.map(x=>x.part)).size===equipment.length&&
      equipment.every(x=>Array.isArray(x.slots)&&x.slots.length),'Einzelzuordnung doppelt oder unklar.')
    link(db,{date:result.days[0],kind:'edit',fields:{bookingRole:role}},a)
    for(const {part,slots} of equipment) {
      check(s.parts.some(p=>p.articleId===a.id&&p.id===part&&p.qty>0),'Fremdes oder ausgebuchtes Einzelstück.')
      link(db,{date:result.days[0],kind:'inventory',part,equipment:slots},a)
    }
  }
  const original=records.map(r=>{
    const o=JSON.parse(r.body)
    check(o.ref===decode(r.ref)&&Array.isArray(o.lines),'Alte Bindung prüfen.')
    for(const l of o.lines) {
      const match=mapping.find(m=>m.article===l.id)
      // Version 1 used the role itself as the article identifier.
      // Only the offline conversion may interpret these legacy keys.
      check(match?.role===l.id&&[o.model,'fan','bag','mat','vest','wind','noise'].includes(match.role),'Gebundene Rolle ungeklärt.')
      if(['fan','bag'].includes(match.role)) check(match.equipment?.some(x=>x.part===l.part &&
        x.slots.some(slot=>slot.startsWith(o.model+'-'))),'Gebundene Ausrüstung ungeklärt.')
    }
    storeOrder(db,o)
    return o
  })
  check(same(orders(db),original),'Buchungsreferenzen oder Mengen abweichend.')
  check(!db.prepare('PRAGMA foreign_key_check').get(),'Fremdschlüssel prüfen.')
  return result
}

export async function migrateLegacy(c,{database,digest,mapping}) {
  const [status]=await c.query('DO 0')
  check(!(status.serverStatus&1)&&(status.serverStatus&2),'Eigene Verbindung ohne Transaktion verwenden.')
  check((await proof(c,database)).digest===digest,'Kopie und Sicherung abgleichen.')
  const [gate]=await c.query('SELECT * FROM hb_gate')
  check(gate.length===1&&gate[0].id===1&&gate[0].version===1,'Nur Version 1 übernehmen.')
  const [triggers]=await c.query('SELECT EVENT_OBJECT_TABLE AS tbl FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')
  check(!triggers.some(t=>layout[t.tbl]||layouts[t.tbl]),'Trigger prüfen.')
  for(const sql of ddl(true)) await c.query(sql)
  await verifyLag(c)
  const db=new DatabaseSync(':memory:')
  try {
    await c.beginTransaction()
    await c.query('SELECT version FROM hb_gate WHERE id=1 FOR UPDATE')
    check((await proof(c,database)).digest===digest,'Altbestand geändert.')
    const [events]=await c.query('SELECT * FROM events ORDER BY effective,seq')
    const [records]=await c.query('SELECT * FROM dis_orders ORDER BY ref')
    const [batches]=await c.query('SELECT * FROM batch_members')
    const members=new Map()
    const ids=new Set(events.map(r=>decode(r.id)))
    for(const row of batches) {
      const first=decode(row.first_id)
      check(ids.has(first)&&ids.has(decode(row.id)),'Unvollständige Beleggruppe.')
      if(!members.has(first)) members.set(first,[])
      members.get(first).push(row)
    }
    for(const [first,rows] of members) {
      rows.sort((a,b)=>a.position-b.position)
      check(decode(rows[0].id)===first&&rows.every((r,i)=>r.position===i&&r.size===rows.length),'Ungültige Beleggruppe.')
    }
    for(const table of ['business','local_calendar']) {
      const [projection]=await c.query('SELECT * FROM '+table)
      check(projection.length===records.length&&records.every(r=>{
        const entry=projection.find(p=>decode(p.ref)===decode(r.ref))
        const o=JSON.parse(r.body)
        return entry?.version===o.version&&JSON.parse(entry.body).ref===o.ref&&JSON.parse(entry.body).status===o.status
      }),'Abweichende Buchungsreferenz.')
    }
    const result=stage(db,events,records,mapping)
    for(const [name,{fields}] of Object.entries(layout)) {
      const [existing]=await c.query('SELECT 1 FROM '+name+' LIMIT 1')
      check(!existing.length,'Ziel bereits belegt.')
      const rows=db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()
      for(const row of rows) await c.execute(insert(name,Object.keys(fields)),rowValues(row))
      const [written]=await c.query('SELECT * FROM '+name)
      check(same(sorted(rows),sorted(written)),'Abgleich fehlgeschlagen für '+name)
    }
    for(const {ref,body} of db.prepare('SELECT * FROM dis_orders').all())
      await c.execute('UPDATE dis_orders SET body=? WHERE ref=?',[body,ref])
    await c.query('UPDATE hb_gate SET version=2 WHERE id=1')
    await c.commit()
    return {...result,events:events.length,orders:records.length}
  } catch(e) {await c.rollback();throw e}
  finally {db.close()}
}

// Explicit copy to an empty local reference database. Both handles belong to
// the offline caller. The source is opened read-only by the caller.
export function convertLocal(source,target,mapping) {
  target.exec('BEGIN IMMEDIATE')
  try {
    const events=source.prepare('SELECT * FROM events ORDER BY effective,seq').all()
    const exists=name=>source.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name)
    const orders=exists('dis_orders')?source.prepare('SELECT * FROM dis_orders ORDER BY ref').all():[]
    const result=stage(target,events,orders,mapping)
    for(const name of Object.keys(layouts)) {
      if(['hb_gate','events','dis_orders'].includes(name)||!exists(name)) continue
      if(name==='batch_members') target.exec('CREATE TABLE IF NOT EXISTS batch_members(id TEXT PRIMARY KEY,first_id TEXT NOT NULL,position INTEGER NOT NULL,size INTEGER NOT NULL)')
      for(const row of source.prepare('SELECT * FROM '+name).all()) {
        const values=rowValues(row)
        target.prepare(insert(name,values)).run(...values)
      }
    }
    target.exec('COMMIT')
    return result
  } catch(e) {target.exec('ROLLBACK');throw e}
}
