import {layout} from '../dev/lager-journal/schema.mjs'
// #72 · Only synthetic private MariaDB instances, never a configured host.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {upgrade22,rollback22,verify22} from '../dev/innodb/upgrade22.mjs'

const database='hb_dev18'
const orderKey='test/orders/'+'a'.repeat(64)
const released={test:true,status:'aufgehoben',reference:'TEST-'+randomUUID(),s:{slug:'mini-zirkus'}}
const oldSchema=readFileSync(new URL('../deploy/netcup/schema.sql',import.meta.url),'utf8')
async function fixture(t,restart=false) {
  const instance=await startLocal()
  let c=await connection(instance.socket)
  t.after(async()=>{c.destroy();await instance.close()})
  await c.query(oldSchema)
  if(restart) return {c,async reconnect(){
    await c.end()
    await instance.restart()
    c=await connection(instance.socket)
    return c
  }}
  return c
}
const objects=async c=>(await c.query('SELECT * FROM booking_objects ORDER BY object_key'))[0]
const put=(c,key,value)=>c.execute('INSERT INTO booking_objects VALUES (?,?,?)',
  [key,Buffer.isBuffer(value)?value:JSON.stringify(value),randomUUID()])

test('022 · isolated old database, additive migration, restart, logical rollback, reactivation',async t=>{
  let {c,reconnect}=await fixture(t,true)
  t.diagnostic((await c.query('SELECT VERSION() AS version'))[0][0].version)
  await put(c,orderKey,released)
  await put(c,'submission-lock/'+orderKey,{})
  await put(c,'test/holds/mini-zirkus',{version:2,entries:[]})
  await put(c,'terms/historical',Buffer.from([0,254,255]))
  const before=await objects(c)
  await assert.rejects(upgrade22(c,{database:'other'}),/Ziel/)
  await c.beginTransaction()
  await assert.rejects(upgrade22(c,{database}),/Transaktionszustand/)
  await c.rollback()
  assert.equal((await c.query('SHOW TABLES'))[0].length,1)
  const {fingerprint,rows}=await upgrade22(c,{database})
  assert.equal(rows,4)
  c=await reconnect()
  assert.equal((await c.query('SHOW TABLES'))[0].length,13+Object.keys(layout).length)
  await verify22(c)
  assert.deepEqual(await objects(c),before)
  await assert.rejects(upgrade22(c,{database}),/Bereits aktiv/)
  await assert.rejects(rollback22(c,{database,fingerprint:'wrong'}),/Buchungsänderungen/)
  await verify22(c)
  await rollback22(c,{database,fingerprint})
  await assert.rejects(verify22(c),/nicht aktiviert/)
  assert.deepEqual(await objects(c),before)
  assert.equal((await upgrade22(c,{database})).fingerprint,fingerprint)
  await put(c,'terms/added','changed')
  await assert.rejects(rollback22(c,{database,fingerprint}),/Buchungsänderungen/)
  await c.query("INSERT INTO dis_blocks VALUES ('block','{}')")
  await assert.rejects(rollback22(c,{database,fingerprint}),/Bestandsänderungen/)
  await verify22(c)
  assert.equal((await objects(c)).length,5)
})

test('022 · unresolved legacy records cannot activate an empty inventory',async t=>{
  const c=await fixture(t)
  for(const [key,value] of [
    [orderKey,{...released,status:'gebucht'}],[orderKey,{...released,releasePending:true}],
    [orderKey,{...released,payment:{status:'open'}}],[orderKey,Buffer.from('bad')],
    ['test/holds/mini-zirkus',[]],['test/holds/partyburg',{version:2,entries:[{reference:'TEST-1'}]}],
    ['test/inquiries/old',{status:'converted'}],['submission-lock/'+orderKey,{until:9999999999999}],
    ['live/orders/old',{}]
  ]) {
    await put(c,key,value)
    const before=await objects(c)
    await assert.rejects(upgrade22(c,{database}),/Altbestand|Falscher Datenbestand/)
    assert.deepEqual(await objects(c),before)
    await assert.rejects(verify22(c),/nicht aktiviert/)
    await c.execute('DELETE FROM booking_objects WHERE object_key=?',[key])
  }
  await upgrade22(c,{database})
  await verify22(c)
})

test('022 · incompatible schema, duplicate indexes and unknown version stop activation',async t=>{
  const c=await fixture(t)
  await c.query('ALTER TABLE booking_objects MODIFY object_key VARBINARY(120) NOT NULL')
  await assert.rejects(upgrade22(c,{database}),/booking_objects/)
  assert.equal((await c.query('SHOW TABLES'))[0].length,1)
  await c.query('ALTER TABLE booking_objects MODIFY object_key VARBINARY(512) NOT NULL')
  await c.query('CREATE TABLE hb_gate (id INT PRIMARY KEY, version INT NOT NULL) ENGINE=InnoDB')
  await c.query('INSERT INTO hb_gate VALUES(1,99)')
  await assert.rejects(upgrade22(c,{database}),/Schemaversion/)
  await c.query('UPDATE hb_gate SET version=0')
  await c.query('CREATE TRIGGER hb_legacy BEFORE UPDATE ON hb_gate FOR EACH ROW SET NEW.version=1')
  await assert.rejects(upgrade22(c,{database}),/Trigger/)
  await c.query('DROP TRIGGER hb_legacy')
  await upgrade22(c,{database})
  await c.query('ALTER TABLE events ADD UNIQUE KEY extra_key (effective)')
  await assert.rejects(verify22(c),/events/)
})
