// Offline only, on a stopped synthetic DEV copy. Never imported by the application.
import {layout,foreign,definitions} from '../lager-journal/schema.mjs'
import {checkTriggers,verify22,verifyLayout22,schema} from './upgrade22.mjs'
import {createHash} from 'node:crypto'

const additions={lag_line:['packed_ms','packed_by','failed_ms','material_ms','material_actor','usage_id','release_seq'],lag_master:['barcode','manufacturer','article_note'],lag_movement:['document_ref','movement_note']}
const requireState=ok=>{if(!ok) throw Error('MS1: DEV-Datenbank, Schema oder Wartungszustand prüfen.')}
function plan(columns) {
  const expected=structuredClone(layout)
  const changes=[]
  for(const [table,extra] of Object.entries(additions)){
    const fields=expected[table].fields
    const names=Object.keys(fields)
    const actual=columns[table]
    if(actual.join()===names.join()) continue
    requireState(actual.join()===names.slice(0,-extra.length).join())
    for(const name of extra) delete fields[name]
    changes.push([table,extra])
  }
  return {expected,changes}
}

export function migrateLocal(db) {
  requireState(!db.isTransaction)
  db.exec('BEGIN IMMEDIATE')
  try {
    const columns={}
    for(const [table,{fields}] of Object.entries(layout)){
      const rows=db.prepare('PRAGMA table_info('+table+')').all()
      requireState(rows.length && rows.every(r=>fields[r.name] &&
        r.type===fields[r.name].type.replace(/^VARBINARY.*$/,'TEXT') && !!r.notnull!==fields[r.name].nullable))
      const edges=db.prepare('PRAGMA foreign_key_list('+table+')').all()
      const linked=Object.values(Object.groupBy(edges,r=>r.id)).map(rows=>
        [rows.map(r=>r.from).join(),rows[0].table,rows.map(r=>r.to).join()].join('|'))
      requireState(linked.sort().join(';')===layout[table].relations.map(spec=>foreign(spec).join('|')).sort().join(';'))
      requireState(edges.every(r=>r.on_update==='NO ACTION' && r.on_delete==='NO ACTION'))
      columns[table]=rows.map(r=>r.name)
      if(!additions[table]) requireState(columns[table].join()===Object.keys(fields).join())
    }
    for(const [table,rows] of Object.entries(definitions())){
      const actual=db.prepare('SELECT * FROM '+table).all().map(row=>JSON.stringify(Object.values(row)))
      requireState(actual.length===rows.length && rows.every(r=>actual.includes(JSON.stringify(r))))
    }
    const {changes}=plan(columns)
    for(const [table,extra] of changes)
      for(const field of extra) db.exec('ALTER TABLE '+table+' ADD COLUMN '+field+' '+layout[table].fields[field].type)
    requireState(!db.prepare('PRAGMA foreign_key_check').get())
    db.exec('COMMIT')
    return changes.length
  } catch(error){db.exec('ROLLBACK');throw error}
}

export async function migrateDev(c) {
  const [[{db,ac}]]=await c.query('SELECT DATABASE() AS db, @@autocommit AS ac')
  const [status]=await c.query('DO 0')
  requireState(db==='hb_dev18' && Number(ac)===1 && !(status.serverStatus&1))
  const lock='hb22:'+createHash('sha256').update(db).digest('hex').slice(0,40)
  const [[{ok}]]=await c.execute('SELECT GET_LOCK(?,0) AS ok',[lock])
  requireState(Number(ok)===1)
  try {
    await schema(c)
    await checkTriggers(c)
    const [gate]=await c.query('SELECT id,version FROM hb_gate')
    requireState(gate.length===1 && gate[0].id===1 && gate[0].version===2)
    const columns={}
    for(const table of Object.keys(additions)){
      const [rows]=await c.query('SHOW COLUMNS FROM '+table)
      columns[table]=rows.map(r=>r.Field)
    }
    // MySQL commits DDL per table. A restart accepts only complete old or new
    // column groups, and verifies all constraints before applying either ALTER.
    const {expected,changes}=plan(columns)
    await verifyLayout22(c,expected)
    for(const [table,extra] of changes)
      await c.query('ALTER TABLE '+table+' '+extra.map(k=>'ADD COLUMN '+k+' '+layout[table].fields[k].type+' NULL').join(', '))
    await verify22(c)
    return changes.length
  } finally {await c.execute('SELECT RELEASE_LOCK(?)',[lock])}
}
