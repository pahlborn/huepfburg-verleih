// Offline only. Caller supplies a dedicated, authenticated mysql2 connection.
// The application account needs no DDL. Keep old writers stopped throughout.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

const layouts={
  booking_objects:'object_key body etag',
  hb_gate:'id version',
  events:'seq id effective actor recorded body',
  batch_members:'id first_id position size',
  dis_orders:'ref body',
  dis_keys:'id actor? request? response?',
  dis_log:'seq ref? at? actor? request? before? after?',
  dis_blocks:'ref body',
  business:'ref version body',
  local_calendar:'ref version body',
  local_reminders:'ref id body',
  local_mail:'ref id body',
  web_receipts:'id digest? body?'
}
const tables=Object.keys(layouts)
const emptyTables=tables.slice(2)
function check(ok,message) {
  if(!ok) throw Error(message)
}
function shape(table,col) {
  if(table==='hb_gate') return ['int']
  if(table==='booking_objects' && col==='body') return ['mediumblob']
  if(col==='object_key') return ['varbinary',512]
  if(['id','ref','first_id'].includes(col)) return ['varbinary',1024]
  if(['at','seq'].includes(col)) return ['bigint']
  if(['position','size','version'].includes(col)) return ['int']
  if(col==='effective') return ['char',10,'utf8mb4_bin']
  if(col==='etag'||col==='digest') return ['char',col==='etag'?36:64,'ascii_bin']
  return [col==='actor'||col==='recorded'?'text':'mediumtext',null,'utf8mb4_bin']
}
async function schema(c,partial=false) {
  const [cols]=await c.query(`SELECT t.TABLE_NAME AS tbl,t.ENGINE AS engine,
      c.COLUMN_NAME AS col,c.DATA_TYPE AS typ,c.CHARACTER_MAXIMUM_LENGTH AS len,
      c.COLLATION_NAME AS coll,c.IS_NULLABLE AS nullable,c.EXTRA AS extra,c.COLUMN_TYPE AS fullType
    FROM information_schema.TABLES t JOIN information_schema.COLUMNS c USING(TABLE_SCHEMA,TABLE_NAME)
    WHERE t.TABLE_SCHEMA=DATABASE() ORDER BY c.ORDINAL_POSITION`)
  const [constraints]=await c.query(`SELECT TABLE_NAME AS tbl,CONSTRAINT_TYPE AS kind
    FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()`)
  const [indexes]=await c.query(`SELECT TABLE_NAME AS tbl,INDEX_NAME AS idx,COLUMN_NAME AS col,
      NON_UNIQUE AS nonUnique,SUB_PART AS prefixLength FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA=DATABASE() ORDER BY SEQ_IN_INDEX`)
  for(const name of tables) {
    const rows=cols.filter(r=>r.tbl===name)
    if(partial && !rows.length && name!=='booking_objects') continue
    const names=layouts[name].split(' ')
    const key=['local_reminders','local_mail'].includes(name)?['ref','id']:[names[0]]
    const keys=indexes.filter(i=>i.tbl===name)
    const error='Schema abweichend: '+name
    check(!constraints.some(i=>i.tbl===name && !['PRIMARY KEY','UNIQUE'].includes(i.kind)) &&
      rows.length===names.length && keys.length===key.length+Number(name==='events') &&
      keys.every(i=>!i.prefixLength && !Number(i.nonUnique)) &&
      keys.filter(i=>i.idx==='PRIMARY').map(i=>i.col).join()===key.join() &&
      (name!=='events'||keys.some(i=>i.idx!=='PRIMARY'&&i.col==='id')),error)
    for(const [i,r] of rows.entries()) {
      const col=names[i].replace('?','')
      const [type,width,collation]=shape(name,col)
      check(r.engine==='InnoDB' && r.col===col && r.typ===type && (!width||Number(r.len)===width) &&
        r.coll===(collation??null) && r.nullable===(names[i].endsWith('?')?'YES':'NO') &&
        r.extra===(col==='seq'?'auto_increment':'') && !/unsigned|zerofill/i.test(r.fullType),error)
    }
  }
  return new Set(cols.map(r=>r.tbl))
}

async function gate(c,lock=false) {
  const [rows]=await c.query('SELECT id,version FROM hb_gate'+(lock?' FOR UPDATE':''))
  check(rows.length<=1 && (!rows.length || rows[0].id===1 && [0,1].includes(rows[0].version)),
    'Unbekannte Schemaversion.')
  return rows[0]?.version
}
export async function verify22(c) {
  await schema(c)
  check(await gate(c)===1,'Datenhaltung nicht aktiviert.')
}

import {classify,stage} from './legacy24.mjs'
import {isDeepStrictEqual} from 'node:util'

const tablesSet=new Set(tables)
async function inventory(c,lock=false) {
  const [objects]=await c.query('SELECT object_key,body,etag FROM booking_objects ORDER BY object_key'+
    (lock?' LOCK IN SHARE MODE':''))
  const hash=createHash('sha256')
  for(const {object_key,body,etag} of objects)
    for(const field of [object_key,body,etag]) hash.update(String(Buffer.byteLength(field))+':').update(field)
  return {objects,fingerprint:hash.digest('hex')}
}

async function compare(c,present,plan,lock=false) {
  for(const table of emptyTables) {
    const expected=plan.get(table)??[]
    const rows=present.has(table)?(await c.query('SELECT * FROM '+table+' ORDER BY 1,2'+
      (lock?' LOCK IN SHARE MODE':'')))[0]:[]
    const plain=r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Buffer.isBuffer(v)?v.toString():v]))
    check(isDeepStrictEqual(rows.map(plain),expected.map(plain)),'Bestandsänderungen vor Umschaltung abgleichen.')
  }
}

function signature(database,fingerprint,plan) {
  return createHash('sha256').update(JSON.stringify([database,fingerprint,...plan])).digest('hex')
}

async function prepare(c,options,present,version) {
  const {objects,fingerprint}=await inventory(c)
  const {active,cases,issues}=classify(objects,options)
  let plan=new Map()
  if(!issues.length) {
    try {
      plan=stage(active,options,emptyTables)
      await compare(c,present,version===0?plan:new Map())
    } catch(e) {issues.push({reason:e.code?.startsWith('ER_')?'Datenbankprüfung fehlgeschlagen':e.message})}
  }
  const planHash=signature(options.database,fingerprint,plan)
  return {plan,report:{rows:objects.length,fingerprint,planHash,cases,issues,ok:!issues.length}}
}

async function target(c,database) {
  const [[state]]=await c.query('SELECT DATABASE() AS db, @@autocommit AS ac')
  const [status]=await c.query('DO 0')
  check(database && database===state.db && Number(state.ac)===1 && !(status.serverStatus&1),
    'Zieldatenbank und Transaktionszustand prüfen.')
}

async function inspect(c,partial) {
  const present=await schema(c,partial)
  const [triggers]=await c.query('SELECT EVENT_OBJECT_TABLE AS tbl FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')
  check(!triggers.some(t=>tables.includes(t.tbl)),'Trigger vor Migration prüfen.')
  const version=present.has('hb_gate')?await gate(c):undefined
  return {present,version}
}

export async function preflight24(c,options) {
  await target(c,options.database)
  const {present,version}=await inspect(c,true)
  check(version!==1,'Bereits aktiv.')
  return (await prepare(c,options,present,version)).report
}

async function switchGate(c,options,enable) {
  const {database,fingerprint,planHash}=options
  await target(c,database)
  const lock='hb22:'+createHash('sha256').update(database).digest('hex').slice(0,40)
  const [[{acquired}]]=await c.execute('SELECT GET_LOCK(?,0) AS acquired',[lock])
  check(Number(acquired)===1,'Migration bereits aktiv.')
  try {
    const {present,version:initial}=await inspect(c,enable)
    check(enable?initial!==1:initial===1,enable?'Bereits aktiv.':'Aktivierung prüfen.')
    let prepared
    if(enable) {
      prepared=await prepare(c,options,present,initial)
      const r=prepared.report
      if(!r.ok) throw Object.assign(Error('Altbestand vor Aktivierung abgleichen: '+r.issues[0].reason),{report:r})
      if(prepared.plan.size||r.cases.some(x=>x.kind==='conflict')||planHash!==undefined)
        check(planHash===r.planHash,'Freigegebenen Prüfstand abgleichen.')
      if(fingerprint!==undefined) check(fingerprint===r.fingerprint,'Buchungsänderungen abgleichen.')
      // Only missing tables. The writer freeze must cover all implicit commits.
      const sql=readFileSync(new URL('./schema.sql',import.meta.url),'utf8')
      for(const statement of sql.split(';')) {
        const name=statement.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1]
        if(!name||present.has(name)) continue
        check((await inventory(c)).fingerprint===r.fingerprint,'Altbestand geändert.')
        await c.query(statement)
      }
      await inspect(c,false)
    }
    await c.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE')
    await c.beginTransaction()
    try {
      const version=await gate(c,true)
      check(version===initial,'Aktivierung prüfen.')
      const current=await inventory(c,true)
      const result={fingerprint:current.fingerprint,rows:current.objects.length}
      if(enable) {
        check(result.fingerprint===prepared.report.fingerprint,'Altbestand geändert.')
        const {plan}=prepared
        await compare(c,tablesSet,version===0?plan:new Map(),true)
        if(version===undefined) for(const [table,rows] of plan) {
          const columns=Object.keys(rows[0])
          const sql='INSERT INTO '+table+' ('+columns.map(k=>'`'+k+'`').join()+') VALUES ('+columns.map(()=>'?').join()+')'
          for(const row of rows) await c.execute(sql,columns.map(k=>row[k]))
        }
        await compare(c,tablesSet,plan,true)
        result.planHash=prepared.report.planHash
      } else {
        const {active,issues}=classify(current.objects,options)
        const plan=issues.length?new Map():stage(active,options,emptyTables)
        await compare(c,tablesSet,plan,true)
        check(fingerprint===result.fingerprint,'Buchungsänderungen vor Rückweg abgleichen.')
        check(!issues.length,'Altbestand prüfen.')
        if(plan.size||planHash!==undefined) check(planHash===signature(database,fingerprint,plan),'Migrationsstand prüfen.')
      }
      check((await inventory(c,true)).fingerprint===current.fingerprint,'Altbestand geändert.')
      if(version===undefined) await c.query('INSERT INTO hb_gate (id,version) VALUES (1,1)')
      else await c.execute('UPDATE hb_gate SET version=? WHERE id=1',[enable?1:0])
      check(await gate(c)===(enable?1:0),'Umschaltung fehlgeschlagen.')
      await c.commit()
      return result
    } catch(error) {
      await c.rollback().catch(()=>{})
      throw error
    }
  } finally { await c.execute('SELECT RELEASE_LOCK(?)',[lock]) }
}
export const upgrade22=(c,options)=>switchGate(c,options,true)
export const rollback22=(c,options)=>switchGate(c,options,false)
