// PI-HB-01, MS1-1B / #56. Local SQLite and the packaged DEV customer Worker.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {openDesk} from '../dev/disposition/desk.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'
import {instant} from '../dev/lager/berlin.mjs'

const landlord=['read','plan','stock']
const detail=ref=>({action:'read',view:'reservation',ref})
const week=(from,to)=>({action:'calendar',from:instant(from+'T00:00'),to:instant(to+'T00:00')})
const currentWeek=week('2027-04-26','2027-05-03')
const rentalWeek=week('2027-06-07','2027-06-14')

function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'hb-m03-'))
  const path=join(dir,'dev.db')
  const desks=[]
  let db,at=received
  t.after(()=>{
    db?.close()
    for(const desk of desks) desk.close()
    rmSync(dir,{recursive:true})
  })
  seed(path,{mats:6})
  const open=(rights=landlord)=>{
    const desk=openDesk(path,{actor:'sentinel-m03',rights,now:()=>at})
    desks.push(desk)
    return desk
  }
  const desk=open()
  db=new DatabaseSync(path,{readOnly:true})
  const run=async command=>success(await desk.run(command),command.action)
  async function book(model='M',dates=slot,extras=[],options={}) {
    const payload=await sample(model,dates,extras,options)
    return run({action:'online',payload})
  }
  function snapshot() {
    const tables=db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='table' ORDER BY name").all()
    return tables.map(({name,sql})=>[name,sql,db.prepare('SELECT * FROM "'+
      name.replaceAll('"','""')+'"').all().map(row=>JSON.stringify(row)).sort()])
  }
  return {book,db,open,path,run,snapshot,time:value=>{at=value}}
}

function success(result,action) {
  assert.equal(result.ok,true,action+' · '+(result.code??'')+' '+(result.message??''))
  return result
}

const personal={
  firstName:'Synthetika',lastName:'Fall-M03',phone:'0000030303',email:'sentinel-m03@example.invalid',
  deliveryStreet:'Prüfstraße 303',addressPostal:'85778',deliveryCity:'Prüfort',
  notes:'Synthetische Nachricht für M03'
}

function assertHidden(result,values) {
  const body=JSON.stringify(result)
  assert.equal(body.includes('"customer":'),false,'Kundendatenobjekt')
  for(const [field,value] of Object.entries(values))
    assert.equal(body.includes(JSON.stringify(value)),false,field)
}

test('MS1-03 · M03 liest den späteren Onlinevorgang und seine drei gebundenen Exemplare',async t=>{
  const f=setup(t)
  const {order,receipt}=await f.book('M',slot,[],{values:personal})
  const {ref}=order
  assert.equal(ref,receipt.reference)
  assert.equal(order.status,'held')
  assert.equal(order.pendingPlan,true)
  assert.equal(order.slot,null)
  const outgoing=t.mock.method(globalThis,'fetch',()=>assert.fail('M03 darf keinen Dienst aufrufen'))
  const before=f.snapshot()
  const out=await f.run(currentWeek)
  assert.deepEqual(out.orders,[])
  assert.deepEqual(out.outsidePending.map(o=>o.ref),[ref])
  const inWeek=await f.run(rentalWeek)
  assert.deepEqual(inWeek.orders.map(o=>o.ref),[ref])
  assert.deepEqual(inWeek.outsidePending,[])

  const {reservation}=await f.run(detail(out.outsidePending[0].ref))
  assert.equal(reservation.ref,ref)
  assert.equal(reservation.surface,'rasen')
  assert.equal(reservation.receivedAt,received)
  assert.equal(reservation.dueAt,order.dueAt)
  assert.equal(reservation.version,order.version)
  assert.equal(reservation.slot,null)
  assert.equal(reservation.wish.date,'2027-06-10')
  assert.equal(reservation.wish.endDate,'2027-06-10')
  assert.equal(reservation.wish.timeSlot,'vormittag')
  assert.equal(reservation.wish.delivery,false)
  assert.equal(reservation.rent,16900)
  assert.equal(reservation.deposit,10000)
  assert.equal(reservation.customer.business,false)
  for(const [field,value] of Object.entries(personal)) assert.equal(reservation.customer[field],value,field)
  const fixtureLines=[
    ['M','M-1','Burg M','M','INV-M-1',1],
    ['bag','bag-M','Tasche','bag','INV-bag-M',1],
    ['fan','fan-2','Gebläse','fan','INV-fan-2',1]
  ]
  assert.deepEqual(f.db.prepare('SELECT article,part,held FROM lag_line WHERE ref=? ORDER BY article').all(ref)
    .map(row=>[row.article,row.part,row.held]),fixtureLines.map(([id,part,,,,held])=>[id,part,held]))
  assert.equal(reservation.lines.length,fixtureLines.length)
  const lines=reservation.lines.map(({id,part,name,number,inventory,held,positionId})=>{
    assert.equal(positionId,JSON.stringify([ref,part]))
    return [id,part,name,number,inventory,held]
  })
  for(const line of fixtureLines) assert.deepEqual(lines.find(([id])=>id===line[0]),line)
  assert.deepEqual((await f.run(detail(inWeek.orders[0].ref))).reservation,reservation)
  const reopened=f.open()
  assert.deepEqual(success(await reopened.run(detail(ref)),'M03 nach erneutem Öffnen').reservation,reservation)
  const old=await f.run({action:'read',ref})
  assert.equal(old.order.ref,ref)
  assert.equal(old.order.version,order.version)
  assert.equal(old.order.dueAt,order.dueAt)
  f.time(order.dueAt+1)
  assert.deepEqual((await f.run(detail(ref))).reservation,reservation)
  for(const response of [out,inWeek,old,await f.run({action:'list'}),await f.run({action:'history',ref})])
    assertHidden(response,personal)
  assert.equal(outgoing.mock.callCount(),0)
  assert.deepEqual(f.snapshot(),before)
})

test('MS1-03 / PK-32 · M03 verlangt alle drei vorhandenen Rechte und schützt die allgemeinen Antworten',async t=>{
  const f=setup(t)
  const {order:{ref}}=await f.book('M',slot,[],{values:personal})
  const before=f.snapshot()
  for(const rights of [[],['read'],...landlord.map(right=>landlord.filter(r=>r!==right))]) {
    const desk=f.open(rights)
    for(const reference of [ref,'M03-NICHT-VORHANDEN']) {
      const result=await desk.run(detail(reference))
      assert.equal(result.ok,false,rights.join(','))
      assert.equal(result.code,'DENIED',rights.join(','))
      assertHidden(result,personal)
    }
  }
  const reader=f.open(['read'])
  for(const command of [currentWeek,rentalWeek,{action:'list'},{action:'read',ref},{action:'history',ref}])
    assertHidden(success(await reader.run(command),command.action),personal)
  assert.deepEqual(f.snapshot(),before)
})

test('MS1-03 · Opt-in der Rechnungsdaten und fehlende optionale Angaben bleiben sichtbar unterscheidbar',async t=>{
  const billing={recipient:'Synthetische Rechnung',street:'Rechnungsweg 9',postalCode:'00000',
    city:'Rechnungsort',billingEmail:'billing-m03@example.invalid',billingPhone:'0000070303'}
  const f=setup(t)
  const privateBook=await f.book('M',slot,[],{values:billing})
  const next=Object.fromEntries(Object.entries(slot).map(([field,value])=>
    [field,typeof value==='number'?value+7*86400000:value]))
  const businessBook=await f.book('M',next,[],{values:{...billing,business:true,company:'Synthetikverein',separateBilling:true}})
  const before=f.snapshot()
  const {reservation:{customer:privateCustomer}}=await f.run(detail(privateBook.order.ref))
  assert.equal(privateCustomer.business,false)
  assert.ok(privateCustomer.notes==null||privateCustomer.notes==='')
  assertHidden(privateCustomer,billing)
  for(const field of Object.keys(billing)) assert.equal(Object.hasOwn(privateCustomer,field),false,field)
  const {reservation:{customer:businessCustomer}}=await f.run(detail(businessBook.order.ref))
  assert.equal(businessCustomer.business,true)
  assert.equal(businessCustomer.company,'Synthetikverein')
  for(const value of Object.values(billing)) assert.ok(JSON.stringify(businessCustomer).includes(JSON.stringify(value)),value)
  assert.deepEqual(f.snapshot(),before)
})

for(const [label,model,dates,extras,options] of [
  ['anderes Modell','P',slot,[],{}],
  ['Safety-Set 1','M',slot,['safety-set-1'],{}],
  ['Lieferung','M',{...slot,delivery:true},[],{}],
  ['zwei Tage','M',{...slot,end:slot.end+86400000,ready:slot.ready+86400000},[],{}],
  ['Direktzahlung','M',slot,[],{paymentMethod:'direct'}]
]) test('MS1-03 · bisheriger Dialog für '+label,async t=>{
  const f=setup(t)
  const {order:{ref}}=await f.book(model,dates,extras,{...options,values:personal})
  const before=f.snapshot()
  const result=await f.run(detail(ref))
  assert.equal(result.reservation,null)
  assertHidden(result,personal)
  assert.equal((await f.run({action:'read',ref})).order.ref,ref)
  assert.deepEqual(f.snapshot(),before)
})

test('MS1-03 · Telefonreservierungen und stornierte Onlinevorgänge bleiben im bisherigen Dialog',async t=>{
  const f=setup(t)
  const {order:online}=await f.book()
  const {order:phone}=await f.run({action:'reserve',ref:'M03-TEL',key:'m03-phone',model:'P',slot,kit:true})
  await f.run({action:'reject',ref:online.ref,version:online.version,key:'m03-reject',reason:'Synthetischer Storno'})
  const before=f.snapshot()
  for(const ref of [online.ref,phone.ref]) {
    assert.equal((await f.run(detail(ref))).reservation,null)
    assert.equal((await f.run({action:'read',ref})).order.ref,ref)
  }
  assert.deepEqual(f.snapshot(),before)
})

test('MS1-03 · unverbindliche Anfrage und fehlende Referenz haben keine Lagervormerkung',async t=>{
  const f=setup(t)
  const {inquiry}=await f.book('M',slot,[],{surface:'hartflaeche',paymentMethod:'inquiry',values:personal})
  const before=f.snapshot()
  for(const reference of [inquiry.ref,'M03-NICHT-VORHANDEN']) {
    const result=await f.open().run(detail(reference))
    assert.equal(result.ok,false)
    assert.equal(result.code,'NOT_FOUND')
    assertHidden(result,personal)
  }
  assert.deepEqual(f.snapshot(),before)
})

test('MS1-03 · fehlende und doppelte Zuordnung zum Onlineauftrag liefern STORAGE',async t=>{
  const f=setup(t)
  const {order:{ref}}=await f.book('M',slot,[],{values:personal})
  const desk=f.open()
  const writer=new DatabaseSync(f.path)
  try {
    const saved=writer.prepare("SELECT object_key,body,etag FROM booking_objects WHERE object_key GLOB 'test/orders/*'").get()
    writer.prepare('INSERT INTO booking_objects VALUES (?,?,?)')
      .run('test/orders/synthetic-m03-duplicate',saved.body,saved.etag)
    const duplicate=f.snapshot()
    const ambiguous=await desk.run(detail(ref))
    assert.equal(ambiguous.code,'STORAGE')
    assertHidden(ambiguous,personal)
    assert.deepEqual(f.snapshot(),duplicate)

    writer.prepare('DELETE FROM booking_objects WHERE object_key IN (?,?)')
      .run(saved.object_key,'test/orders/synthetic-m03-duplicate')
    const missing=f.snapshot()
    const unlinked=await desk.run(detail(ref))
    assert.equal(unlinked.code,'STORAGE')
    assertHidden(unlinked,personal)
    assert.deepEqual(f.snapshot(),missing)
  } finally {writer.close()}
})
