// PI-HB-01, MS2-2B / #56 and #57. Synthetic data, local SQLite and simulated services.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {openDesk} from '../dev/disposition/desk.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'

const hour=3600000
const expiresAt=received+2*hour
const stockTables=['events','lag_stock','lag_place','lag_movement','lag_line','lag_reservation']
const prices={amountCents:16900,depositCents:10000}
const person={firstName:'DEV',lastName:'Fall MS2',email:'sentinel-ms2@example.invalid'}

function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'hb-ms2-'))
  const path=join(dir,'dev.db')
  const desks=new Set()
  let at=received,db
  t.after(()=>{
    for(const desk of desks) desk.close()
    db?.close()
    rmSync(dir,{recursive:true})
  })
  seed(path,{mats:6})
  const open=(rights=['read','plan','stock','handover'])=>{
    const desk=openDesk(path,{actor:'sentinel-ms2',rights,now:()=>at})
    desks.add(desk)
    return desk
  }
  const desk=open()
  db=new DatabaseSync(path)
  const objectKey=ref=>db.prepare("SELECT object_key FROM booking_objects WHERE object_key GLOB 'test/orders/*' AND json_extract(body,'$.reference')=?").get(ref).object_key
  const object=key=>JSON.parse(db.prepare('SELECT body FROM booking_objects WHERE object_key=?').get(key)?.body??'null')
  const booking=ref=>object(objectKey(ref))
  const mandate=ref=>object('dev/mandate/'+ref)
  function changeFixture(key,change) {
    const body=object(key)
    change(body)
    assert.equal(db.prepare('UPDATE booking_objects SET body=? WHERE object_key=?').run(JSON.stringify(body),key).changes,1)
  }
  function snapshot(tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(row=>row.name)) {
    return tables.map(name=>[name,db.prepare('SELECT * FROM "'+
      name.replaceAll('"','""')+'"').all().map(row=>JSON.stringify(row)).sort()])
  }
  async function book(dates=slot,options={}) {
    const payload=await sample('M',dates,[],{values:person,...options})
    const result=await success(desk,{action:'online',payload})
    assert.equal(result.receipt.reference,result.order.ref)
    return result.order
  }
  async function plan(order,dates=slot) {
    return (await success(desk,{...command('plan',order),slot:dates,reason:'Synthetisch abgestimmt'})).order
  }
  const outgoing=t.mock.method(globalThis,'fetch',()=>assert.fail('Aufruf eines externen Dienstes'))
  t.after(()=>assert.equal(outgoing.mock.callCount(),0))
  return {db,desk,open,book,plan,object,booking,mandate,changeFixture,objectKey,snapshot,
    close(desk){desk.close();desks.delete(desk)},time(value){at=value}}
}

function command(action,{ref,version},extra={}) {
  return {action,ref,version,key:action+'/'+ref,...extra}
}

function inviteCommand(order,extra={}) {
  return command('devInvite',order,{expiresAt,...extra})
}

function consentCommand(order,invitation,extra={}) {
  const {id:invitationId,text,amountCents,depositCents}=invitation
  return command('devConsent',order,{invitationId,accepted:true,text,amountCents,depositCents,...extra})
}

function acceptCommand(order,{id:invitationId},extra={}) {
  return command('devAccept',order,{invitationId,...extra})
}

async function success(desk,input) {
  const result=await desk.run(input)
  assert.equal(result.ok,true,input.action+' · '+(result.code??'')+' '+(result.message??''))
  return result
}

async function rejectUnchanged(f,input,desk=f.desk,expectedCode) {
  const before=f.snapshot()
  const result=await desk.run(input)
  assert.equal(result.ok,false,input.action+' hätte abgewiesen werden müssen')
  if(expectedCode) assert.equal(result.code,expectedCode)
  assert.deepEqual(f.snapshot(),before,input.action+' hat Daten verändert')
}

async function invite(f,order) {
  return (await success(f.desk,inviteCommand(order))).invitation
}

function assertHeld(f,order) {
  assert.equal(f.booking(order.ref).status,'reserviert')
  assert.equal(f.object('dev/calendar/'+order.ref).version,order.version)
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM dis_log WHERE ref=? AND json_extract(request,'$.action')='confirm'").get(order.ref).n,0)
  assert.equal(f.object('dev/mail/'+order.ref+'-ms2-customer'),null)
  assert.equal(f.object('dev/mail/'+order.ref+'-ms2-operator'),null)
}

test('MS2-2B / PK-10 · Vermieterfenster und Kundenwunsch behalten getrennte Zeiten',async t=>{
  const f=setup(t)
  const delivery={...slot,party:slot.party+hour,delivery:true,collection:true}
  const order=await f.book(delivery)
  assert.equal(order.slot,null)
  assert.deepEqual(order.wish,{date:'2027-06-10',endDate:'2027-06-10',timeSlot:'vormittag',delivery:true})
  await rejectUnchanged(f,inviteCommand(order))
  await rejectUnchanged(f,command('plan',order,{
    slot:{...delivery,start:delivery.start+3*hour,party:delivery.party+3*hour},
    reason:'Außerhalb des Kundenwunschs'
  }))
  const planned=await f.plan(order,{...delivery,party:null,partyDate:'2027-06-11'})
  assert.deepEqual(planned.wish,order.wish)
  assert.deepEqual(planned.slot,{...delivery,party:null,partyDate:order.wish.date})
  assert.equal(planned.pendingPlan,false)
  const calendar=f.object('dev/calendar/'+order.ref)
  assert.deepEqual(calendar.wish,order.wish)
  assert.deepEqual(calendar.slot,planned.slot)
  assert.equal(calendar.start.date,'2027-06-10')
  assert.equal(calendar.end.date,'2027-06-11')
  const invitation=await invite(f,planned)
  await success(f.desk,consentCommand(planned,invitation))
  const {order:booked}=await success(f.desk,acceptCommand(planned,invitation))
  assert.equal(booked.slot.party,null)
  assert.equal(booked.slot.partyDate,order.wish.date)
})

test('MS2-2B / PK-10 · Ohne Feierbeginn bleibt der Sonntagsanschluss gesperrt',async t=>{
  const f=setup(t)
  const shift=days=>Object.fromEntries(Object.entries(slot).map(([field,value])=>
    [field,typeof value==='number'?value+days*24*hour:value]))
  const saturday=shift(2),sunday=shift(3)
  await f.plan(await f.book(saturday),saturday)
  const requested=await f.book(sunday)
  const plan=command('plan',requested,{
    slot:{...sunday,party:null},
    reason:'Synthetischer Sonntagsanschluss',
    weekend:{checked:true,personAvailable:true,by:'DEV'}
  })
  await rejectUnchanged(f,plan)
  assert.equal((await success(f.desk,{action:'read',ref:requested.ref})).order.slot,null)
  const {order}=await success(f.desk,{...plan,slot:sunday})
  assert.equal(order.slot.party,sunday.party)
})

test('MS2-2B / PK-11/13 / M17 · Zustimmung erfordert aktuelle Buchung, Text und getrennte Beträge',async t=>{
  const f=setup(t)
  const order=await f.plan(await f.book())
  const invitation=await invite(f,order)
  assert.equal(invitation.ref,order.ref)
  assert.equal(invitation.version,order.version)
  assert.equal(invitation.expiresAt,expiresAt)
  assert.ok(invitation.id&&invitation.text)
  assert.equal(invitation.amountCents,prices.amountCents)
  assert.equal(invitation.depositCents,prices.depositCents)
  const consent=consentCommand(order,invitation)
  await rejectUnchanged(f,command('confirm',order))
  await rejectUnchanged(f,acceptCommand(order,invitation))
  for(const changed of [
    {accepted:false},{accepted:undefined},{text:invitation.text+' geändert'},
    {amountCents:invitation.amountCents+1},{depositCents:invitation.depositCents+1},
    {invitationId:'fremde-einladung'},{version:order.version-1}
  ]) await rejectUnchanged(f,{...consent,...changed})
  for(const rights of [[],['read'],['plan']]) {
    const desk=f.open(rights)
    for(const input of [inviteCommand(order),consent,acceptCommand(order,invitation)])
      await rejectUnchanged(f,input,desk,'DENIED')
  }
  f.time(slot.start)
  const current=(await success(f.desk,{action:'read',ref:order.ref})).order
  assert.equal(current.status,'held')
  assert.ok(current.lines.every(line=>line.canIssue===false))
  assertHeld(f,order)
})

test('MS2-2B / PK-11/13 · Einladung gilt nur bis zur Ablaufgrenze',async t=>{
  const f=setup(t)
  const order=await f.plan(await f.book())
  await rejectUnchanged(f,inviteCommand(order,{expiresAt:received}))
  const invitation=await invite(f,order)
  f.time(expiresAt-1)
  await success(f.desk,consentCommand(order,invitation))
  const before=f.snapshot()
  f.time(expiresAt)
  await rejectUnchanged(f,acceptCommand(order,invitation))
  assertHeld(f,order)
  assert.deepEqual(f.snapshot(),before)
})

test('MS2-2B / PK-11-N · Abgelaufene ungenutzte Einladung ersetzen und alte ID sperren',async t=>{
  const f=setup(t)
  const order=await f.plan(await f.book())
  const expired=await invite(f,order)
  const replacement=inviteCommand(order,{key:'einladung-ersatz/'+order.ref,expiresAt:expiresAt+hour})
  f.time(expiresAt-1)
  await rejectUnchanged(f,replacement)
  f.time(expiresAt)
  await rejectUnchanged(f,consentCommand(order,expired))
  const {invitation}=await success(f.desk,replacement)
  assert.notEqual(invitation.id,expired.id)
  assert.equal(invitation.expiresAt,replacement.expiresAt)
  await rejectUnchanged(f,consentCommand(order,expired))
  await rejectUnchanged(f,acceptCommand(order,expired))
  await success(f.desk,consentCommand(order,invitation))
  await rejectUnchanged(f,acceptCommand(order,expired))
  assert.equal((await success(f.desk,acceptCommand(order,invitation))).order.status,'booked')
})

test('MS2-2B / PK-13 · Termin- oder Preisänderung und offener Teststatus verhindern die Annahme',async t=>{
  const f=setup(t)
  const order=await f.plan(await f.book())
  const invitation=await invite(f,order)
  await success(f.desk,consentCommand(order,invitation))
  const accept=acceptCommand(order,invitation)
  const blocker=await success(f.desk,{
    action:'block',key:'ms2-block',ref:'MS2-X',from:slot.start,to:slot.start+hour,type:'full',reason:'Synthetische Sperre'
  })
  await rejectUnchanged(f,accept)
  await success(f.desk,{
    action:'unblock',key:'ms2-unblock',ref:'MS2-X',blockKey:blocker.block.key,reason:'Synthetische Sperre aufheben'
  })
  const key=f.objectKey(order.ref)
  const originalPrice=f.booking(order.ref).price.totalCents
  f.changeFixture(key,booking=>{booking.price.totalCents=originalPrice+500})
  await rejectUnchanged(f,accept)
  f.changeFixture(key,booking=>{booking.price.totalCents=originalPrice})
  f.changeFixture(key,booking=>{booking.v.email='abweichend@example.invalid'})
  await rejectUnchanged(f,accept)
  f.changeFixture(key,booking=>{booking.v.email=person.email})
  f.changeFixture('dev/mandate/'+order.ref,record=>{record.mandate.status='open'})
  await rejectUnchanged(f,accept)
  assertHeld(f,order)
})

test('MS2-2B / PK-13-N · Fehler bei Kalender oder Bestätigung lassen die Vormerkung unverändert',async t=>{
  const f=setup(t)
  const order=await f.plan(await f.book())
  const invitation=await invite(f,order)
  await success(f.desk,consentCommand(order,invitation))
  const accept=acceptCommand(order,invitation)

  const calendarKey='dev/calendar/'+order.ref
  const original=f.object(calendarKey)
  for(const change of [
    event=>{event.extendedProperties.private.reservation='fremde-referenz'},
    event=>{event.id='fremde-kalender-id'},
    event=>{event.end.date='2027-06-12'},
    event=>{event.summary=event.summary.replace('RESERVIERT','GEBUCHT')}
  ]) {
    f.changeFixture(calendarKey,change)
    assert.notDeepEqual(f.object(calendarKey),original)
    await rejectUnchanged(f,accept)
    assertHeld(f,order)
    f.changeFixture(calendarKey,event=>Object.assign(event,original))
  }

  const operatorMail='dev/mail/'+order.ref+'-ms2-operator'
  f.db.prepare('INSERT INTO booking_objects VALUES (?,?,?)')
    .run(operatorMail,'{"testCollision":true}','ms2-fixture')
  await rejectUnchanged(f,accept)
  assert.equal(f.booking(order.ref).status,'reserviert')
  assert.equal(f.mandate(order.ref).phase,'consented')
  assert.equal(f.object('dev/mail/'+order.ref+'-ms2-customer'),null)
  f.db.prepare('DELETE FROM booking_objects WHERE object_key=?').run(operatorMail)

  assert.equal((await success(f.desk,accept)).order.status,'booked')
  assert.equal(f.object(operatorMail).role,'operator')
})

test('MS2-2B / PK-13 / M17 · Annahme ist einmalig, mit offenem Saldo und zwei simulierten Bestätigungen',async t=>{
  const f=setup(t)
  const order=await f.plan(await f.book())
  const inventory=f.snapshot(stockTables)
  const invitation=await invite(f,order)
  const beforeConsent=f.snapshot()
  const replayedInvite=await invite(f,order)
  assert.deepEqual(replayedInvite,invitation)
  assert.deepEqual(f.snapshot(),beforeConsent)

  const consent=consentCommand(order,invitation)
  f.time(received+1)
  await success(f.desk,consent)
  await rejectUnchanged(f,command('tick',order),f.desk,'CONFLICT')
  await rejectUnchanged(f,command('plan',order,{key:'new-plan',slot,reason:'Änderung'}),f.desk,'CONFLICT')
  const recorded=f.mandate(order.ref)
  assert.equal(recorded.phase,'consented')
  assert.equal(recorded.consent.at,received+1)
  assert.equal(recorded.consent.text,invitation.text)
  assert.ok(recorded.consent.scope)
  assert.ok(recorded.mandate.id)
  const {ref,invitationId,status,mode,currency,amountCents}=recorded.mandate
  assert.deepEqual({ref,invitationId,status,mode,currency,amountCents},{
    ref:order.ref,invitationId:invitation.id,status:'valid',mode:'test',currency:'EUR',amountCents:0
  })
  assertHeld(f,order)
  const afterConsent=f.snapshot()
  await success(f.desk,consent)
  assert.deepEqual(f.snapshot(),afterConsent)
  await rejectUnchanged(f,{...consent,text:invitation.text+' geändert'})

  const accept=acceptCommand(order,invitation)
  const competing=f.open()
  const attempts=[accept,{...accept,key:'accept/zweiter-tab'}]
  const results=await Promise.all([f.desk.run(attempts[0]),competing.run(attempts[1])])
  const accepted=results.findIndex(result=>result.ok)
  assert.notEqual(accepted,-1)
  for(const result of results.filter(result=>result.ok)) {
    assert.equal(result.order.ref,order.ref)
    assert.equal(result.order.status,'booked')
    assert.equal(result.order.version,order.version+1)
  }
  const booking=f.booking(order.ref)
  assert.equal(booking.status,'gebucht')
  assert.equal(booking.disposition.version,order.version+1)
  assert.equal(booking.payment?.status==='paid'||booking.paymentDone===true,false)
  assert.equal(f.object('dev/payment/'+order.ref),null)
  const mandate=f.mandate(order.ref)
  assert.equal(mandate.phase,'booked')
  assert.equal(mandate.balanceCents,prices.amountCents)
  assert.deepEqual(mandate.mandate,recorded.mandate)
  const calendar=f.object('dev/calendar/'+order.ref)
  assert.match(calendar.summary,/\bGEBUCHT\b/)
  assert.equal(calendar.version,order.version+1)
  assert.equal(calendar.extendedProperties.private.reservation,order.ref)
  assert.equal(f.object('test/holds/mini-zirkus').entries.filter(entry=>entry.reference===order.ref).length,1)
  assert.deepEqual(f.db.prepare("SELECT object_key FROM booking_objects WHERE object_key GLOB ? ORDER BY object_key").all('dev/mail/'+order.ref+'-ms2-*').map(row=>row.object_key),
    ['dev/mail/'+order.ref+'-ms2-customer','dev/mail/'+order.ref+'-ms2-operator'])
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM local_mail WHERE ref=? AND json_extract(body,'$.action')='confirm'").get(order.ref).n,1)
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM dis_log WHERE ref=? AND json_extract(request,'$.action')='confirm'").get(order.ref).n,1)
  assert.deepEqual(f.snapshot(stockTables),inventory)

  const after=f.snapshot()
  f.close(f.desk)
  f.close(competing)
  const reopened=f.open()
  assert.equal((await success(reopened,attempts[accepted])).order.version,order.version+1)
  const read=(await success(reopened,{action:'read',ref:order.ref})).order
  assert.equal(read.status,'booked')
  assert.deepEqual(f.snapshot(),after)
})

test('MS2-2B / PK-13-N · Packen und Ausgabe bleiben bei fehlendem oder abweichendem Testmandat gesperrt',async t=>{
  const f=setup(t)
  const order=await f.plan(await f.book())
  const invitation=await invite(f,order)
  await success(f.desk,consentCommand(order,invitation))
  const {order:booked}=await success(f.desk,acceptCommand(order,invitation))
  const key='dev/mandate/'+order.ref
  const saved=f.db.prepare('SELECT body,etag FROM booking_objects WHERE object_key=?').get(key)
  f.time(slot.start)
  const ids=booked.lines.map(l=>l.positionId)
  const issue=command('issue',booked,{positionIds:ids})
  const pack=command('pack',booked,{positionIds:[ids[0]]})
  f.changeFixture(key,state=>{state.mandate.id='abweichende-mandats-id'})
  await rejectUnchanged(f,pack,f.desk,'CONFLICT')
  await rejectUnchanged(f,issue,f.desk,'CONFLICT')
  assert.equal(f.db.prepare('DELETE FROM booking_objects WHERE object_key=?').run(key).changes,1)
  await rejectUnchanged(f,pack,f.desk,'CONFLICT')
  await rejectUnchanged(f,issue,f.desk,'CONFLICT')
  f.db.prepare('INSERT INTO booking_objects VALUES (?,?,?)').run(key,saved.body,saved.etag)
  let current=booked
  if('packComplete' in booked){
    for(const id of ids)current=(await success(f.desk,command('pack',current,{key:'pack/'+id,positionIds:[id]}))).order
    current=(await success(f.desk,command('finishPack',current))).order
  }
  const issued=(await success(f.desk,command('issue',current,'packComplete' in booked?{positionIds:ids}:{all:true}))).order
  assert.ok(issued.lines.every(line=>line.issued===line.held))
})

test('MS2-2B / PK-14 / M17 · Zwei Buchungen desselben Kunden haben getrennte Mandate',async t=>{
  const f=setup(t)
  const next=Object.fromEntries(Object.entries(slot).map(([field,value])=>
    [field,typeof value==='number'?value+7*24*hour:value]))
  const a=await f.plan(await f.book())
  const b=await f.plan(await f.book(next),next)
  const forA=await invite(f,a),forB=await invite(f,b)
  assert.notEqual(forA.id,forB.id)
  await rejectUnchanged(f,consentCommand(b,forA))
  await success(f.desk,consentCommand(a,forA))
  await success(f.desk,consentCommand(b,forB))
  assert.notEqual(f.mandate(a.ref).mandate.id,f.mandate(b.ref).mandate.id)
  await rejectUnchanged(f,acceptCommand(b,forA))
  const before=f.mandate(b.ref)
  await success(f.desk,acceptCommand(a,forA))
  assert.deepEqual(f.mandate(b.ref),before)
  assertHeld(f,b)
})

test('MS2-2B / PK-10 / SM-M00 · Sofortzahlung und bereits bestätigte Buchung behalten ihren Zahlungsweg',async t=>{
  const f=setup(t)
  const next=Object.fromEntries(Object.entries(slot).map(([field,value])=>
    [field,typeof value==='number'?value+7*24*hour:value]))
  const legacy=await f.plan(await f.book())
  const booked=(await success(f.desk,command('confirm',legacy))).order
  assert.equal(booked.status,'booked')
  await rejectUnchanged(f,inviteCommand(booked))
  assert.equal(f.mandate(booked.ref),null)
  const oldBooking=f.booking(booked.ref)

  const direct=await f.book(next,{paymentMethod:'direct'})
  assert.equal(direct.status,'held')
  assert.equal(f.booking(direct.ref).paymentMethod,'direct')
  const payment=f.object('dev/payment/'+direct.ref)
  assert.deepEqual(payment.amount,{value:'169.00',currency:'EUR'})
  assert.equal(payment.status,'open')
  await rejectUnchanged(f,inviteCommand(direct))
  await rejectUnchanged(f,command('confirm',direct))
  assert.equal(f.mandate(direct.ref),null)
  assert.deepEqual(f.booking(booked.ref),oldBooking)
  assertHeld(f,direct)
})

const windows={pickup:['09:00-11:00'],back:['18:00-20:00']}
async function releaseFixture(t,f=setup(t),dates=slot){
  const o=await f.book(dates)
  const offer={windows,version:1,hours:2}
  const {reservation}=await success(f.desk,{action:'read',view:'reservation',ref:o.ref,offer})
  const plan={pickup:windows.pickup[0],back:windows.back[0],packDate:o.wish.date,readyDate:o.wish.endDate,
    pack:'',start:'',party:'',end:'',ready:''}
  return {f,o,cmd:command('releaseReservation',o,{offer,proof:reservation.editor.proof,plan})}
}

test('R02 · Freigabe prüft Angebot, Zeit, Preis, Sperren und alte Wege erneut',async t=>{
  const {f,o,cmd}=await releaseFixture(t)
  const before=f.snapshot()
  await success(f.desk,{...cmd,preview:true})
  assert.deepEqual(f.snapshot(),before)
  await rejectUnchanged(f,cmd,f.open(['read','plan']),'DENIED')
  await rejectUnchanged(f,{...cmd,offer:{...cmd.offer,version:2}},f.desk,'VERSION')
  for(const plan of [{start:'08:59'},{ready:'19:59'},{pack:'09:01'},{end:'20:01'},{back:'17:00-18:00'}])
    await rejectUnchanged(f,{...cmd,plan:{...cmd.plan,...plan}})
  f.time(o.dueAt)
  await rejectUnchanged(f,cmd)
  f.time(received)
  f.changeFixture(f.objectKey(o.ref),b=>b.price.lines[0].cents++)
  await rejectUnchanged(f,cmd,f.desk,'CONFLICT')
  f.changeFixture(f.objectKey(o.ref),b=>b.price.lines[0].cents--)
  await success(f.desk,{action:'block',ref:'outside',key:'outside',type:'handover',reason:'DEV',
    from:slot.start+2*hour,to:slot.end-hour})
  const {reservation}=await success(f.desk,{action:'read',view:'reservation',ref:o.ref,offer:cmd.offer})
  cmd.proof=reservation.editor.proof
  await success(f.desk,{...cmd,preview:true})
  await success(f.desk,{action:'block',ref:'inside',key:'inside',type:'handover',reason:'DEV',
    from:slot.start+hour,to:slot.start+2*hour})
  await rejectUnchanged(f,cmd,f.desk,'CONFLICT')
})

test('R02 · Freigabe schließt konkurrierende Ablehnung und Bestätigung aus',async t=>{
  const {f,o,cmd}=await releaseFixture(t)
  const {order}=await success(f.desk,cmd)
  const after=f.snapshot()
  await success(f.desk,cmd)
  assert.deepEqual(f.snapshot(),after)
  assert.equal(order.status,'held')
  assert.equal(order.slot.party,null)
  for(const action of ['confirm','reject','plan','cancel','devConsent','devInvite']){
    await rejectUnchanged(f,command(action,order,{reason:'DEV'}))
  }
  await rejectUnchanged(f,command('reject',o,{reason:'DEV'}))
  assert.equal(f.mandate(o.ref).phase,'invited')
})

async function customerFixture(t){
  const {f,o,cmd}=await releaseFixture(t)
  const {order}=await success(f.desk,cmd)
  const state=f.mandate(o.ref)
  const customer={action:'customerInvitation',ref:o.ref,token:state.access}
  const {view}=await success(f.desk,customer)
  const setup={...customer,step:'setup',accepted:true,proof:view.proof}
  const complete={...customer,step:'complete',proof:view.proof,provider:{status:'valid',until:o.wish.endDate}}
  return {f,order,customer,setup,complete}
}

import {mandateGateway,simulatedProvider} from '../dev/disposition/test-provider.mjs'
import {deadline} from '../dev/disposition/test-effects.mjs'

async function bind(f,ref){
  const job=(await success(f.desk,{action:'mandateJob',ref})).job
  const provider=simulatedProvider(job,'valid','2027-07-31',()=>job.startedAt)
  const gateway=mandateGateway((_,c)=>f.desk.run(c),provider)
  const binding=await gateway.start(ref)
  const result=await provider.status({...job,binding})
  const event={action:'localMandateResult',step:'complete',ref,trigger:'background',
    setupId:job.setupId,invitationId:job.invitationId,provider:result}
  return {event,gateway,binding}
}

test('R02 · Zustimmung vom Kunden, eine Annahme mit offenem Saldo bei wiederholtem Ergebnis',async t=>{
  const {f,order,customer,setup,complete}=await customerFixture(t)
  const {ref}=order
  await rejectUnchanged(f,{...customer,token:'anderer Testlink'})
  await rejectUnchanged(f,{...setup,accepted:false})
  await rejectUnchanged(f,{...setup,proof:'veraltet'})
  await rejectUnchanged(f,complete)
  await rejectUnchanged(f,consentCommand(order,f.mandate(ref).invitation))
  assert.equal((await success(f.desk,setup)).view.phase,'open')
  await rejectUnchanged(f,complete)
  const {event}=await bind(f,ref)
  await rejectUnchanged(f,complete)
  await success(f.desk,setup)
  for(const provider of [{status:'open'},{status:'valid'},{status:'valid',until:'2027-04-30'}]){
    assert.equal((await success(f.desk,{...event,provider:{...event.provider,until:null,...provider}})).view.phase,'open')
  }
  assert.equal(f.booking(ref).status,'reserviert')
  await rejectUnchanged(f,acceptCommand(order,f.mandate(ref).invitation))
  const {consent}=f.mandate(ref)
  assert.equal(consent.ref,ref)
  assert.equal(consent.source,'customer')
  assert.equal(consent.at,received)
  assert.equal(consent.revision,'R03')
  assert.equal(consent.scope,'card-at-handover-only')
  assert.equal((await success(f.desk,event)).view.phase,'booked')
  const booked=f.snapshot()
  for(const request of [complete,customer,setup,complete]){
    assert.equal((await success(f.desk,request)).view.phase,'booked')
    assert.deepEqual(f.snapshot(),booked)
  }
  const state=f.mandate(ref)
  assert.equal(state.balanceCents,16900)
  assert.equal(state.mandate.amountCents,0)
  assert.equal(state.mandate.ref,ref)
  assert.equal(f.booking(ref).status,'gebucht')
  assert.equal(f.object('dev/payment/'+ref),null)
  assert.equal(f.object('dev/calendar/'+ref).version,order.version+1)
  for(const role of ['operator','customer']){
    const mail=f.object('dev/mail/'+ref+'-ms2-'+role)
    assert.equal(mail.version,order.version+1)
    assert.equal(mail.ref,ref)
    assert.equal(mail.depositCents,10000)
  }
})

for(const phase of ['invalid','cancelled'])test('R02 · '+phase+' schließt Buchung und Packen aus',async t=>{
  const {f,order,setup,complete}=await customerFixture(t)
  const {ref}=order
  await success(f.desk,setup)
  const {event}=await bind(f,ref)
  await success(f.desk,{...event,provider:{...event.provider,status:phase}})
  assert.equal((await success(f.desk,complete)).view.phase,phase)
  assert.equal(f.booking(ref).status,'reserviert')
  assert.equal(f.object('dev/mail/'+ref+'-ms2-customer'),null)
  await rejectUnchanged(f,command('pack',order,{positionIds:order.lines.map(l=>l.positionId)}))
  await rejectUnchanged(f,command('confirm',order))
})

test('R02 · Erneute Prüfung nach Zustimmung und Rücknahme aller Wirkungen bei Konflikt',async t=>{
  const {f,order,setup,complete}=await customerFixture(t)
  await success(f.desk,setup)
  const {ref}=order
  const {event}=await bind(f,ref)
  const key='dev/card/'+f.mandate(ref).setupId
  for(const [object,field,wrong] of [[key,'ref','fremd'],[key,'currency','USD'],[key,'amountCents',16900],
      [key,'mode','live'],[key,'invitationId','andere'],['dev/calendar/'+ref,'version',0]]){
    const original=f.object(object)[field]
    f.changeFixture(object,value=>value[field]=wrong)
    await rejectUnchanged(f,event)
    f.changeFixture(object,value=>value[field]=original)
  }
  f.time(expiresAt)
  await rejectUnchanged(f,complete)
  f.time(received)
  await success(f.desk,{action:'block',ref:'conflict',key:'conflict',type:'handover',reason:'DEV',
    from:slot.end,to:slot.end+hour})
  await rejectUnchanged(f,event)
  assert.equal(f.mandate(ref).phase,'open')
  assert.equal(f.object(key).status,'open')
  assert.equal(f.object('dev/mail/'+ref+'-ms2-operator'),null)
})

test('R02 · Abweichende Einladungszeit sperrt Anzeige und Annahme',async t=>{
  const {f,order,customer,complete,setup}=await customerFixture(t)
  await success(f.desk,setup)
  f.changeFixture('dev/mandate/'+order.ref,s=>s.invitation.slot.plan.back='19:00-20:00')
  await rejectUnchanged(f,customer)
  await rejectUnchanged(f,complete)
})

test('R02 · Serverseitiger DEV-Abgleich ohne Kundenrückkehr ist idempotent',async t=>{
  const {f,order,setup,complete}=await customerFixture(t)
  await success(f.desk,setup)
  const {event}=await bind(f,order.ref)
  await rejectUnchanged(f,{...event,setupId:'andere'})
  assert.equal((await success(f.desk,event)).view.phase,'booked')
  const after=f.snapshot()
  await success(f.desk,event)
  await success(f.desk,complete)
  assert.deepEqual(f.snapshot(),after)
})

test('R02 · Nach Ablauf offene Einrichtung halten und nur endgültige Absage lösen',async t=>{
  const {f,order,setup,complete}=await customerFixture(t)
  await success(f.desk,setup)
  const {event}=await bind(f,order.ref)
  f.time(expiresAt)
  const reject=command('reject',order,{reason:'DEV abgelaufen'})
  await rejectUnchanged(f,complete)
  assert.equal((await success(f.desk,event)).view.phase,'open')
  await rejectUnchanged(f,reject)
  await success(f.desk,{...event,provider:{...event.provider,status:'invalid'}})
  assert.equal((await success(f.desk,reject)).order.status,'cancelled')
  assert.equal(f.mandate(order.ref).phase,'expired')
  await rejectUnchanged(f,event)
})

test('ENT-01 · Frist ab belegtem Versand, Zeitsprung und fehlgeschlagene Übergabe',async t=>{
  const {f,o,cmd}=await releaseFixture(t)
  for(const stamp of ['2027-03-27T23:00Z','2027-10-30T23:00Z']){
    const sentAt=Date.parse(stamp)
    assert.equal(deadline(sentAt).expiresAt,sentAt+24*hour)
  }
  for(const sendResult of ['failed','deferred']){
    cmd.offer.sendResult=sendResult
    cmd.proof=(await success(f.desk,{action:'read',view:'reservation',ref:o.ref,offer:cmd.offer})).reservation.editor.proof
    if(sendResult==='failed')await rejectUnchanged(f,cmd,f.desk,'CONFLICT')
    else await success(f.desk,cmd)
  }
  const {ref}=o
  const {invitation,access}=f.mandate(ref)
  const view={action:'customerInvitation',token:access,ref}
  assert.equal(invitation.sentAt,undefined)
  await rejectUnchanged(f,view)
  const sentAt=received+hour
  const ack={action:'deliveryAccepted',ref,id:ref+'-MAIL-03',invitationId:invitation.id,sentAt,hours:2}
  await rejectUnchanged(f,ack)
  f.time(sentAt)
  await success(f.desk,ack)
  await success(f.desk,ack)
  assert.equal(f.mandate(ref).invitation.expiresAt,sentAt+2*hour)
  f.time(sentAt+2*hour-1)
  await success(f.desk,view)
  await rejectUnchanged(f,{...ack,sentAt:sentAt+1})
  for(const d of [0,1]){
    f.time(sentAt+2*hour+d)
    await rejectUnchanged(f,view)
  }
})

test('ENT-05-B und ENT-01 · nur gebundene Rückmeldung vor Ablauf, keine spätere Freigabe',async t=>{
  const {f,order,setup}=await customerFixture(t)
  const {ref}=order
  await success(f.desk,setup)
  const {gateway,event,binding}=await bind(f,ref)
  assert.deepEqual(f.mandate(ref).consent.authorization,{decision:'ENT-05-B',when:'handover',method:'creditcard',
    requiresCardChoice:true,included:['rent','booked-extras','delivery','separate-deposit'],otherClaims:false,chargeAtSetup:false})
  await assert.rejects(gateway.webhook('id=tr_unknown'))
  await rejectUnchanged(f,{...event,provider:{...event.provider,paymentId:'tr_unknown'}})
  f.changeFixture('dev/mandate/'+ref,s=>s.consent.authorization.otherClaims=true)
  await rejectUnchanged(f,event)
  f.changeFixture('dev/mandate/'+ref,s=>s.consent.authorization.otherClaims=false)
  f.time(expiresAt-1)
  await gateway.webhook('id='+binding.paymentId)
  assert.equal(f.mandate(ref).phase,'booked')
  f.time(expiresAt+1)
  const after=f.snapshot()
  await gateway.reconcile(ref,'background')
  await gateway.webhook('id='+binding.paymentId)
  await success(f.desk,{...event,provider:{...event.provider,status:'cancelled'}})
  await rejectUnchanged(f,command('reject',order))
  assert.deepEqual(f.snapshot(),after)
})

test('M01 · gültig bis vor Übergabe, freiwilliger Kartenwechsel ohne zweite Buchung',async t=>{
  const {f,order,setup,customer}=await customerFixture(t)
  const {ref}=order
  await success(f.desk,setup)
  const {event}=await bind(f,ref)
  await success(f.desk,{...event,provider:{...event.provider,until:'2027-05-31'}})
  const {view}=await success(f.desk,customer)
  assert.equal(view.phase,'booked')
  assert.equal(view.warning,true)
  const after=f.mandate(ref)
  const replace={...customer,step:'replace',proof:view.proof,accepted:true}
  await rejectUnchanged(f,{...replace,accepted:false})
  await success(f.desk,replace)
  assert.deepEqual(f.mandate(ref).mandate,after.mandate)
  const {gateway}=await bind(f,ref)
  await gateway.reconcile(ref,'return')
  assert.equal((await success(f.desk,customer)).view.warning,false)
  assert.equal(f.mandate(ref).previousMandate.id,after.mandate.id)
  assert.equal(f.mandate(ref).bookedVersion,after.bookedVersion)
  assert.equal((await success(f.desk,{action:'devBooking',ref})).mail.length,5)
})

for(const outcome of ['invalid','valid','short'])test('M02 · T−30, Wiederanlauf und Aufgabe · '+outcome,async t=>{
  const {f,order,setup}=await customerFixture(t)
  const {ref}=order
  await success(f.desk,setup)
  const {gateway,event}=await bind(f,ref)
  await gateway.reconcile(ref,'background')
  const mail=async()=> (await success(f.desk,{action:'devBooking',ref})).mail
  const before=await mail()
  const due=Date.parse('2027-05-11T00:00:00+02:00')
  if(outcome==='short')f.changeFixture('dev/mandate/'+ref,s=>s.acceptedAt=due+24*hour)
  f.time(due-1)
  assert.equal(await gateway.reviewDue(),0)
  f.time(due+24*hour*(outcome==='short'?2:0))
  if(outcome==='short'){
    assert.equal(await gateway.reviewDue(),0)
    assert.equal(f.mandate(ref).review30,undefined)
    return
  }
  let calls=0
  const restarted=()=>mandateGateway((_,c)=>f.desk.run(c),{async status(){
    calls++
    if(calls===1)throw Error('timeout')
    return {...event.provider,status:calls===2?'open':outcome}
  }})
  for(const status of ['error','pending',outcome]){
    assert.equal(await restarted().reviewDue(),1)
    assert.equal(f.mandate(ref).review30.status,status)
  }
  assert.equal(await restarted().reviewDue(),0)
  assert.equal(calls,3)
  assert.deepEqual((await success(f.desk,{action:'reviewQueue'})).tasks,outcome==='invalid'?[ref]:[])
  assert.deepEqual(await mail(),before)
  assert.equal(f.booking(ref).status,'gebucht')
  assert.equal(f.object('dev/payment/'+ref),null)
})

import {testRuntime} from '../dev/disposition/test-runtime.mjs'
test('R03 · TEST-Verkettung vom Versandbeleg bis Webhook und Wiederanlauf ohne externe Dienste',async t=>{
  const {f,o,cmd}=await releaseFixture(t)
  const {ref}=o
  const submit=(_,c)=>f.desk.run(c)
  let current={...f.object('dev/calendar/'+ref),etag:'v1'}
  let at=received+5000,metadata
  const sent=[],records=new Map()
  const store={
    async get(k){return records.has(k)?Response.json(records.get(k)):null},
    async put(k,v){if(records.has(k))return null;records.set(k,JSON.parse(v));return true}
  }
  const config={submit,origin:'https://dev.invalid',approvedRevision:'R03-ENT-05-B',
    calendar:{mode:'test',testCalendarId:'synthetic',approvedCalendarId:'synthetic',accessToken:async()=>'fixture',
      request:async(url,init)=>{
        if(init.method==='PATCH')Object.assign(current,JSON.parse(init.body))
        return Response.json(current)
      }},
    mail:{mode:'test',store,mailboxes:{customer:'c@example.invalid',operator:'o@example.invalid'},
      now:()=>at,lookup:async()=>null,sendBookingMail:async(id,message)=>{
        sent.push({id,message})
        return 'zum Versand angenommen'
      }},
    provider:{key:'test_fixture',now:()=>at,request:async(url,init)=>{
      const body=init.body&&JSON.parse(init.body)
      if(url.endsWith('/customers')){
        metadata=body.metadata
        return Response.json({id:'cst_test',mode:'test',metadata})
      }
      if(url.endsWith('/mandates/mdt_test'))return Response.json({mode:'test',id:'mdt_test',status:'valid',
        method:'creditcard',details:{cardExpiryDate:'2027-07-31'}})
      return Response.json({id:'tr_test',customerId:'cst_test',mode:'test',method:'creditcard',
        amount:{currency:'EUR',value:'0.00'},sequenceType:'first',metadata,
        status:'paid',mandateId:'mdt_test',_links:{checkout:{href:'https://www.mollie.com/checkout/tr_test'}}})
    }}}
  const runtime=testRuntime(config)
  await runtime.sync(ref)
  assert.equal(sent.length,2)
  cmd.offer.sendResult='deferred'
  cmd.proof=(await success(f.desk,{action:'read',view:'reservation',ref,offer:cmd.offer})).reservation.editor.proof
  await success(f.desk,cmd)
  f.time(at)
  await assert.rejects(testRuntime({...config,approvedRevision:null}).sync(ref))
  assert.equal(sent.length,2)
  await runtime.sync(ref)
  assert.equal(sent.length,3)
  assert.equal(f.mandate(ref).invitation.sentAt,at)
  const link=new URL(sent[2].message.text.split('\n').at(-1))
  const customer={action:'customerInvitation',ref,token:new URLSearchParams(link.hash.slice(1)).get('token')}
  const {view}=await success(f.desk,customer)
  await success(f.desk,{...customer,step:'setup',proof:view.proof,accepted:true})
  await assert.rejects(testRuntime({...config,approvedRevision:null}).resume(ref))
  assert.equal(metadata,undefined)
  const {session}=await runtime.begin(ref)
  await assert.rejects(runtime.returned(session,'#return=unknown'))
  assert.equal(f.booking(ref).status,'reserviert')
  const notify=()=>runtime.webhook(new Request('https://dev.invalid/api/mandat/webhook',
    {method:'POST',body:new URLSearchParams({id:'tr_test'})}))
  assert.equal((await notify()).status,204)
  assert.equal((await notify()).status,204)
  await runtime.returned(session,'#return='+session.setupId)
  await testRuntime(config).resume(ref)
  assert.equal(f.booking(ref).status,'gebucht')
  assert.match(current.summary,/GEBUCHT/)
  assert.equal(sent.length,5)
  assert.deepEqual(sent.map(s=>s.id),[1,2,3,4,5].map(n=>ref+'-MAIL-0'+n))
})

test('M02 · abgebrochener Prüfer, zwei parallele Wiederanläufe, nur eine Anbieterabfrage',async t=>{
  const {f,order,setup}=await customerFixture(t)
  const {ref}=order
  await success(f.desk,setup)
  const {gateway,event}=await bind(f,ref)
  await gateway.reconcile(ref,'background')
  const due=Date.parse('2027-05-11T00:00:00+02:00')
  f.time(due)
  const [lost]=(await success(f.desk,{action:'claimReviews'})).jobs
  assert.equal(await gateway.reviewDue(),0)
  f.time(due+60001)
  let calls=0
  const run=()=>mandateGateway((_,c)=>f.desk.run(c),{status:async()=>{calls++;return event.provider}}).reviewDue()
  assert.deepEqual((await Promise.all([run(),run()])).sort(),[0,1])
  await success(f.desk,{action:'reviewResult',...lost,provider:{...event.provider,status:'invalid'}})
  assert.equal(f.mandate(ref).review30.status,'valid')
  assert.equal(calls,1)
})

test('ENT-01 · verspätete SMTP-Annahme protokolliert, Einladung gesperrt und Klärung sichtbar',async t=>{
  const {f,o,cmd}=await releaseFixture(t)
  const {ref}=o
  cmd.offer.sendResult='deferred'
  const read={action:'read',view:'reservation',ref,offer:cmd.offer}
  cmd.proof=(await success(f.desk,read)).reservation.editor.proof
  await success(f.desk,cmd)
  const {invitation,access}=f.mandate(ref)
  const sentAt=invitation.slot.start-2*hour+1
  f.time(sentAt)
  const ack={action:'deliveryAccepted',ref,id:ref+'-MAIL-03',invitationId:invitation.id,sentAt,hours:2}
  for(let n=0;n<2;n++)assert.equal((await success(f.desk,ack)).accepted,false)
  assert.equal(f.mandate(ref).invitation.sentAt,sentAt)
  assert.equal((await success(f.desk,read)).reservation.editor.phase,'deliveryConflict')
  await rejectUnchanged(f,{action:'customerInvitation',token:access,ref})
  assert.equal(f.booking(ref).status,'reserviert')
})

test('M02 · mehrere fällige Vorgänge werden erst unmittelbar vor der jeweiligen Prüfung übernommen',async t=>{
  const f=setup(t)
  const refs=[]
  for(const days of [0,7]){
    const dates=Object.fromEntries(Object.entries(slot).map(([field,value])=>
      [field,typeof value==='number'?value+days*24*hour:value]))
    const {cmd,o:{ref}}=await releaseFixture(t,f,dates)
    await success(f.desk,cmd)
    const customer={action:'customerInvitation',ref,token:f.mandate(ref).access}
    const {view}=await success(f.desk,customer)
    await success(f.desk,{...customer,step:'setup',proof:view.proof,accepted:true})
    await (await bind(f,ref)).gateway.reconcile(ref,'background')
    refs.push(ref)
  }
  let now=Date.parse('2027-05-20T08:00:00+02:00')
  f.time(now)
  const gateway=mandateGateway((_,c)=>f.desk.run(c),{async status(job){
    assert.equal(refs.filter(r=>f.mandate(r).claim30).length,1)
    f.time(now+=40000)
    return simulatedProvider(job,'valid','2027-07-31').status(job)
  }})
  assert.equal(await gateway.reviewDue(),2)
  assert.deepEqual(refs.map(r=>f.mandate(r).review30.status),['valid','valid'])
})

import {testHost} from '../dev/kalender/test-host.mjs'
test('I01 · isolierter TEST-Host, Freigabe und Packen nur nach bestätigtem Abgleich',async t=>{
  const f=setup(t)
  const origin='https://test.invalid'
  const sent=[],records=new Map(),calls=[]
  const mailboxes={customer:'customer@example.invalid',operator:'operator@example.invalid'}
  let event,metadata,session,allowConfirmation=false
  const config={mode:'test',origin,approvedOrigin:origin,approvedRevision:'R03-ENT-05-B',
    submit:(_,c)=>f.desk.run(c),approvedMailboxes:mailboxes,
    offers:{withLock:fn=>fn({windows,version:1,times:{}})},
    sessions:{save:async(_,response,data)=>{session=data},load:async()=>session},
    calendar:{mode:'test',testCalendarId:'test',approvedCalendarId:'test',accessToken:async()=>'fixture',
      request:async(url,init)=>{
        calls.push(init.method??'GET')
        if(init.method==='POST'){
          event={...JSON.parse(init.body),etag:'v1'}
          throw Error('Verlorene Antwort')
        }
        if(init.method==='PATCH')Object.assign(event,JSON.parse(init.body))
        return event?Response.json(event):new Response(null,{status:404})
      }},
    mail:{mode:'test',mailboxes,now:()=>received,
      store:{async get(k){return records.has(k)?Response.json(records.get(k)):null},
        async put(k,v){if(records.has(k))return null;records.set(k,JSON.parse(v));return true}},
      async lookup(id,to){return allowConfirmation?{accepted:true,id,to,sentAt:received}:null},
      async sendBookingMail(id,message){
        sent.push({id,message})
        if(id.endsWith('MAIL-05'))throw Error('Annahme ungeklärt')
        return 'zum Versand angenommen'
      }},
    provider:{key:'test_fixture',now:()=>received,request:async(url,init)=>{
      if(url.endsWith('/customers')){
        metadata=JSON.parse(init.body).metadata
        return Response.json({id:'cst_i01',metadata,mode:'test'})
      }
      if(url.endsWith('/mandates/mdt_i01'))return Response.json({id:'mdt_i01',mode:'test',method:'creditcard',
        status:'valid',details:{cardExpiryDate:'2027-07-31'}})
      return Response.json({id:'tr_i01',customerId:'cst_i01',mode:'test',method:'creditcard',sequenceType:'first',
        metadata,amount:{currency:'EUR',value:'0.00'},status:'paid',mandateId:'mdt_i01',
        _links:{checkout:{href:'https://www.mollie.com/checkout/tr_i01'}}})
    }}}
  for(const change of [{approvedRevision:null},{live:true},{approvedOrigin:'https://other.invalid'},
      {sessions:null},{approvedMailboxes:{}},{mail:{...config.mail,lookup:null}}])
    assert.throws(()=>testHost({...config,...change}))
  assert.deepEqual([calls.length,sent.length,metadata],[0,0,undefined])
  const host=testHost(config)
  const post=(path,payload)=>host.handle(new Request(origin+path,{method:'POST',
    headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(payload)}))
  const payload=await sample('M',slot,[])
  const {reference:ref}=await (await post('/api/bestellen',payload)).json()
  assert.ok(ref)
  assert.equal((await (await post('/api/bestellen',payload)).json()).reference,ref)
  assert.equal(calls.filter(m=>m==='POST').length,1)
  assert.equal(sent.length,2)
  const {reservation,version}=await host.owner({action:'read',ref,view:'reservation'})
  const release={action:'releaseReservation',key:'test-release',ref,version,proof:reservation.editor.proof,
    plan:{pickup:windows.pickup[0],back:windows.back[0],packDate:'2027-06-10',readyDate:'2027-06-10',
      start:'',end:'',party:'',pack:'',ready:''}}
  const before=calls.length
  await host.owner({...release,preview:true})
  assert.equal(calls.length,before)
  await host.owner(release)
  assert.equal(sent.length,3)
  const {access:token}=f.mandate(ref)
  const invite='/api/einladung'
  const {proof}=await (await post(invite,{ref,token})).json()
  assert.ok(proof)
  assert.equal((await post(invite,{ref,token,provider:{status:'valid'}})).status,409)
  const setupResult=await (await post(invite,{ref,token,step:'setup',proof,accepted:true})).json()
  assert.deepEqual(setupResult,{checkout:'https://www.mollie.com/checkout/tr_i01'})
  assert.equal(f.booking(ref).status,'reserviert')
  assert.equal((await post('/api/mandat/return',{fragment:'#return=other'})).status,409)
  const notify=()=>host.handle(new Request(origin+'/api/mandat/webhook',
    {method:'POST',body:new URLSearchParams({id:'tr_i01'})}))
  assert.equal((await notify()).status,503)
  const booked=(await success(f.desk,{action:'read',ref})).order
  assert.ok(booked.bookingPending)
  const pack=command('pack',booked,{positionIds:[booked.lines[0].positionId]})
  await rejectUnchanged(f,pack)
  allowConfirmation=true
  assert.equal((await notify()).status,204)
  assert.equal((await post('/api/mandat/return',{fragment:'#return='+session.setupId})).status,200)
  f.time(slot.pack)
  await success(f.desk,pack)
  assert.equal((await notify()).status,204)
  await testHost(config).resume(ref)
  assert.equal(sent.length,5)
  assert.equal(calls.filter(m=>m==='PATCH').length,2)
  assert.equal(f.booking(ref).status,'gebucht')
})

test('I01 · isolierter Kandidat nur mit expliziter Konfiguration, keine Übernahme aus DEV',async t=>{
  const {connectTestCandidate}=await import('../dev/kalender/service.mjs')
  const dir=mkdtempSync(join(tmpdir(),'i01-'))
  const file=join(dir,'local.db')
  t.after(()=>rmSync(dir,{recursive:true}))
  const fail=()=>assert.fail('Unbeauftragte Dienstwirkung')
  const origin='https://test.invalid'
  const targets={operator:'operator@example.invalid',customer:'customer@example.invalid'}
  const config={mode:'test',origin,approvedOrigin:origin,approvedRevision:'R03-ENT-05-B',
    approvedMailboxes:targets,sessions:{save:fail,load:fail},
    calendar:{mode:'test',testCalendarId:'test',approvedCalendarId:'test',accessToken:fail,request:fail},
    mail:{mode:'test',mailboxes:targets,store:{get:fail,put:fail},sendBookingMail:fail,lookup:fail},
    provider:{key:'test_fixture',request:fail}}
  await assert.rejects(connectTestCandidate('innodb',config),/Getrennte/)
  for(const key of ['HB_DEV_NOW','HB_DEV_OFFERS']){
    const previous=process.env[key]
    process.env[key]='dev'
    try{await assert.rejects(connectTestCandidate(file,config),/Getrennte/)}
    finally{if(previous===undefined)delete process.env[key];else process.env[key]=previous}
  }
  await assert.rejects(connectTestCandidate(file,{}))
  await assert.rejects(connectTestCandidate(file,{...config,approvedRevision:null}))
  seed(file,{mats:6})
  const host=await connectTestCandidate(file,config)
  try{
    assert.equal(host.submit,undefined)
    assert.equal((await host.handle(new Request(origin+'/api/termine?burg=mini-zirkus'))).status,200)
    assert.equal((await host.handle(new Request(origin+'/einladung/'))).status,200)
    assert.equal((await host.handle(new Request(origin+'/api/dispo',{method:'POST'}))).status,403)
    await assert.rejects(host.owner({action:'localMandateResult'}))
    assert.deepEqual((await host.owner({action:'list'})).orders,[])
  }finally{await host.close()}
})
