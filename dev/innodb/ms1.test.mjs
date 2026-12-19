import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {connection,startLocal} from './local.mjs'
import {install} from './migrate.mjs'
import {openInnoDesk} from './desk.mjs'
import {verify22} from './upgrade22.mjs'
import {migrateLocal,migrateDev} from './ms1.mjs'
import {openJournal} from '../lager-journal/journal.mjs'
import {draft} from '../lager-ui/pflege/erfassung.mjs'

const date='2026-10-10'
const scenario={asOf:date}
const rights={local:['catalog','stock']}
const read={action:'read',scenario}
const prior=[
  {id:'a',articleId:'legacy',kind:'article',date,fields:{name:'Bestand',number:'X',kind:'Alt',unit:'Stück',
    mode:'single',inspection:{days:37,uses:5,count:'day',reminders:[9,3]},rentCents:3100}},
  {id:'b',articleId:'legacy',kind:'in',date,reason:'Altbestand',part:'old',inventory:'X-01',qty:1,
    locations:[{site:'Halle',place:'Nord',qty:1}]}
]
// Recreate the two pre-MS1 layouts in disposable test instances only.
const suffix={lag_master:['barcode','manufacturer','article_note'],lag_movement:['document_ref','movement_note']}
test('SQLite · vorhandene Werte, ungültige Definitionen und Wiederanlauf',()=>{
  const db=new DatabaseSync(':memory:')
  const journal=openJournal(db,rights)
  journal.batch('local',prior,false,()=>{})
  const before=journal.snapshot(date)
  for(const [table,names] of Object.entries(suffix))
    for(const k of names)db.exec('ALTER TABLE '+table+' DROP COLUMN '+k)
  assert.throws(()=>openJournal(db,rights),/offline/)
  assert.equal(migrateLocal(db),2)
  assert.equal(migrateLocal(db),0)
  assert.deepEqual(openJournal(db,rights).snapshot(date),before)
  db.exec("DELETE FROM lag_component WHERE purpose='M'")
  assert.throws(()=>migrateLocal(db),/Schema/)
  db.close()
})

function form(role){
  const values={name:'Artikel '+role,number:'N-'+role,unit:'Stück',bookingRole:role,qty:'1',
    inventory:'I-'+role,site:'Garage',place:'Fach 1',barcode:'001',manufacturer:'Werk',
    note:'Artikelnotiz',reference:'L-3',movementNote:'Anlieferung',inspection:'months',months:'9'}
  const form=new FormData()
  for(const [k,v] of Object.entries(values))form.set(k,v)
  if(role!=='M')form.set('fit','on')
  return form
}

test('MySQL · Migration mit Bestand, Zuordnung, Neustart und konkurrierende Masken',async t=>{
  const server=await startLocal()
  const {socket}=server
  let db,desk
  t.after(async()=>{await desk?.close();db?.destroy();await server.close()})
  db=await connection(socket)
  t.diagnostic((await db.query('SELECT VERSION() AS version'))[0][0].version)
  await install(db)
  desk=await openInnoDesk({socket})
  const get=()=>desk.stock(read)
  const write=payload=>desk.stock({action:'write',scenario,...payload})
  assert.equal((await get()).catalog.articles.length,0)
  const original=await write({events:prior})
  await desk.close()
  for(const [table,names] of Object.entries(suffix))
    await db.query('ALTER TABLE '+table+' '+names.map(k=>'DROP COLUMN '+k).join(', '))
  await assert.rejects(verify22(db),/Schema/)
  assert.equal(await migrateDev(db),2)
  assert.equal(await migrateDev(db),0)
  desk=await openInnoDesk({socket})
  const before=await get()
  assert.deepEqual(before.catalog,original.catalog)
  assert.deepEqual(before.locations,original.locations)
  assert.deepEqual(before.movements,original.movements)
  const ids={}
  for(const role of ['M','bag','fan']){
    const data=await get(),f=form(role)
    if(role!=='M'){
      f.delete('fit')
      assert.throws(()=>draft(data,null,null,f),/Passung/)
      f.set('fit','on')
    }
    const batch=draft(data,null,null,f)
    if(role==='fan'){
      const bad=structuredClone(batch)
      bad.events[1].inventory='I-bag'
      await assert.rejects(write(bad),/Inventarnummer/)
      assert.equal((await get()).stockVersion,data.stockVersion)
    }
    const saved=await write(batch)
    assert.equal(saved.status,'saved')
    assert.equal((await write(batch)).status,'duplicate')
    ids[role]=[batch.events[0].articleId,batch.events[1].part]
  }
  await desk.close()
  await db.end()
  await server.restart()
  db=await connection(socket)
  desk=await openInnoDesk({socket})
  const data=await get()
  assert.equal(data.movements.length,4)
  for(const [role,[id,part]] of Object.entries(ids)){
    const article=data.catalog.articles.find(x=>x.id===id)
    const [item]=data.scenario.stock[id]
    assert.equal(item.id,part)
    assert.equal(item.inventory,'I-'+role)
    assert.equal(item.qty,1)
    assert.equal(article.bookingRole,role)
    assert.equal(article.note,'Artikelnotiz')
    assert.equal(article.manufacturer,'Werk')
    assert.equal(article.barcode,'001')
    assert.equal(data.movements.find(m=>m.part===part).reference,'L-3')
    assert.equal(data.movements.find(m=>m.part===part).note,'Anlieferung')
    assert.equal(data.summary[id].ready,0)
    if(role!=='M') assert.deepEqual(item.equipment,['M-'+role])
  }
  const edits=['A','B'].map(note=>({stockVersion:data.stockVersion,events:[
    {kind:'edit',id:'change-'+note,articleId:'legacy',date,fields:{note}}]}))
  const preview=await desk.stock({...edits[0],action:'preview',scenario})
  assert.equal(preview.stockVersion,data.stockVersion)
  const results=await Promise.allSettled(edits.map(write))
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  assert.equal(results.find(x=>x.status==='rejected').reason.code,'CONFLICT')
  const winner=edits[results.findIndex(x=>x.status==='fulfilled')]
  assert.equal((await write(winner)).status,'duplicate')
  const after=await get()
  assert.equal(after.movements.length,4)
  assert.deepEqual(after.catalog.articles[0],{...original.catalog.articles[0],note:winner.events[0].fields.note})
  assert.deepEqual(after.locations,data.locations)
})
