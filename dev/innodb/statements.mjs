// Bind only application values. No HTTP-provided statement or table names.
const upserts=new Map([
  ['INSERT OR REPLACE INTO dis_orders VALUES (?,?)',
   'INSERT INTO dis_orders VALUES (?,?) ON DUPLICATE KEY UPDATE body=?'],
  ['INSERT OR IGNORE INTO local_reminders VALUES (?,?,?)',
   'INSERT INTO local_reminders VALUES (?,?,?) ON DUPLICATE KEY UPDATE id=id'],
  ['INSERT INTO local_mail VALUES (?,?,?) ON CONFLICT(ref,id) DO NOTHING',
   'INSERT INTO local_mail VALUES (?,?,?) ON DUPLICATE KEY UPDATE id=id'],
  ["SELECT body FROM booking_objects WHERE object_key GLOB 'dev/calendar/*'",
   "SELECT body FROM booking_objects WHERE object_key LIKE 'dev/calendar/%'"],
  ["SELECT object_key,body FROM booking_objects WHERE object_key GLOB 'test/orders/*' AND json_extract(body,'$.reference')=?",
   "SELECT object_key,body FROM booking_objects WHERE object_key LIKE 'test/orders/%' AND JSON_UNQUOTE(JSON_EXTRACT(CONVERT(body USING utf8mb4),'$.reference'))=?"]
])

export async function execute(c,statement,args) {

  let sql=upserts.get(statement)??statement
  if(statement.endsWith(' FOR UPDATE') && upserts.has(statement.slice(0,-11))) sql=upserts.get(statement.slice(0,-11))+' FOR UPDATE'
  if(statement.startsWith('INSERT OR REPLACE INTO dis_orders')) args.push(args[1])
  if(sql.includes(' ON CONFLICT(')) {
    const [insert]=sql.split(' ON CONFLICT(')
    if(insert.startsWith('INSERT INTO booking_objects ')) sql=insert+' ON DUPLICATE KEY UPDATE body=?,etag=?'
    else if(/^INSERT INTO (business|local_calendar) /.test(insert)) sql=insert+' ON DUPLICATE KEY UPDATE version=?,body=?'
    else throw Error('Unbekannter Schreibbefehl.')
    args.push(args[1],args[2])
  }
  sql=sql.replace('ref,at,actor,request,before,after','ref,`at`,actor,request,`before`,`after`')
  if(/^(SAVEPOINT|RELEASE SAVEPOINT|ROLLBACK TO) /.test(sql)) {
    await c.query(sql)
    return {}
  }
  const [rows]=await c.execute(sql,args)
  if(!Array.isArray(rows)) return {changes:rows.affectedRows,affectedRows:rows.affectedRows}
  for(const row of rows) for(const key of Object.keys(row))
    if(Buffer.isBuffer(row[key])) row[key]=row[key].toString('utf8')
  return rows
}
