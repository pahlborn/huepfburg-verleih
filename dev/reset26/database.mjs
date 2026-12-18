import {verify22} from '../innodb/upgrade22.mjs'
import {check,hash,analyze} from './graph.mjs'

const old=['booking_objects']
const current=['hb_gate',...old,'events','batch_members','dis_orders','dis_keys','dis_log',
  'dis_blocks','business','local_calendar','local_reminders','local_mail','web_receipts']
const keys={booking_objects:['object_key'],dis_orders:['ref'],business:['ref'],local_calendar:['ref'],
  local_mail:['ref','id'],local_reminders:['ref','id'],dis_keys:['id'],dis_log:['seq'],web_receipts:['id']}
const decode=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
const plain=row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,Buffer.isBuffer(v)?decode.decode(v):v]))

export async function inspect(c,schema,lock=false) {
  const names=schema==='bucket'?old:current
  check(['bucket','warehouse'].includes(schema),'SCHEMA')
  const [tables]=await c.query('SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()')
  check(tables.length===names.length&&tables.every(t=>names.includes(t.name)&&t.engine==='InnoDB'),'TABLES')
  const [refs]=await c.query(`SELECT 1 FROM information_schema.KEY_COLUMN_USAGE
    WHERE REFERENCED_TABLE_NAME IS NOT NULL AND (TABLE_SCHEMA=DATABASE() OR REFERENCED_TABLE_SCHEMA=DATABASE())`)
  const [triggers]=await c.query('SELECT 1 FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA=DATABASE()')
  check(!refs.length&&!triggers.length,'CONSTRAINTS')
  if(schema==='warehouse') await verify22(c)
  else {
    const [cols]=await c.query('SHOW FULL COLUMNS FROM booking_objects')
    const [indexes]=await c.query('SHOW INDEX FROM booking_objects')
    const [rules]=await c.query("SELECT CONSTRAINT_TYPE AS kind FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()")
    check(cols.length===3&&cols.every((x,i)=>x.Field===['object_key','body','etag'][i]&&
      x.Type===['varbinary(512)','mediumblob','char(36)'][i]&&x.Null==='NO'&&!x.Extra)&&
      cols[2].Collation==='ascii_bin'&&indexes.length===1&&indexes[0].Key_name==='PRIMARY'&&
      indexes[0].Column_name==='object_key'&&!indexes[0].Sub_part&&rules.length===1&&rules[0].kind==='PRIMARY KEY','COLUMNS')
  }
  const db={}
  for(const name of names) {
    const [rows]=await c.query('SELECT * FROM '+name+' ORDER BY 1,2'+(lock?' FOR UPDATE':''))
    db[name]=rows.map(plain)
  }
  if(db.hb_gate) check(db.hb_gate.length===1&&db.hb_gate[0].version===1,'GATE')
  return db
}

export function project(db,events,scope) {
  const {orders,classes,refs,holds,actions}=analyze(db,events,scope)
  check(Object.keys(scope.history??{}).every(ref=>orders.has(ref)),'SOURCE')
  const target=new Set(scope.refs)
  check(target.size===scope.refs.length&&[...target].every(r=>orders.has(r)),'SCOPE')
  const after={},changes=[],tasks=[],groups={master:0,movement:0,control:0,technical:0}
  const removed=[]
  for(const ref of target) {
    if(actions.has(ref)) tasks.push(actions.get(ref))
    const {o,owner}=orders.get(ref)
    removed.push(ref,owner,o.payment?.id,actions.get(ref)?.id)
  }
  for(const [name,rows] of Object.entries(db)) {
    after[name]=[]
    for(const row of rows) {
      check(classes.has(row),'UNCLASSIFIED')
      groups[classes.get(row)]++
      if(target.has(refs.get(row))) {
        check(keys[name],'PROTECTED')
        if(name==='dis_keys'||name==='web_receipts') removed.push(row.id)
        changes.push({name,row})
      } else if(holds.has(row)) {
        const h=holds.get(row)
        const entries=h.entries.filter(e=>!target.has(e.reference))
        if(entries.length===h.entries.length) after[name].push(row)
        else {
          const body=JSON.stringify({...h,entries})
          const token=hash([row.etag,body])
          const etag=[token.slice(0,8),token.slice(8,12),'4'+token.slice(13,16),'a'+token.slice(17,20),token.slice(20,32)].join('-')
          changes.push({name,row,body,etag})
          after[name].push({...row,body,etag})
        }
      } else after[name].push(row)
    }
  }
  const rest=events.filter(e=>!tasks.some(t=>t.id===e.id))
  const preserved=JSON.stringify([after,rest])
  for(const token of removed.filter(Boolean)) check(!preserved.includes(token),'SHARED_LINK')
  const post=analyze(after,rest,scope)
  check(post.orders.size+target.size===orders.size,'REMAINDER')
  return {changes,after,rest,groups,tasks,remaining:post.orders.size,
    releases:[...target].filter(ref=>orders.get(ref).active).length}
}

export async function apply(c,changes) {
  for(const {name,row,body,etag} of changes) {
    const where=keys[name].map(k=>k+'=?').join(' AND ')
    const values=keys[name].map(k=>row[k])
    const [r]=body!==undefined?
      await c.execute('UPDATE booking_objects SET body=?,etag=? WHERE object_key=? AND etag=?',[body,etag,row.object_key,row.etag]):
      await c.execute('DELETE FROM '+name+' WHERE '+where+(name==='booking_objects'?' AND etag=?':''),
        name==='booking_objects'?[...values,row.etag]:values)
    check(r.affectedRows===1,'CAS')
  }
}
