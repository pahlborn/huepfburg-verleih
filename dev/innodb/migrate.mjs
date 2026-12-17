// HB-DEV-018 R01 · offline synthetic DEV handoff. No writes to the source.
// See local.mjs --import <fixture> / --export <new-file>. Stop the source
// application before transfer and use only the selected destination afterwards.
import {readFileSync,linkSync,mkdtempSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {isDeepStrictEqual as same} from 'node:util'
import {openDesk} from '../disposition/desk.mjs'

const tables={
  events:'seq id effective actor recorded body',
  batch_members:'id first_id position size',
  dis_orders:'ref body',
  dis_keys:'id actor request response',
  dis_log:'seq ref at actor request before after',
  dis_blocks:'ref body',
  booking_objects:'object_key body etag',
  business:'ref version body',
  local_calendar:'ref version body',
  local_reminders:'ref id body',
  local_mail:'ref id body',
  web_receipts:'id digest body'
}
const names=Object.keys(tables)
const quote=id=>'`'+id+'`'
const columns=table=>tables[table].split(' ')
const keys=table=>['local_mail','local_reminders'].includes(table)?['ref','id']:[columns(table)[0]]
function select(table) {
  return 'SELECT '+columns(table).map(quote)+' FROM '+quote(table)+' ORDER BY '+keys(table).map(quote)
}
function insert(table) {
  return 'INSERT INTO '+quote(table)+' ('+columns(table).map(quote)+') VALUES ('+columns(table).map(()=>'?')+')'
}
function check(pass,reason) {
  if(!pass) throw Error(reason)
}

async function preflight(c) {
  // mysql2 returns the SERVER_STATUS_IN_TRANS flag in the OK packet.
  const [status]=await c.query('DO 0')
  check((status.serverStatus&1)===0,'Laufende Transaktion vor Übernahme abschließen.')
  const [[{db}]]=await c.query('SELECT DATABASE() AS db')
  check(db==='hb_dev18','Nur die lokale DEV-Datenbank verwenden.')
}

async function verify(c) {
  const [meta]=await c.query(`SELECT t.TABLE_NAME AS tbl,t.ENGINE AS engine,
      c.COLUMN_NAME AS col,c.COLUMN_KEY AS idx,c.DATA_TYPE AS typ,c.CHARACTER_MAXIMUM_LENGTH AS len
    FROM information_schema.TABLES t JOIN information_schema.COLUMNS c USING(TABLE_SCHEMA,TABLE_NAME)
    WHERE t.TABLE_SCHEMA=DATABASE() ORDER BY c.ORDINAL_POSITION`)
  for(const name of ['hb_gate',...names]) {
    const rows=meta.filter(r=>r.tbl===name)
    const expected=name==='hb_gate'?['id','version']:columns(name)
    const pk=name==='hb_gate'?['id']:keys(name)
    check(same(rows.map(r=>r.col),expected) && rows.every(r=>r.engine==='InnoDB') &&
      same(rows.filter(r=>r.idx==='PRI').map(r=>r.col),pk),'Schema prüfen für '+name)
    for(const {col,idx,typ,len} of rows) {
      const expectedType=name==='hb_gate'?'int':
        col==='object_key'?'varbinary':name==='booking_objects' && col==='body'?'mediumblob':
        ['id','ref','first_id'].includes(col)?'varbinary':
        ['at','seq'].includes(col)?'bigint':['position','size','version'].includes(col)?'int':
        ['effective','etag','digest'].includes(col)?'char':['actor','recorded'].includes(col)?'text':'mediumtext'
      const width={object_key:512,id:1024,ref:1024,first_id:1024,effective:10,etag:36,digest:64}[col]
      check(typ===expectedType && (name==='hb_gate'||!width||Number(len)===width) &&
        !(name==='events' && col==='id' && idx!=='UNI'),'Spalte prüfen für '+name+'.'+col)
    }
  }
}

// DDL can commit implicitly. Only the installer issues DDL, never the desk.
export async function install(c) {
  await preflight(c)
  const sql=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  await c.query(sql('../../deploy/netcup/schema.sql'))
  for(const statement of sql('./schema.sql').split(';')) if(statement.trim()) await c.query(statement)
  await verify(c)
  await c.query('INSERT INTO hb_gate VALUES(1,1) ON DUPLICATE KEY UPDATE id=id')
  const [gate]=await c.query('SELECT * FROM hb_gate')
  check(gate.length===1 && gate[0].id===1 && gate[0].version===1,'Unbekannte Schemaversion.')
}

async function locked(c,action) {
  await preflight(c)
  await c.beginTransaction()
  try {
    const [[gate]]=await c.query('SELECT version FROM hb_gate WHERE id=1 FOR UPDATE')
    check(gate?.version===1,'Unbekannte Schemaversion.')
    await verify(c)
    const result=await action()
    await c.commit()
    return result
  } catch(error) {
    await c.rollback()
    throw error
  }
}

function normalized(table,row) {
  return columns(table).map(col=>{
    const value=row[col]
    if(Buffer.isBuffer(value)) return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(value)
    return value
  })
}
async function readSql(c,table) {
  const [rows]=await c.query(select(table))
  return rows.map(row=>normalized(table,row))
}
function readLocal(db,table) {
  return db.prepare(select(table)).all().map(row=>normalized(table,row))
}

function validate(data) {
  const orders=new Map(data.dis_orders.map(([ref,body])=>[ref,JSON.parse(body)]))
  for(const name of ['business','local_calendar']) {
    check(data[name].length===orders.size,'Unvollständige Projektion.')
    for(const [ref,version,body] of data[name]) {
      const row=JSON.parse(body),order=orders.get(ref)
      check(order?.ref===ref && order.version===version && row.ref===ref &&
        row.version===version && order.status===row.status,'Vorgangsstand nicht konsistent.')
    }
  }
  const pending=new Set([...orders.keys()].filter(ref=>orders.get(ref).source==='online'))
  const receipts=new Map()
  for(const [id,digest,body] of data.web_receipts) {
    const receipt=JSON.parse(body)
    check(receipt.test===true && /^[a-f0-9]{64}$/.test(digest) &&
      pending.delete(receipt.reference),'Eingangsbeleg prüfen.')
    receipts.set('test/orders/'+createHash('sha256').update(id).digest('hex'),receipt.reference)
  }
  check(!pending.size,'Eingangsbeleg fehlt.')
  const converted=new Set([...orders.keys()].filter(ref=>orders.get(ref).source==='inquiry'))
  const objects=new Map(data.booking_objects.map(([key,body])=>[key,body]))
  const requests=new Set()
  for(const [key,body] of data.booking_objects) {
    check(['test/','dev/','google-events/TEST-','submission-lock/test/','terms/'].some(prefix=>key.startsWith(prefix)),'Nur synthetische DEV-Objekte übernehmen.')
    if(key.startsWith('test/inquiries/')) {
      const o=JSON.parse(body),id=key.slice('test/inquiries/'.length)
      const route=objects.get('test/routes/'+id)
      check(/^[0-9a-f]{64}$/.test(id) && o.test===true && o.reference?.startsWith('TEST-') &&
        !requests.has(o.reference) && !orders.has(o.reference) && !objects.has('test/orders/'+id) &&
        route && JSON.parse(route).kind==='inquiry' &&
        ['open','declined','converted'].includes(o.status) && o.version===(o.status==='open'?1:2) &&
        ['customer','operator'].every(role=>objects.has('dev/mail/'+o.reference+'/'+role)),
        'Anfrage oder Eingangsbelege unvollständig.')
      requests.add(o.reference)
      if(o.status==='converted') {
        check(converted.delete(o.orderRef) && orders.get(o.orderRef).inquiryRef===o.reference,
          'Übernommene Anfrage ohne zugehörige Vormerkung.')
      } else check(!o.orderRef,'Unerwartete Vormerkung zur Anfrage.')
    }
    if(key.startsWith('test/orders/')) {
      const o=JSON.parse(body)
      const order=orders.get(o.reference)
      check(o.test===true && receipts.get(key)===o.reference && order &&
        order.version===o.disposition?.version && order.status===o.disposition?.status &&
        o.disposition?.ref===o.reference && objects.has('dev/calendar/'+o.reference) &&
        objects.has('test/holds/'+o.s.slug),'Buchungsstand nicht konsistent.')
      receipts.delete(key)
    }
  }
  check(!receipts.size,'Onlineauftrag fehlt.')
  check(!converted.size,'Ursprungsanfrage fehlt.')
}

export async function importFixture(c,path) {
  const db=new DatabaseSync(path,{readOnly:true})
  try {
    db.exec('BEGIN')
    const source=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name)
    check(source.includes('events') && source.every(name=>names.includes(name)) &&
      (source.every(name=>['events','batch_members'].includes(name)) ||
      names.every(name=>source.includes(name)||name==='batch_members')),'Unbekanntes oder unvollständiges SQLite-Schema.')
    const data={}
    for(const table of names) {
      if(source.includes(table)) {
        const fields=db.prepare('PRAGMA table_info('+quote(table)+')').all().map(r=>r.name)
        check(same(fields,columns(table)),'SQLite-Spalten prüfen für '+table)
        data[table]=readLocal(db,table)
      } else data[table]=[]
    }
    validate(data)
    await locked(c,async()=>{
      for(const table of names) {
        const [present]=await c.query('SELECT 1 FROM '+quote(table)+' LIMIT 1')
        check(!present.length,'Ziel ist bereits belegt.')
      }
      for(const table of names) {
        for(const row of data[table]) await c.execute(insert(table),row)
        check(same(await readSql(c,table),data[table]),'Übernahme abweichend für '+table)
      }
    })
  } finally {db.close()}
}

export async function exportFixture(c,path) {
  const dir=mkdtempSync(join(dirname(path),'.hb-return-'))
  const file=join(dir,'fixture.sqlite')
  try {
    openDesk(file).close()
    const db=new DatabaseSync(file)
    try {
      db.exec(`BEGIN; CREATE TABLE batch_members(id TEXT PRIMARY KEY,first_id TEXT NOT NULL,
        position INTEGER NOT NULL,size INTEGER NOT NULL)`)
      await locked(c,async()=>{
        const data={}
        for(const table of names) {
          data[table]=await readSql(c,table)
          const statement=db.prepare(insert(table))
          for(const row of data[table]) statement.run(...row)
          check(same(readLocal(db,table),data[table]),'Rückgabe abweichend für '+table)
        }
        validate(data)
      })
      db.exec('COMMIT')
    } finally {db.close()}
    // Atomic no-clobber publication in the destination directory.
    linkSync(file,path)
  } finally {rmSync(dir,{recursive:true,force:true})}
}
