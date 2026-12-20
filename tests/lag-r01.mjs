import {packOrder} from './pack-order.mjs'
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
  const duplicate=structuredClone(mapping)
  const fan=duplicate.find(x=>x.role==='fan')
  fan.equipment.push({...fan.equipment[0],slots:['P-fan']})
  await assert.rejects(migrateLegacy(c,{...options,mapping:duplicate}),/Einzelzuordnung/)
  assert.deepEqual(await proof(c,database),original)
  const swapped=mapping.map(m=>({...m,role:({P:'wind',wind:'P'})[m.role]??m.role}))
  await assert.rejects(migrateLegacy(c,{...options,mapping:swapped}),/Rolle/)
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

// Additional service test. Browser acceptance from an empty store is separate.
test('B03-A-01 · MySQL, freie Nummern, fehlender und gemeinsam knapper Windmesser',async t=>{
  const {install}=await import('../dev/innodb/migrate.mjs')
  const server=await startLocal()
  let c=await connection(server.socket),at=received
  const desk=()=>openInnoDesk({socket:server.socket,now:()=>at})
  const a=await desk(),b=await desk()
  t.after(async()=>{await a.close();await b.close();c.destroy();await server.close()})
  await install(c)
  const scenario={asOf:'2027-05-01',from:slot.pack,to:slot.ready}
  const read=()=>a.stock({action:'read',scenario})
  assert.deepEqual((await read()).catalog.articles,[])
  const events=[],ids={},parts={}
  const add=(role,qty,slots=[])=>{
    const articleId=ids[role]=crypto.randomUUID()
    const mode=qty===1?'single':'bulk'
    const send=(kind,values)=>events.push({kind,id:crypto.randomUUID(),date:scenario.asOf,articleId,...values})
    send('article',{fields:{name:'Bezeichnung '+articleId.slice(0,5),number:'Privat '+articleId,
      unit:'Stück',kind:'Frei',mode,inspection:null,bookingRole:role}})
    for(const keys of slots.length?slots:[null]) {
      const part=parts[role]=crypto.randomUUID()
      send('in',{part,qty,reason:'Test',...mode==='single'&&{inventory:'Mein Teil '+part},
        ...keys&&{equipment:keys},locations:[{site:'Test',place:'Fach',qty}]})
    }
  }
  for(const role of ['M','P','C']) add(role,1)
  add('bag',1,[['M-bag'],['P-bag'],['C-bag']])
  add('fan',1,[['M-fan','P-spare','C-spare'],['P-fan','C-fan']])
  add('mat',11)
  add('vest',4)
  const write=()=>a.stock({action:'write',events:events.splice(0),scenario})
  await write()
  const request=model=>({action:'reserve',ref:'Probe-'+model,key:'Beleg-'+model,slot,model,kit:true,fullSet:true,reason:'Test'})
  const absent=await a.run(request('M'))
  assert.equal(absent.ok,false)
  assert.match(absent.message,/wind/i)
  assert.equal((await c.query('SELECT * FROM lag_reservation'))[0].length,0)
  const alone=await a.run({...request('M'),fullSet:false,preview:true})
  assert.equal(alone.order.lines.length,3)
  add('wind',1)
  await write()
  await c.end()
  await server.restart()
  c=await connection(server.socket)
  for(const model of ['M','P','C']) {
    const r=await a.run({...request(model),preview:true})
    assert.ok(r.ok,r.message)
    const actual=Object.fromEntries(r.order.lines.map(l=>[l.id,l.held]))
    assert.deepEqual(actual,{[ids[model]]:1,[ids.bag]:1,[ids.fan]:1,[ids.mat]:model==='M'?5:6,[ids.vest]:2,[ids.wind]:1})
  }
  const both=await Promise.all([a.run(request('P')),b.run(request('M'))])
  assert.equal(both.filter(r=>r.ok).length,1,JSON.stringify(both))
  const {model,ref}=both.find(r=>r.ok).order
  assert.ok((await a.run(request(model))).ok)
  const rows=async()=> (await c.query('SELECT * FROM lag_line WHERE ref=?',[ref]))[0]
  assert.equal((await rows()).length,6)
  assert.equal((await read()).summary[ids.wind].free,0)
  let version=1
  const step=async(action,values={})=>{
    const r=await a.run({action,ref,version,key:'step-'+version,...values})
    assert.ok(r.ok,r.message)
    version=r.order.version
  }
  await step('confirm')
  at=slot.start
  const packed=await packOrder(c=>a.run(c),ref)
  version=packed.version
  const {positionIds}=packed
  await step('issue',{positionIds})
  assert.equal((await read()).summary[ids.wind].total,1)
  assert.equal((await read()).summary[ids.wind].free,0)
  await step('return',{positionIds:[JSON.stringify([ref,parts.mat])],qty:2})
  assert.equal((await rows()).find(r=>String(r.part)===parts.mat).returned,2)
  await step('return',{positionIds})
  const setState=async state=>{
    events.push({kind:'state',articleId:ids.wind,part:parts.wind,date:'2027-06-10',id:crypto.randomUUID(),state,reason:'Test'})
    await write()
  }
  await setState('defect')
  const inspection={positionIds,clean:true,dry:true,passed:true,reason:'Kontrolle'}
  const attempt=()=>a.run({action:'check',key:'blocked',ref,version,...inspection})
  assert.equal((await attempt()).ok,false)
  await setState('ready')
  assert.equal((await attempt()).ok,false)
  events.push({kind:'inspect',articleId:ids.wind,part:parts.wind,date:'2027-06-10',id:crypto.randomUUID(),result:'pass'})
  await write()
  await step('check',inspection)
  await step('release',{positionIds})
  assert.ok((await rows()).every(r=>r.held===r.cleared))
  at=slot.ready+1
  const after=await b.stock({action:'read',scenario:{asOf:'2027-06-10',from:at,to:at+60000}})
  assert.equal(after.summary[ids.wind].free,1)
})

test('Argus · Zuordnung am Packtag muss über das gesamte Mietfenster gelten',async t=>{
  const {seed}=await import('../dev/disposition/examples.mjs')
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const folder=mkdtempSync(join(tmpdir(),'lag-window-'))
  const file=join(folder,'window.db')
  seed(file)
  const db=new DatabaseSync(file)
  t.after(()=>{db.close();rmSync(folder,{recursive:true})})
  const j=openJournal(db,{a:['catalog']})
  const bind=(date,n,equipment)=>j.write('a',{id:date+n,articleId:'fan',date,kind:'inventory',part:'fan-'+n,
    number:'INV-fan-'+n,equipment})
  bind('2027-06-01',1,['C-fan'])
  bind('2027-06-01',2,['M-fan','P-fan','C-spare'])
  const d=openDispatch(db,{now:()=>received})
  const request={action:'reserve',ref:'P',key:'P',model:'P',kit:true,slot}
  assert.equal(d.preview(request).fan,'fan-2')
  bind('2027-06-11',2,['M-fan','C-spare'])
  assert.throws(()=>d.preview({...request,slot:{...slot,end:slot.end+86400000,ready:slot.ready+86400000}}),{code:'CONFLICT'})
  assert.equal(d.run(request).fan,'fan-2')
})

test('Mehrfachzuordnung im Artikelstamm, Integrität, Stichtag und Rechte',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const j=openJournal(db,{a:['stock','catalog'],s:['stock']})
  const send=(day,kind,values,actor='a')=>j.write(actor,{kind,id:day+kind,date:'2027-01-0'+day,articleId:'x',...values})
  const assignments=['S1','S2','M','P'].map((id,i)=>({type:i<2?'set':'model',id,qty:i+1,purpose:'Beispiel',compatibleOnly:i===3}))
  send(1,'article',{fields:{number:'A',kind:'Z',name:'X',unit:'Stück',mode:'single',bookingRole:'fan',inspection:null,assignments}})
  const part={part:'x1',inventory:'A1',qty:1,reason:'Test'}
  const equipment=['M-fan']
  assert.throws(()=>send(2,'in',{...part,equipment},'s'),/Schreibberechtigung/)
  send(2,'in',part)
  assert.throws(()=>send(3,'out',{...part,qty:-1,equipment}),/Schreibberechtigung/)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM lag_equipment').get().n,0)
  for(const entry of [assignments[0],{...assignments[0],id:'XY'},{...assignments[0],qty:0}])
    assert.throws(()=>send(3,'edit',{fields:{assignments:[...assignments,entry]}}),/Zuordnung/)
  send(4,'edit',{fields:{assignments:[]}})
  send(3,'edit',{fields:{name:'Änderung'}})
  const a=day=>j.snapshot('2027-01-0'+day).catalog.articles[0]
  assert.deepEqual(a(3).assignments.sort((x,y)=>x.qty-y.qty),assignments)
  assert.deepEqual(a(4).assignments??[],[])
  assert.equal(j.snapshot('2027-01-03').scenario.stock.x[0].qty,1)
  assert.throws(()=>db.exec("DELETE FROM lag_set WHERE offer='S2'"))
})

test('Abgang vor späterer Einzelzuordnung rollt vollständig zurück',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const j=openJournal(db,{a:['stock','catalog']})
  const send=(day,kind,v)=>j.write('a',{id:day+kind,kind,date:'2027-01-0'+day,articleId:'x',...v})
  send(1,'article',{fields:{number:'A',kind:'Z',name:'X',unit:'Stück',mode:'single',bookingRole:'fan'}})
  send(1,'in',{part:'p',inventory:'A',qty:1,reason:'Test',equipment:['M-fan']})
  send(3,'inventory',{part:'p',number:'B',equipment:['P-fan']})
  assert.throws(()=>send(2,'out',{part:'p',qty:-1,reason:'Test'}),/Einzelzuordnung/)
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE id='2out'").get().n,0)
  assert.equal(j.snapshot('2027-01-03').scenario.stock.x[0].qty,1)
  send(4,'out',{part:'p',qty:-1,reason:'Test'})
  assert.equal(j.snapshot('2027-01-04').catalog.equipment.length,0)
})

test('MySQL · inaktive und ausgetauschte Mengenprüfung erkennen',async t=>{
  const {install}=await import('../dev/innodb/migrate.mjs')
  const {verifyLag}=await import('../dev/innodb/verify-lag.mjs')
  const server=await startLocal()
  const c=await connection(server.socket)
  t.after(async()=>{c.destroy();await server.close()})
  await install(c)
  await verifyLag(c)
  const [[{v}]]=await c.query('SELECT VERSION() AS v')
  if(/mariadb/i.test(v)) return
  await c.query('ALTER TABLE lag_component ALTER CHECK lag_component_chk_1 NOT ENFORCED')
  await assert.rejects(verifyLag(c),/lag_component/)
  await c.query('ALTER TABLE lag_component DROP CHECK lag_component_chk_1, ADD CHECK(qty>=0)')
  await assert.rejects(verifyLag(c),/lag_component/)
})

test('Altübernahme verweigert bereits ausgebuchte Ausrüstung ohne Teilimport',async t=>{
  const {openJournal:old}=await legacyModule('lager-journal/journal')
  const {convertLocal}=await import('../dev/innodb/legacy-lag.mjs')
  const source=new DatabaseSync(':memory:'),target=new DatabaseSync(':memory:')
  t.after(()=>{source.close();target.close()})
  const j=old(source,{a:['catalog','stock']})
  const send=(day,kind,v)=>j.write('a',{id:day+kind,kind,date:'2027-01-0'+day,articleId:'x',...v})
  send(1,'article',{fields:{number:'A',kind:'Z',name:'X',unit:'Stück',mode:'single'}})
  send(1,'in',{part:'p',inventory:'A',qty:1,reason:'Test'})
  send(2,'out',{part:'p',qty:-1,reason:'Test'})
  assert.throws(()=>convertLocal(source,target,[{article:'x',role:'fan',equipment:[{part:'p',slots:['M-fan']}]}]),/ausgebuchtes Einzelstück/)
  assert.equal(target.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name='lag_article'").get().n,0)
  assert.equal(source.prepare('SELECT COUNT(*) AS n FROM events').get().n,3)
})

test('Rückdatierter Mengenabgang trotz späterem Mengenabgang möglich',t=>{
  const j=openJournal(':memory:',{a:['catalog','stock']})
  t.after(()=>j.close())
  const send=(day,kind,v)=>j.write('a',{id:day+kind,kind,date:'2027-01-0'+day,articleId:'x',...v})
  send(1,'article',{fields:{number:'A',kind:'Z',name:'X',unit:'Stück',mode:'bulk'}})
  send(1,'in',{part:'p',qty:10,reason:'Test'})
  send(3,'out',{part:'p',qty:-1,reason:'Test'})
  send(2,'out',{part:'p',qty:-2,reason:'Test'})
  assert.equal(j.snapshot('2027-01-03').scenario.stock.x[0].qty,7)
})

test('Verspätetes Wecksignal ist keine SQL-Antwort', {timeout:10000},async t=>{
  const {Worker}=await import('node:worker_threads')
  const {once}=await import('node:events')
  const signal=new Int32Array(new SharedArrayBuffer(4))
  const worker=new Worker(new URL('../dev/innodb/command.mjs',import.meta.url),{
    workerData:{at:received,method:'stock',input:{action:'read',scenario:{asOf:'2027-05-01'}},signal}})
  t.after(()=>worker.terminate())
  const [request]=await once(worker,'message')
  assert.ok(request.statement,JSON.stringify(request))
  const reply=once(worker,'message')
  const {setTimeout:pause}=await import('node:timers/promises')
  for(let i=0;i<5;i++){
    await pause(5)
    Atomics.notify(signal,0)
  }
  worker.postMessage({error:{code:'TEST',message:'Geprüfte Antwort'}})
  Atomics.store(signal,0,1)
  Atomics.notify(signal,0)
  const [response]=await reply
  assert.match(JSON.stringify(response),/Geprüfte Antwort/)
})

test('Set oder Burg nur einmal je Stamm, auch bei rückdatierter Änderung',t=>{
  for(const [role,id,type] of [['mat','S1','set'],['wind','S1','set'],['vest','S1','set'],['noise','noise','set'],['M','M','model']]){
    const j=openJournal(':memory:',{a:['catalog']})
    t.after(()=>j.close())
    const send=(day,kind,fields)=>j.write('a',{id:day+kind,kind,date:'2027-01-0'+day,articleId:'x',fields})
    const assignments=[{type,id,qty:1,purpose:'Test',compatibleOnly:true}]
    const base={number:'A',kind:'Z',name:'X',unit:'Stück',mode:['wind','M'].includes(role)?'single':'bulk'}
    assert.throws(()=>send(1,'article',{...base,bookingRole:role,assignments}),/Stückliste/)
    send(1,'article',base)
    send(3,'edit',{bookingRole:role})
    assert.throws(()=>send(4,'edit',{assignments}),/Stückliste/)
    assert.throws(()=>send(2,'edit',{assignments}),/Stückliste/)
    assert.equal(j.snapshot('2027-01-02').catalog.articles[0].assignments,undefined)
    assert.equal(j.snapshot('2027-01-04').catalog.roles[role],'x')
    send(5,'edit',{bookingRole:'',assignments})
    assert.deepEqual(j.snapshot('2027-01-05').catalog.articles[0].assignments,assignments)
  }
})
