import {packOrder} from './pack-order.mjs'
import {legacyOrder} from './legacy20.mjs'
// #55 · packaged POST /api/bestellen through openDesk, no adapter shortcut.
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {openDesk} from '../dev/disposition/desk.mjs'
import {sample} from '../dev/disposition/online.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {instant} from '../dev/lager/berlin.mjs'

function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'hb16-entry-'))
  const path=join(dir,'dev.db')
  seed(path,{mats:6})
  let at=received
  const desk=openDesk(path,{now:()=>at})
  const db=new DatabaseSync(path,{readOnly:true})
  t.after(()=>{db.close();desk.close();rmSync(dir,{recursive:true})})
  function rows(prefix) {
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='booking_objects'").get()) return []
    return db.prepare('SELECT body FROM booking_objects WHERE object_key GLOB ?').all(prefix+'*')
      .map(row=>JSON.parse(row.body))
  }
  async function run(cmd,code) {
    const result=await desk.run(cmd)
    assert.equal(result.ok,!code,cmd.action+' '+(result.message??''))
    assert.equal(result.code,code)
    return result
  }
  const calendar=async plan=>(await run({action:'calendar',from:plan.pack,to:plan.ready})).orders
  return {run,rows,calendar,path,desk,db,setTime:value=>{at=value}}
}

for(const model of ['M','P','C']) for(const delivery of [false,true]) {
  test('D01 R02 · '+model+' · '+(delivery?'Lieferung':'Selbstabholung')+' bis zum Kalender',async t=>{
    const {run,rows,calendar}=setup(t)
    const plan={...slot,delivery,collection:delivery}
    const payload=await sample(model,plan)
    const request={action:'online',payload,slot:plan}
    const {receipt,order}=await run(request)
    const [saved]=rows('test/orders/')
    assert.equal(receipt.reference,saved.reference)
    assert.equal(order.ref,saved.reference)
    assert.equal(order.source,'online')
    assert.deepEqual(order.slot,plan)
    assert.deepEqual(order.originalClock,saved.review.clock)
    assert.equal(order.clock.receivedAt,received)
    assert.equal(order.dueAt,instant('2027-05-04T10:00'))
    assert.equal(order.clock.dueAt,saved.review.clock.dueAt)
    assert.equal(order.status,'held')
    assert.deepEqual(Object.fromEntries(order.lines.map(l=>[l.id,l.held])),
      {[model]:1,bag:1,fan:1,mat:model==='M'?5:6,wind:1,vest:2})
    assert.equal((await run(request)).order.ref,saved.reference)
    assert.deepEqual(await calendar(plan),[order])
    assert.equal(rows('dev/calendar/').length,1)
    assert.equal(rows('dev/mail/').length,2)
    assert.equal(rows('test/holds/')[0].entries.length,1)
    assert.equal(JSON.stringify(order).includes(payload.values.email),false)
  })
}

test('A04 · alte Eigenabsicherung bleibt geschützt, neuer Direktwunsch erfordert Neuauswahl',async t=>{
  const {run,rows,path}=setup(t)
  const payload=await sample('P',slot,[],{surface:'hartflaeche',paymentMethod:'direct'})
  await run({action:'online',payload,slot},'RESELECT')
  assert.deepEqual(rows('test/orders/'),[])
  const migrated=join(dirname(path),'converted.db')
  const order=await legacyOrder(migrated,{action:'online',payload,slot})
  const migratedDesk=openDesk(migrated,{now:()=>received})
  t.after(()=>migratedDesk.close())
  async function checkOld(cmd,code) {
    const r=await migratedDesk.run(cmd)
    assert.equal(r.code,code,r.message)
    assert.equal(r.ok,!code)
    return r
  }

  const db=new DatabaseSync(migrated,{readOnly:true})
  t.after(()=>db.close())
  const {ref,version}=order
  assert.equal(order.safety.verified,false)
  assert.equal(db.prepare("SELECT * FROM booking_objects WHERE object_key GLOB 'dev/payment/*'").all().length,0)
  await checkOld({action:'confirm',key:'early',ref,version},'CONFLICT')
  const proof=await checkOld({action:'verify',safety:true,key:'inspect',ref,version,site:'DEV',model:'P',reason:'DEV-Beleg'})
  assert.equal(proof.order.safety.verified,true)
  const done=await checkOld({action:'confirm',key:'go',ref,version:proof.order.version})
  assert.equal(done.order.status,'booked')
  assert.equal(JSON.parse(db.prepare("SELECT body FROM booking_objects WHERE object_key GLOB 'test/orders/*'").get().body).status,'gebucht')
})

test('Ungeklärter Ballast bei Set 2 stoppt Auftrag, Bestandsbindung und Folgeaufträge',async t=>{
  const {run,rows,calendar}=setup(t)
  const payload=await sample('M',slot,['safety-set-2'],{surface:'hartflaeche'})
  await run({action:'online',payload,slot},'RESELECT')
  assert.deepEqual(await calendar(slot),[])
  for(const key of ['test/orders/','test/holds/','dev/']) assert.deepEqual(rows(key),[])
})

test('Direkter Checkout bindet Material einmalig und simuliert keinen Zahlungseingang',async t=>{
  const {run,rows,calendar}=setup(t)
  const payload=await sample('M',slot,[],{paymentMethod:'direct'})
  const request={action:'online',payload,slot}
  const {receipt,order}=await run(request)
  assert.equal(receipt.checkout,true)
  assert.equal((await run(request)).order.ref,order.ref)
  assert.equal((await calendar(slot)).length,1)
  assert.equal(order.status,'held')
  assert.equal(rows('dev/payment/').length,1)
  assert.equal(rows('dev/payment/')[0].status,'open')
  assert.equal(rows('test/orders/')[0].status,'reserviert')
})

for(const action of ['reject','cancel']) test('Freigabe · '+action+' mit Wiederholung und Neubelegung',async t=>{
  const {run,rows}=setup(t)
  const payload=await sample('P',slot)
  const request={action:'online',payload,slot}
  let {order}=await run(request)
  const {ref}=order
  if(action==='cancel') order=(await run({action:'confirm',key:'ok',ref,version:order.version})).order
  const stop={action,key:'stop',ref,version:order.version,reason:'DEV'}
  await run(stop)
  await run(stop)
  assert.equal((await run(request)).order.status,'cancelled')
  assert.equal(rows('test/orders/')[0].status,'aufgehoben')
  assert.deepEqual(rows('test/holds/')[0].entries,[])
  assert.equal(rows('dev/calendar/'+ref)[0].status,'cancelled')
  const next=await run({...request,payload:await sample('P',slot)})
  assert.notEqual(next.order.ref,ref)
  assert.equal(rows('test/holds/')[0].entries.length,1)
})

test('Umbuchung · Auftrag, Lager und lokaler Kalender wechseln gemeinsam, Eingang unverändert',async t=>{
  const {run,rows,calendar}=setup(t)
  const payload=await sample('C',slot)
  const {order}=await run({action:'online',payload,slot})
  const {ref,version}=order
  const confirmed=await run({action:'confirm',key:'ok',ref,version})
  const next=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+86400000:v]))
  const moved=await run({action:'move',ref,version:confirmed.order.version,key:'move',slot:next,logisticsChecked:true})
  assert.deepEqual(await calendar(slot),[])
  assert.deepEqual(await calendar(next),[moved.order])
  const [saved]=rows('test/orders/')
  assert.deepEqual(saved.s,payload.selection)
  assert.deepEqual(saved.review.clock,order.originalClock)
  assert.deepEqual(saved.disposition.slot,next)
  assert.equal(saved.disposition.version,moved.order.version)
  assert.deepEqual(rows('test/holds/')[0].entries,[{reference:ref,date:'2027-06-11',endDate:'2027-06-11'}])
  assert.equal(rows('dev/calendar/'+ref)[0].start.date,'2027-06-11')
  await run({action:'online',payload:await sample('C',next),slot:next},'CONFLICT')
  await run({action:'online',payload:await sample('C',slot),slot})
})

test('Abbruch nach Worker-Versand und Bestandsbindung · ein atomarer Neustart mit demselben Schlüssel',async t=>{
  const {path,run,rows,calendar}=setup(t)
  const db=new DatabaseSync(path)
  t.after(()=>db.close())
  const request={action:'online',payload:await sample('M',slot),slot}
  const count=table=>db.prepare('SELECT count(*) n FROM '+table).get().n
  const journal=count('events')
  db.exec(`CREATE TRIGGER simulated_fault BEFORE INSERT ON local_calendar
    WHEN EXISTS(SELECT 1 FROM booking_objects WHERE object_key GLOB 'dev/mail/*')
      AND EXISTS(SELECT 1 FROM dis_orders)
      AND EXISTS(SELECT 1 FROM business)
    BEGIN SELECT RAISE(ABORT,'DEV-Abbruch'); END;`)
  const failed=await openAndRun()
  assert.equal(failed.ok,false)
  assert.match(failed.message,/DEV-Abbruch/)
  for(const name of ['booking_objects','business','local_calendar','local_mail','web_receipts','dis_orders','dis_log','dis_keys'])
    assert.equal(count(name),0,name)
  assert.deepEqual(await calendar(slot),[])
  db.exec('DROP TRIGGER simulated_fault')
  const {order}=await run(request)
  assert.deepEqual((await openAndRun()).order,order)
  assert.equal(count('events'),journal)
  assert.equal(rows('dev/mail/').length,2)
  assert.equal(count('local_mail'),0)
  for(const name of ['business','local_calendar','web_receipts','dis_orders','dis_log']) assert.equal(count(name),1,name)
  const business=JSON.parse(db.prepare('SELECT body FROM business WHERE ref=?').get(order.ref).body)
  assert.deepEqual(rows('test/orders/')[0].disposition,business)
  async function openAndRun(){
    const other=openDesk(path,{now:()=>received})
    try {return await other.run(request)} finally {other.close()}
  }
})

test('Argus · Kundenzeitfenster gegen konkreten Plan prüfen',async t=>{
  const {run,calendar}=setup(t)
  const payload=await sample('P',slot,undefined,{timeSlot:'nachmittag'})
  await run({action:'online',payload,slot},'CONFLICT')
  assert.deepEqual(await calendar(slot),[])
  const start=instant('2027-06-10T15:00')
  await run({action:'online',payload,slot:{...slot,start,party:start+3600000}})
})

test('Argus · offener Checkout erlaubt weder Bestätigung noch erneute Vergabe',async t=>{
  const {run,rows}=setup(t)
  const payload=await sample('P',slot,undefined,{paymentMethod:'direct'})
  const {order:{ref,version}}=await run({action:'online',payload,slot})
  for(const action of ['confirm','reject','cancel'])
    await run({action,key:action,ref,version,reason:'Probe'},'CONFLICT')
  await run({action:'reserve',ref:'Folge',key:'new',model:'P',slot},'CONFLICT')
  assert.equal(rows('dev/payment/')[0].status,'open')
  assert.equal((await run({action:'read',ref})).order.version,1)
})

test('Argus · Preis- und Bestandsschutz bei geändertem Auftrag und belegtem Ziel',async t=>{
  const {run,rows}=setup(t)
  const payload=await sample('P',slot)
  const {order:{ref,version}}=await run({action:'online',payload,slot})
  await run({action:'edit',ref,version,key:'extra',noise:true,reason:'Zusatz'},'CONFLICT')
  await run({action:'confirm',ref,version,key:'confirm'})
  const next=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+86400000:v]))
  const move={action:'move',ref,version:2,key:'move',logisticsChecked:true}
  await run({...move,slot:{...next,delivery:true,collection:true}},'CONFLICT')
  await run({...move,slot:{...next,end:next.end+86400000,ready:next.ready+86400000}},'CONFLICT')
  await run({action:'reserve',model:'P',slot:next,ref:'Tel',key:'Tel'})
  await run({...move,slot:next},'CONFLICT')
  const [saved]=rows('test/orders/')
  assert.equal(saved.review.phase,'booked')
  assert.equal(saved.price.totalCents,payload.totalCents)
  assert.equal(saved.disposition.version,2)
  assert.equal(saved.disposition.slot.start,slot.start)
  assert.equal(rows('dev/calendar/'+ref)[0].start.date,'2027-06-10')
  await run({action:'reserve',model:'P',slot,ref:'Tel2',key:'Tel2'},'CONFLICT')
})

test('Argus · Verlängerungen einmalig, Originaluhr bleibt erhalten',async t=>{
  const {run,rows,db,setTime}=setup(t)
  const {order}=await run({action:'online',payload:await sample('C',slot),slot})
  setTime(received+4*86400000)
  const tick={action:'tick',ref:order.ref,version:1,key:'time'}
  const {order:current}=await run(tick)
  await run(tick)
  const [saved]=rows('test/orders/')
  assert.deepEqual(current.originalClock,order.clock)
  assert.deepEqual(saved.review.clock,current.clock)
  assert.equal(current.clock.extensions,2)
  assert.equal(saved.disposition.dueAt,current.dueAt)
  assert.equal(db.prepare('SELECT count(*) n FROM local_mail').get().n,5)
  assert.equal(db.prepare('SELECT count(*) n FROM local_reminders').get().n,2)
  assert.equal(rows('dev/reminder/').length,1)
})

test('Argus · offene Ausgabe verhindert Aufteilung im Lager bis zur Freigabe',async t=>{
  const {run,desk,setTime}=setup(t)
  const {order:{ref}}=await run({action:'online',payload:await sample('P',slot),slot})
  await run({action:'confirm',ref,key:'confirm',version:1})
  setTime(slot.start)
  const {version,positionIds}=await packOrder(run,ref)
  await run({action:'issue',ref,key:'issue',version,positionIds})
  setTime(slot.ready)
  const split={action:'write',events:[{kind:'split',id:'split',articleId:'mat',part:'mat-1',newPart:'side',qty:4,date:'2027-06-10'}]}
  await assert.rejects(desk.stock(split),{code:'CONFLICT'})
  await run({action:'return',ref,key:'return',version:version+1,positionIds})
  await run({action:'check',clean:true,dry:true,passed:true,ref,key:'check',version:version+2,positionIds,reason:'Geprüft'})
  await assert.rejects(desk.stock(split),{code:'CONFLICT'})
  await run({action:'release',ref,key:'release',version:version+3,positionIds})
  assert.equal((await desk.stock(split)).summary.mat.total,6)
})

test('GA-01/02 · Online, Vermieter und Telefon konkurrieren auch nach Ersatzvorschlag',async t=>{
  const {run,desk}=setup(t)
  const {order}=await run({action:'online',payload:await sample('P',slot),slot})
  const ref='Clown',part='fan-2'
  const {order:c}=await run({action:'reserve',source:'owner',model:'C',ref,slot,key:'C',kit:true,allowMissingFan:true})
  assert.equal(c.source,'owner')
  assert.deepEqual(c.lines.map(l=>l.part),['C-1','bag-C'])
  await run({action:'propose',ref,part,key:'propose',version:1})
  await run({action:'reserve',model:'M',ref:'M',slot,key:'M',kit:true})
  const replace={action:'replace',ref,part,key:'replace',version:2}
  await run(replace,'CONFLICT')
  await run({action:'cancel',ref:'M',key:'free',version:1,reason:'Storno'})
  assert.equal((await run(replace)).order.fan,part)
  await run({action:'confirm',ref,key:'confirm',version:3})
  await run({action:'reject',ref:order.ref,version:1,key:'no',reason:'Ablehnung'})
  const read=await desk.stock({action:'read',scenario:{from:slot.pack,to:slot.ready}})
  assert.equal(read.summary.mat.free,6)
  assert.equal(read.summary.fan.free,1)
  assert.equal(read.summary.C.free,0)
})

test('Offene Lesetransaktion beim Commit · nur der Abschluss wartet, eine Bindung',async t=>{
  const {run,db}=setup(t)
  db.exec('BEGIN; SELECT * FROM dis_orders')
  const unlock=setTimeout(()=>db.exec('COMMIT'),100)
  try {
    const {order}=await run({action:'reserve',ref:'P',key:'hold',model:'P',slot})
    assert.equal(order.version,1)
    assert.equal(db.isTransaction,false)
    for(const table of ['dis_orders','business','local_calendar','local_mail','dis_log'])
      assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,1)
  } finally {clearTimeout(unlock)}
})
