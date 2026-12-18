import {layout,definitions} from '../dev/lager-journal/schema.mjs'
// #62 · explicit offline transfer, independent file comparison and real rollback.
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {existsSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openDesk} from '../dev/disposition/desk.mjs'
import {sample} from '../dev/disposition/online.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {connection,startLocal} from '../dev/innodb/local.mjs'
import {openInnoDesk} from '../dev/innodb/desk.mjs'
import {install,importFixture,exportFixture} from '../dev/innodb/migrate.mjs'

async function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'hb18-fixture-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const server=await startLocal()
  t.after(()=>server.close())
  let c=await connection(server.socket)
  t.after(()=>c.end())
  await install(c)
  return {c,server,path:join(dir,'dev.db'),target:join(dir,'back.db'),async restart(){
    await c.end()
    await server.restart()
    c=await connection(server.socket)
    await install(c)
    return c
  }}
}
function contents(path) {
  const db=new DatabaseSync(path,{readOnly:true})
  try {
    const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all()
    return Object.fromEntries(tables.map(({name})=>[name,db.prepare('SELECT * FROM "'+name+'" ORDER BY '+(layout[name]?.pk??'1,2')).all()]))
  } finally {db.close()}
}

test('Installation wiederholbar, kein impliziter Commit und kein Überschreiben fremder Versionen',async t=>{
  const {c}=await setup(t)
  await install(c)
  await c.beginTransaction()
  await c.query('UPDATE hb_gate SET version=8')
  await assert.rejects(install(c),/Laufende Transaktion/)
  await c.rollback()
  assert.deepEqual((await c.query('SELECT * FROM hb_gate'))[0],[{id:1,version:2}])
  await c.query('UPDATE hb_gate SET version=9')
  await assert.rejects(install(c),/Schemaversion/)
  assert.equal((await c.query('SELECT version FROM hb_gate'))[0][0].version,9)
  await c.query('UPDATE hb_gate SET version=2')
  await c.query('ALTER TABLE dis_keys MODIFY id VARBINARY(99) NOT NULL')
  await assert.rejects(install(c),/dis_keys/)
})

test('SQLite → InnoDB → Neustart → SQLite erhält Journal, Version, Schlüssel und Onlinebelege',async t=>{
  const {c,server,path,target,restart}=await setup(t)
  seed(path,{mats:12})
  const now=()=>received
  const desk=openDesk(path,{now})
  const request={action:'online',payload:await sample('P',slot),slot}
  let confirmed
  try {
    const {order}=await desk.run(request)
    confirmed=await desk.run({action:'confirm',key:'bestätigt',ref:order.ref,version:order.version})
    assert.equal(confirmed.order.version,2)
  } finally {desk.close()}
  const source=contents(path)
  for(const name of ['events','dis_orders','dis_log','dis_keys','booking_objects','business','local_calendar','web_receipts'])
    assert.ok(source[name].length,name)
  await importFixture(c,path)
  await assert.rejects(importFixture(c,path),/belegt/)
  const fresh=await restart()
  const active=await openInnoDesk({socket:server.socket,now})
  try {assert.deepEqual((await active.run(request)).order,confirmed.order)}
  finally {await active.close()}
  await assert.rejects(exportFixture(fresh,path),{code:'EEXIST'})
  assert.deepEqual(contents(path),source)
  await exportFixture(fresh,target)
  assert.deepEqual(contents(target),source)
  const back=openDesk(target,{now})
  try {assert.deepEqual((await back.run(request)).order,confirmed.order)}
  finally {back.close()}
})

test('Bruch der Version und später SQL-Fehler hinterlassen weder Teilbestand noch Rückgabedatei',async t=>{
  const {c,path,target}=await setup(t)
  seed(path,{mats:12})
  const desk=openDesk(path,{now:()=>received})
  try {assert.ok((await desk.run({action:'online',payload:await sample('P',slot),slot})).ok)}
  finally {desk.close()}
  const db=new DatabaseSync(path)
  try {
    db.exec('UPDATE business SET version=version+1')
    await assert.rejects(importFixture(c,path),/Vorgangsstand/)
    db.exec('UPDATE business SET version=version-1')
  } finally {db.close()}
  await c.query("CREATE TRIGGER stop_fixture BEFORE INSERT ON web_receipts FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='DEV rollback'")
  await assert.rejects(importFixture(c,path),/DEV rollback/)
  for(const table of Object.keys(contents(path))) {
    if(definitions()[table]) continue
    assert.equal((await c.query('SELECT 1 FROM '+table))[0].length,0,table)
  }
  await c.query('DROP TRIGGER stop_fixture')
  await importFixture(c,path)
  await c.query('UPDATE web_receipts SET id=CONCAT(id,?)',['!'])
  await assert.rejects(exportFixture(c,target),/Buchungsstand/)
  await c.query('UPDATE web_receipts SET id=LEFT(id,LENGTH(id)-1)')
  await c.query('UPDATE local_calendar SET version=version+1')
  await assert.rejects(exportFixture(c,target),/Vorgangsstand/)
  assert.equal(existsSync(target),false)
})

test('Übernommene Anfrage bleibt zugeordnet, fehlende Herkunft bricht Rückweg ab',async t=>{
  const {c,path,target,server}=await setup(t)
  seed(path,{mats:12})
  await importFixture(c,path)
  const desk=await openInnoDesk({socket:server.socket,now:()=>received})
  t.after(()=>desk.close())
  const payload=await sample('P',slot,[],{surface:'halle',paymentMethod:'inquiry'})
  const {inquiry:{ref}}=await desk.run({action:'online',payload})
  const result=await desk.run({action:'convertInquiry',ref,key:'test',version:1,slot,verified:true,
    reason:'DEV-Nachweis',site:'DEV-Ort',alternative:'fixed'})
  assert.ok(result.ok,result.message)
  await exportFixture(c,target)
  const copy=openDesk(target,{now:()=>received})
  try {
    assert.equal((await copy.run({action:'inquiry',ref})).inquiry.orderRef,result.order.ref)
    assert.equal((await copy.run({action:'read',ref:result.order.ref})).order.inquiryRef,ref)
  } finally {copy.close()}
  await c.query("DELETE FROM booking_objects WHERE object_key LIKE 'test/inquiries/%'")
  await assert.rejects(exportFixture(c,target+'.broken'),/Ursprungsanfrage fehlt/)
  assert.equal(existsSync(target+'.broken'),false)
})
