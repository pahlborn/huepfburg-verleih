import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {received,slot} from '../dev/disposition/examples.mjs'
import {openDispatch} from '../dev/disposition/service.mjs'
import {openJournal} from '../dev/lager-journal/journal.mjs'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {migrateLegacy,proof} from '../dev/innodb/legacy-lag.mjs'
import {layouts,verify22} from '../dev/innodb/upgrade22.mjs'
import {openInnoDesk} from '../dev/innodb/desk.mjs'
import {legacyModule,exampleMapping} from './legacy20.mjs'

test('Argus · Belegwiederholung und fehlende Komponente',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const j=openJournal(db,{a:['catalog','stock']})
  for(const [role,qty] of [['P',1],['mat',6],['vest',2],['wind',1]]) {
    const articleId='freie-id-'+role,date='2027-01-01',single=qty===1
    j.write('a',{id:'a'+role,articleId,date,kind:'article',fields:{number:'Eigene Nummer '+role,
      name:'Anderer Name',unit:'Stück',kind:'Frei',mode:single?'single':'bulk',inspection:null,bookingRole:role}})
    j.write('a',{id:'p'+role,articleId,date,kind:'in',qty,reason:'Test',part:'individuell-'+role,...single&&{inventory:role}})
  }
  const dispatch=openDispatch(db,{now:()=>received})
  const request={action:'reserve',ref:'r',model:'P',fullSet:true,key:'a',reason:'Test',slot}
  const result=dispatch.run(request)
  assert.deepEqual(result.lines.map(l=>l.held).sort(),[1,1,2,6])
  assert.deepEqual(dispatch.run(request),result)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM lag_line').get().n,4)
  assert.throws(()=>db.exec('DELETE FROM lag_article'))
  assert.throws(()=>db.exec('UPDATE lag_line SET issued=held+1'))
  db.exec("DELETE FROM lag_component WHERE model='P' AND purpose='mat'")
  assert.throws(()=>dispatch.run({...request,ref:'b',key:'b'}),/Stückliste/)
})

test('Argus · historische Rolle und spätere Felder bleiben erhalten',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const journal=openJournal(db,{a:['catalog','stock']})
  const send=(day,kind,values)=>journal.write('a',{kind,id:day+kind,date:'2027-01-0'+day,articleId:'x',...values})
  send(1,'article',{fields:{number:'A',kind:'Z',name:'X',unit:'Stück',mode:'single',bookingRole:'P',inspection:null}})
  send(1,'in',{part:'xx',inventory:'X',qty:1,reason:'Test'})
  send(3,'state',{part:'xx',state:'defect',reason:'Test'})
  send(4,'edit',{fields:{name:'Später',bookingRole:''}})
  send(2,'state',{part:'xx',state:'ready',reason:'Test'})
  send(2,'edit',{fields:{name:'Früher'}})
  const old=journal.snapshot('2027-01-02'),now=journal.snapshot('2027-01-04')
  assert.equal(old.catalog.roles.P,'x')
  assert.equal(now.catalog.roles.P,undefined)
  assert.equal(now.catalog.articles[0].name,'Später')
  assert.equal(now.scenario.stock.x[0].state,'defect')
  db.exec("UPDATE events SET body='invalid'")
  assert.equal(journal.snapshot('2027-01-04').scenario.stock.x[0].state,'defect')
})

test('Version 1 · Sicherung, Kopie, Abbruch, Übernahme, Neustart und Rückweg',async t=>{
  const {seed:oldSeed}=await legacyModule('disposition/examples')
  const {openDesk}=await legacyModule('disposition/desk')
  const server=await startLocal()
  let c=await connection(server.socket)
  const path=join(dirname(server.socket),'legacy.db')
  t.after(async()=>{c.destroy();await server.close()})
  oldSeed(path,{mats:11})
  const previous=openDesk(path,{now:()=>received})
  const saved=await previous.run({action:'reserve',ref:'Alt-P',model:'P',mats:6,kit:true,key:'v1',reason:'Test',slot})
  assert.ok(saved.ok,saved.message)
  await previous.close()
  const src=new DatabaseSync(path,{readOnly:true})
  const backup={}
  for(const table of Object.keys(layouts)) if(table!=='hb_gate')
    backup[table]=src.prepare('SELECT * FROM '+table).all()
  src.close()
  const load=async()=>{
    for(const file of ['deploy/netcup/schema.sql','dev/innodb/schema.sql'])
      for(const sql of readFileSync(file,'utf8').split(';')) if(sql.trim()) await c.query(sql)
    await c.query('INSERT INTO hb_gate VALUES(1,1)')
    for(const [name,rows] of Object.entries(backup))
      for(const row of rows) await c.execute('INSERT INTO '+name+' VALUES ('+Object.keys(row).map(()=>'?')+')',Object.values(row))
  }
  await load()
  const database='hb_dev18'
  const original=await proof(c,database)
  const mapping=exampleMapping(backup.events)
  const options={database,digest:original.digest,mapping}
  await assert.rejects(migrateLegacy(c,{...options,mapping:[]}),/Altartikel/)
  assert.deepEqual(await proof(c,database),original)
  const report=await migrateLegacy(c,options)
  assert.equal(report.orders,1)
  assert.equal(report.events,backup.events.length)
  assert.deepEqual(report.exceptions,[])
  await c.end()
  await server.restart()
  c=await connection(server.socket)
  await verify22(c)
  const d=await openInnoDesk({socket:server.socket,now:()=>received})
  const result=await d.run({action:'read',ref:'Alt-P'})
  await d.close()
  assert.ok(result.ok,result.message)
  assert.deepEqual(result.order.lines.map(l=>[l.id,l.part,l.held]),saved.order.lines.map(l=>[l.id,l.part,l.held]))
  await assert.rejects(migrateLegacy(c,options))
  // Check restoration by loading the same frozen source into a fresh isolated instance.
  const restore=await startLocal()
  const target=c
  try {
    c=await connection(restore.socket)
    await load()
    assert.deepEqual(await proof(c,database),original)
    t.diagnostic(JSON.stringify({counts:original.counts,report}))
  } finally {if(c!==target)c.destroy();c=target;await restore.close()}
})
