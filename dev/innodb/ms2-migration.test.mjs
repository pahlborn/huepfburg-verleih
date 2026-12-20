import {packOrder} from '../../tests/pack-order.mjs'
import assert from 'node:assert/strict'
import {dirname, join} from 'node:path'
import test from 'node:test'
import {received, seed, slot} from '../disposition/examples.mjs'
import {openInnoDesk} from './desk.mjs'
import {connection, startLocal} from './local.mjs'
import {importFixture, install} from './migrate.mjs'
import {migrateDev} from './ms1.mjs'
import {verify22} from './upgrade22.mjs'

const columns = {
  packed_ms: 'bigint', packed_by: 'text', failed_ms: 'bigint', material_ms: 'bigint',
  material_actor: 'text', usage_id: 'text', release_seq: 'bigint'
}
const legacyColumns = 'ref, part, article, idx, held, issued, returned, checked, cleared, issued_ms, returned_ms'
const ref = 'MS2-DEV-MIGRATION'

test('MS2 InnoDB · vorhandene MS1-Positionen migrieren und nach Neustart unverändert lesen', async t => {
  const server = await startLocal()
  const {socket} = server
  let db, desk, at = received
  t.after(async () => {
    try { await desk?.close() }
    finally {
      db?.destroy()
      await server.close()
    }
  })
  const open = () => openInnoDesk({socket, now: () => at})
  const lineRows = async () => (await db.query(`SELECT ${legacyColumns} FROM lag_line ORDER BY ref, idx`))[0]
  async function checkNewColumns() {
    const [metadata] = await db.query(`SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='lag_line'
      ORDER BY ORDINAL_POSITION`)
    assert.deepEqual(metadata.slice(-Object.keys(columns).length), Object.entries(columns).map(([name, type]) => ({
      COLUMN_NAME: name, DATA_TYPE: type, IS_NULLABLE: 'YES', COLUMN_DEFAULT: null
    })))
    const [values] = await db.query(`SELECT ${Object.keys(columns).join(', ')} FROM lag_line ORDER BY ref, idx`)
    assert.equal(values.length, 3)
    assert.ok(values.every(row => Object.values(row).every(value => value === null)))
  }
  function order(result) {
    assert.equal(result.ok, true, `${result.code ?? ''} ${result.message ?? ''}`)
    return result.order
  }

  db = await connection(socket)
  t.diagnostic((await db.query('SELECT VERSION() AS version'))[0][0].version)
  await install(db)
  const fixture = join(dirname(socket), 'ms1-existing.sqlite')
  seed(fixture)
  await importFixture(db, fixture)
  desk = await open()
  const held = order(await desk.run({action: 'reserve', ref, key: 'reserve-ms1', model: 'P', slot,
    kit: true, reason: 'Synthetischer MS1-Bestand'}))
  order(await desk.run({action: 'confirm', ref, key: 'confirm-ms1', version: held.version}))
  at = slot.start
  const packed = await packOrder(c => desk.run(c), ref)
  const booked = order(await desk.run({action: 'issue', ref, key: 'issue-ms1', ...packed}))
  at = slot.end
  order(await desk.run({action: 'return', ref, key: 'partial-return-ms1', version: booked.version,
    positionIds: [JSON.stringify([ref, 'bag-P'])]}))
  // Model the pre-MS2 row shape only after the current service has completed its normal writes.
  await db.query(`UPDATE lag_line SET ${Object.keys(columns).map(name => name + '=NULL').join(', ')} WHERE ref=?`, [ref])
  const returned = order(await desk.run({action: 'read', ref}))
  const before = await lineRows()
  assert.equal(before.length, 3)
  assert.equal(before.filter(line => Number(line.issued_ms) === slot.start).length, 3)
  assert.deepEqual(before.filter(line => line.returned_ms !== null).map(line => Number(line.returned_ms)), [slot.end])
  await desk.close()
  desk = undefined

  // Restore the exact MS1 column set while keeping its real disposition rows.
  await db.query(`ALTER TABLE lag_line ${Object.keys(columns).map(name => `DROP COLUMN ${name}`).join(', ')}`)
  await assert.rejects(verify22(db), /Schema/)
  assert.deepEqual(await lineRows(), before)
  assert.equal(await migrateDev(db), 1)
  assert.equal(await migrateDev(db), 0)
  await checkNewColumns()
  assert.deepEqual(await lineRows(), before)

  await db.end()
  db = undefined
  await server.restart()
  db = await connection(socket)
  await verify22(db)
  await checkNewColumns()
  assert.deepEqual(await lineRows(), before)
  desk = await open()
  const actual = order(await desk.run({action: 'read', ref}))
  assert.equal(actual.version, returned.version)
  assert.deepEqual(actual.lines, returned.lines)
})
