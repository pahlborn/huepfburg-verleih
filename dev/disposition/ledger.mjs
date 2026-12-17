import {syncOrder as syncPersistent} from './binding.mjs'
// Local DEV effects share the writer transaction. No network delivery.
// Each revision and each reminder is applied once, or the entire change rolls back.
import {syncOrder} from './channel.mjs'

export function ledger(db) {
  if(db.dialect!=='innodb') db.exec(`CREATE TRIGGER IF NOT EXISTS protect_open_split BEFORE INSERT ON events
      WHEN json_extract(NEW.body,'$.kind')='split'
      AND EXISTS (SELECT 1 FROM dis_orders o,json_each(o.body,'$.lines') l
        WHERE json_extract(l.value,'$.part')=json_extract(NEW.body,'$.part')
          AND json_extract(l.value,'$.issued')>json_extract(l.value,'$.cleared'))
      BEGIN SELECT RAISE(ABORT,'Offene Ausgabe vor Teilung freigeben.'); END;
    CREATE TABLE IF NOT EXISTS booking_objects(object_key TEXT PRIMARY KEY,body TEXT NOT NULL,etag TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS business(ref TEXT PRIMARY KEY,version INTEGER NOT NULL,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS local_calendar(ref TEXT PRIMARY KEY,version INTEGER NOT NULL,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS local_reminders(ref TEXT,id TEXT,body TEXT NOT NULL,PRIMARY KEY(ref,id));
    CREATE TABLE IF NOT EXISTS local_mail(ref TEXT,id TEXT,body TEXT NOT NULL,PRIMARY KEY(ref,id));
    CREATE TABLE IF NOT EXISTS web_receipts(id TEXT PRIMARY KEY,digest TEXT,body TEXT);`)
  const write=table=>db.prepare('INSERT INTO '+table+' VALUES (?,?,?) ON CONFLICT(ref) DO UPDATE SET version=excluded.version,body=excluded.body')
  const business=write('business'), calendar=write('local_calendar')
  const mail=db.prepare('INSERT INTO local_mail VALUES (?,?,?) ON CONFLICT(ref,id) DO NOTHING')
  return function project(o,action) {
    const {ref,version,source,model,status,rejected,slot,clock,originalClock,lines,notices}=o
    const event={ref,version,source,model,status,rejected,slot,receivedAt:clock.receivedAt,dueAt:o.dueAt}
    if(o.inquiryRef) event.inquiryRef=o.inquiryRef
    if(o.wish) Object.assign(event,{wish:o.wish,pendingPlan:o.pendingPlan,hold:o.hold})
    const items=lines.map(({id,part,held,issued,returned,checked,cleared})=>({id,part,held,issued,returned,checked,cleared}))
    const record={...event,clock,originalClock,items,bom:o.bom,own:o.own,safety:o.safety}
    business.run(ref,version,JSON.stringify(record))
    calendar.run(ref,version,JSON.stringify(event))
    if(source==='online') (db.persistent?syncPersistent:syncOrder)(db,ref,record,action)
    // The Worker's own receipt and initial reminders already exist for web orders.
    if(action!=='online' && ['reserve','plan','confirm','move','cancel','reject','delay','edit'].includes(action))
      mail.run(ref,String(version),JSON.stringify({action,...event}))
    for(const {id,kind,to,at,calendar:remind} of notices) {
      if(kind!=='entry') mail.run(ref,id,JSON.stringify({ref,kind,to,at}))
      if(remind) db.prepare('INSERT OR IGNORE INTO local_reminders VALUES (?,?,?)')
        .run(ref,id,JSON.stringify({ref,kind,to,at}))
    }
  }
}
