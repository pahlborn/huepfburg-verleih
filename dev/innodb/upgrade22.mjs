// Offline only. Caller supplies a dedicated, authenticated mysql2 connection.
// The application account needs no DDL. Keep old writers stopped throughout.
import {layout,ddl,definitions,insert} from '../lager-journal/schema.mjs'
import {verifyLag} from './verify-lag.mjs'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

export const layouts={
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
const emptyTables=[...tables.slice(2),...Object.keys(layout).filter(n=>!definitions()[n])]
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
export async function schema(c,partial=false) {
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
  check(rows.length<=1 && (!rows.length || rows[0].id===1 && [0,1,2].includes(rows[0].version)),
    'Unbekannte Schemaversion.')
  return rows[0]?.version
}
export async function verifyLayout22(c,expected) {
  await schema(c)
  await verifyLag(c,expected)
  check(await gate(c)===2,'Datenhaltung nicht aktiviert.')
  for(const [name,rows] of Object.entries(definitions())) {
    const [existing]=await c.query('SELECT * FROM '+name)
    check(existing.length===rows.length&&existing.every(r=>rows.some(row=>
      JSON.stringify(Object.values(r).map(x=>Buffer.isBuffer(x)?x.toString():x))===JSON.stringify(row))),'Angebotsdefinition prüfen.')
  }
}

export async function verify22(c) {
  await verifyLayout22(c,layout)
}

// Offline only. An empty TRIGGERS result can mean that the account cannot
// see any triggers. Require a direct grant on the selected database and
// reject overlapping database patterns rather than inferring effective grants.
export async function checkTriggers(c) {
  const [[{db,account}]]=await c.query('SELECT DATABASE() AS db,CURRENT_USER() AS account')
  const error='Trigger-Sicht des Migrationskontos nicht eindeutig belegt.'
  check(db && /^[a-zA-Z0-9_-]+$/.test(db) && /^[a-zA-Z0-9_.-]+@[a-zA-Z0-9_.:%-]+$/.test(account),error)
  const [user,host]=account.split('@')
  const [rights]=await c.execute(`SELECT TABLE_SCHEMA AS scope, PRIVILEGE_TYPE AS privilegeName
    FROM information_schema.SCHEMA_PRIVILEGES WHERE CAST(GRANTEE AS BINARY)=CAST(? AS BINARY)
    AND (TABLE_SCHEMA=DATABASE() OR DATABASE() LIKE TABLE_SCHEMA)`,["'"+user+"'@'"+host+"'"])
  const scope=rights[0]?.scope
  check(rights.every(r=>r.scope===scope) && rights.some(r=>r.privilegeName==='TRIGGER'),error)
  if(scope!==db) {
    // A literal underscore may be escaped in a schema grant, but not when
    // partial revokes make database names literal instead of patterns.
    const [mode]=await c.query("SHOW VARIABLES WHERE Variable_name='partial_revokes'")
    check(mode.length===1 && mode[0].Value==='OFF' && scope===db.replace(/_/g,'\\$&'),error)
  }
  const [triggers]=await c.query('SELECT EVENT_OBJECT_TABLE AS tbl FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')
  check(!triggers.some(t=>Object.hasOwn(layouts,t.tbl.toLowerCase()) ||
    Object.hasOwn(layout,t.tbl.toLowerCase())),'Trigger vor Migration prüfen.')
}

// No inferred allocation from old prices or calendar text. A released order
// is preserved byte for byte. Everything unresolved needs operator review.
async function inventory(c) {
  const hash=createHash('sha256')
  let rows=0
  const [objects]=await c.query('SELECT object_key,body,etag FROM booking_objects ORDER BY object_key LOCK IN SHARE MODE')
  for(const {object_key,body,etag} of objects) {
    const key=object_key.toString('utf8')
    check(!key.startsWith('live/'),'Falscher Datenbestand.')
    const issue='Altbestand vor Aktivierung abgleichen.'
    if(key.startsWith('test/orders/')||key.startsWith('test/holds/')) {
      let value
      try { value=JSON.parse(body.toString('utf8')) } catch { throw Error(issue) }
      if(key.startsWith('test/orders/')) {
        check(value?.test===true && value.reference?.startsWith?.('TEST-') &&
          value.status==='aufgehoben' && !value.releasePending && !value.paymentIssue &&
          (!value.payment||['failed','expired','canceled'].includes(value.payment.status)),issue)
      } else {
        check(value?.version===2 && Array.isArray(value.entries) && !value.entries.length,issue)
      }
    }
    if(key.startsWith('submission-lock/')) {
      check(key.startsWith('submission-lock/test/orders/') && body.toString('utf8')==='{}',issue)
    }
    check(!key.startsWith('test/inquiries/'),issue)
    for(const field of [object_key,body,etag]) hash.update(String(Buffer.byteLength(field))+':').update(field)
    rows++
  }
  return {rows,fingerprint:hash.digest('hex')}
}

async function switchGate(c,{database,fingerprint},enable) {
  const [[state]]=await c.query('SELECT DATABASE() AS db, @@autocommit AS ac')
  const [status]=await c.query('DO 0')
  check(database && database===state.db && Number(state.ac)===1 && !(status.serverStatus&1),
    'Zieldatenbank und Transaktionszustand prüfen.')
  const lock='hb22:'+createHash('sha256').update(database).digest('hex').slice(0,40)
  const [[{acquired}]]=await c.execute('SELECT GET_LOCK(?,0) AS acquired',[lock])
  check(Number(acquired)===1,'Migration bereits aktiv.')
  try {
    const present=await schema(c,enable)
    await checkTriggers(c)
    if(enable && present.has('hb_gate')) check(!await gate(c),'Bereits aktiv.')
    if(enable) {
      // DDL commits implicitly. Never alter, drop or truncate a table. Only
      // switch the application on in the final transaction, after all checks.
      const sql=readFileSync(new URL('./schema.sql',import.meta.url),'utf8')
      for(const statement of sql.split(';')) if(statement.trim()) await c.query(statement)
      for(const sql of ddl(true)) await c.query(sql)
      await schema(c)
    }
    await verifyLag(c)
    await c.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE')
    await c.beginTransaction()
    try {
      const version=await gate(c,true)
      check(enable?!version:version===2,'Aktivierung prüfen.')
      for(const table of emptyTables) {
        const [rows]=await c.query('SELECT 1 FROM '+table+' LIMIT 1 LOCK IN SHARE MODE')
        check(!rows.length,'Bestandsänderungen vor Umschaltung abgleichen.')
      }
      if(enable) for(const [name,rows] of Object.entries(definitions())) {
        const [existing]=await c.query('SELECT * FROM '+name)
        if(!existing.length) for(const row of rows) await c.execute(insert(name,row),row)
        else check(existing.length===rows.length&&existing.every(r=>rows.some(row=>
          JSON.stringify(Object.values(r).map(x=>Buffer.isBuffer(x)?x.toString():x))===JSON.stringify(row))),'Angebotsdefinition prüfen.')
      }
      const result=await inventory(c)
      if(!enable) check(fingerprint===result.fingerprint,'Buchungsänderungen vor Rückweg abgleichen.')
      if(version===undefined) await c.query('INSERT INTO hb_gate (id,version) VALUES (1,2)')
      else await c.execute('UPDATE hb_gate SET version=? WHERE id=1',[enable?2:0])
      check(await gate(c)===(enable?2:0),'Umschaltung fehlgeschlagen.')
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
