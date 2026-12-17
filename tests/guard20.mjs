import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openDesk} from '../dev/disposition/desk.mjs'
import {sample} from '../dev/disposition/online.mjs'
import {slot,received,seed} from '../dev/disposition/examples.mjs'

function fixture(t,at){
  const dir=mkdtempSync(join(tmpdir(),'guard20-'))
  const path=join(dir,'test.db')
  seed(path,{mats:12})
  const desk=openDesk(path,{now:()=>at})
  const db=new DatabaseSync(path,{readOnly:true})
  const rows=prefix=>db.prepare('SELECT body FROM booking_objects WHERE object_key GLOB ?').all(prefix+'*')
  t.after(()=>{db.close();desk.close();rmSync(dir,{recursive:true})})
  return {desk,rows,setTime:value=>{at=value}}
}
for(const type of ['handover','full']) test('Keine Direktzahlung bei Sperre '+type,async t=>{
  const {desk,rows}=fixture(t,received)
  assert.ok((await desk.run({action:'block',ref:'h',type,key:'h',reason:'TEST',from:slot.start,to:slot.party})).ok)
  const payload=await sample('P',slot,[],{paymentMethod:'direct'})
  payload.wish={start:'09:00'}
  const result=await desk.run({action:'online',payload})
  assert.equal(result.code,'CONFLICT')
  assert.deepEqual(rows(''),[])
  assert.deepEqual((await desk.run({action:'list'})).orders,[])
  if(type==='handover'){
    payload.paymentMethod='reserve'
    const {order}=await desk.run({action:'online',payload})
    assert.equal(order.conflict,true)
    assert.equal(order.status,'held')
  }
})
for(const offset of [-1,0,1,1440]) test('TEL-01 · Anfrage um 09:07 · Minuten relativ zur Grenze '+offset,async t=>{
  const {desk,rows,setTime}=fixture(t,slot.start-72*3600000+(7+offset)*60000)
  const payload=await sample('P',slot,[],{surface:'hartflaeche',timeSlot:'absprache',paymentMethod:'inquiry'})
  payload.wish={start:'09:07'}
  const cmd={action:'online',payload}
  const first=await desk.run(cmd)
  assert.ok(first.ok,first.message)
  assert.equal(first.receipt.callRequested,offset>0)
  assert.equal(first.receipt.callPhone,offset>0?'00000000':undefined)
  const mail=JSON.parse(rows('dev/mail/'+first.inquiry.ref+'/customer')[0].body)
  for(const copy of [first.receipt.message,mail.text,mail.html]) assert.equal(copy.includes('rufen Sie uns'),offset>0)
  setTime(slot.end)
  assert.deepEqual((await desk.run(cmd)).receipt,first.receipt)
  assert.equal(rows('dev/mail/').length,2)
  assert.deepEqual(rows('test/orders/'),[])
})

test('RA21-1 · Keine Kontakt-, Freitext- oder Rechnungsdaten über die Leserolle',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'privacy20-')),path=join(dir,'desk.db')
  seed(path,{mats:12})
  const owner=openDesk(path,{now:()=>received}),reader=openDesk(path,{now:()=>received,rights:['read']})
  t.after(()=>{owner.close();reader.close();rmSync(dir,{recursive:true})})
  const payload=await sample('M',slot,[],{surface:'halle',paymentMethod:'inquiry',
    values:{notes:'Privat-Notiz',firstName:'Privat-Name',street:'Rechnung geheim'}})
  const {inquiry}=await owner.run({action:'online',payload})
  const {ref}=inquiry
  assert.equal(inquiry.values.firstName,'Privat-Name')
  assert.ok(!Object.hasOwn(inquiry.values,'street'))
  const {order}=await owner.run({action:'convertInquiry',ref,key:'proof',version:1,slot,
    site:'Privat-Ort',reason:'Privat-Grund',verified:true,alternative:'fixed'})
  const inspector=openDesk(path,{now:()=>received,rights:['read','inspect'],actor:'inspector'})
  t.after(()=>inspector.close())
  const verified=await inspector.run({action:'verify',ref:order.ref,version:1,key:'verify',
    site:'Privat-Ort',reason:'Privat-Prüfung',model:'M',safety:true})
  assert.equal(verified.ok,true)
  assert.equal(verified.order.safety.site,undefined)
  const db=new DatabaseSync(path,{readOnly:true})
  try {
    const record=table=>JSON.parse(db.prepare('SELECT body FROM '+table+' WHERE ref=?').get(order.ref).body)
    const projected=record('business')
    assert.deepEqual(projected.safety,record('dis_orders').safety)
    assert.equal(projected.safety.reason,'Privat-Prüfung')
    assert.equal(projected.inquiryRef,ref)
  } finally {db.close()}
  for(const cmd of [{action:'inquiry',ref},{action:'inquiries'},{action:'list'},
    {action:'read',ref:order.ref},{action:'history',ref:order.ref},{action:'calendar',from:slot.pack,to:slot.ready}]) {
    const result=await reader.run(cmd)
    assert.ok(result.ok)
    assert.doesNotMatch(JSON.stringify(result),/Privat-|Rechnung geheim|example\.invalid/)
  }
})
