import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {sample,submit,syncOrder} from '../dev/disposition/online.mjs'
import {slot,received} from '../dev/disposition/examples.mjs'
import {instant} from '../dev/lager/berlin.mjs'

function fixture(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  async function run(fn){
    db.exec('BEGIN IMMEDIATE')
    try {
      const result=await fn()
      db.exec('COMMIT')
      return result
    } catch(error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const book=(payload,accept=()=>{},now=received)=>run(()=>submit(db,payload,accept,now))
  const sync=(ref,projection)=>run(()=>syncOrder(db,ref,projection))
  const rows=prefix=>db.prepare('SELECT body FROM booking_objects WHERE object_key GLOB ?').all(prefix+'*')
    .map(row=>JSON.parse(row.body))
  return {book,sync,rows,db}
}

for (const [model,base] of Object.entries({M:16900,P:19900,C:20900})) {
  for (const delivery of [false,true]) test('Worker · '+model+' · '+(delivery?'Lieferung':'Selbstabholung'),async t=>{
    const {book,rows}=fixture(t)
    const payload=await sample(model,{...slot,delivery,collection:delivery})
    let entry
    const saved=await book(payload,order=>entry=order)
    assert.equal(entry.status,'ausstehend')
    assert.deepEqual(entry.s,payload.selection)
    assert.equal(entry.price.totalCents,base+(model==='M'?5800:6800)+(delivery?5900:0))
    assert.equal(entry.reference,saved.reference)
    assert.equal(entry.review.clock.receivedAt,received)
    assert.equal(entry.review.clock.dueAt,instant('2027-05-04T10:00'))
    assert.equal(entry.review.clock.prepareAt,instant('2027-06-10T06:00'))
    assert.deepEqual(saved.receipt,{reference:entry.reference,test:true,callRequested:false,mail:'zum Versand angenommen'})
    assert.deepEqual(await book(payload,assert.fail,received+60000),saved)
    assert.equal(rows(saved.orderKey)[0].status,'reserviert')
    assert.equal(rows('dev/calendar/').length,1)
    assert.equal(rows('dev/mail/').length,2)
    assert.equal(rows('dev/reminder/').length,1)
    assert.equal(rows('test/holds/')[0].entries.length,1)
  })
}

test('Worker · Preisfehler, Bestandskonflikt und Wiederholung mit abweichenden Angaben',async t=>{
  const {book,rows,db}=fixture(t)
  const p=await sample('P',slot)
  await assert.rejects(book({...p,totalCents:1},assert.fail),{status:400})
  const error=Object.assign(Error('Komponente belegt.'),{code:'CONFLICT'})
  await assert.rejects(book(p,()=>{
    assert.equal(rows('dev/').length,0)
    db.exec('CREATE TABLE rollback_probe(v TEXT)')
    throw error
  }),e=>e===error)
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get().n,0)
  await book(p)
  await assert.rejects(book({...p,values:{...p.values,notes:'Änderung'}},assert.fail),{status:409})
  assert.equal(rows('test/orders/').length,1)
})

test('Worker · Umbuchung und Storno synchronisieren Belegung, Original und Frist bleiben erhalten',async t=>{
  const {book,sync,rows}=fixture(t)
  const p=await sample('C',slot)
  const {reference,orderKey}=await book(p)
  const next=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+86400000:v]))
  await sync(reference,{slot:next,version:2,status:'booked'})
  const [order]=rows(orderKey)
  assert.equal(order.status,'gebucht')
  assert.deepEqual(order.s,p.selection)
  assert.equal(order.review.clock.receivedAt,received)
  assert.deepEqual(order.disposition.slot,next)
  const [event]=rows('dev/calendar/')
  assert.equal(event.start.date,'2027-06-11')
  assert.equal(event.end.date,'2027-06-12')
  assert.match(event.summary,/GEBUCHT/)
  const changed=await sample('C',next)
  await assert.rejects(book(changed),{status:409})
  await book({...p,key:randomUUID()})
  await sync(reference,{slot:next,version:3,status:'cancelled'})
  assert.equal(rows('dev/calendar/'+reference)[0].status,'cancelled')
  await book(changed)
  assert.equal((await book(p,assert.fail)).reference,reference)
  assert.equal(rows('test/holds/')[0].entries.length,2)
})

for (const [surface,timeSlot,expected] of [
  ['rasen','vormittag',false],['rasen','absprache',true],
  ['sonstiges','vormittag',true],['hartflaeche','vormittag',true]
]) test('TEL-01 · '+surface+' · '+timeSlot,async t=>{
  const {book,rows}=fixture(t)
  const p=await sample('M',slot,[],{surface,timeSlot,paymentMethod:surface==='hartflaeche'?'direct':'reserve'})
  if(surface!=='rasen'){
    await assert.rejects(book(p),{code:'RESELECT'})
    p.paymentMethod='inquiry'
    const {receipt}=await book(p,assert.fail,instant('2027-06-08T10:00'))
    assert.equal(receipt.inquiry,true)
    assert.equal(rows('dev/mail/').length,2)
    assert.deepEqual(rows('test/orders/'),[])
    return
  }
  const {receipt,orderKey}=await book(p,()=>{},instant('2027-06-08T10:00'))
  assert.equal(receipt.callRequested,expected)
  assert.equal(rows(orderKey)[0].review.clock.short,expected)
  assert.equal(rows('dev/mail/').length,expected?3:2)
  assert.equal(rows('dev/payment/').length,0)
})

test('Worker · direkter Test-Checkout bleibt lokal, einmalig und ohne Token in der Rückgabe',async t=>{
  const {book,rows}=fixture(t)
  const p=await sample('M',slot,[],{paymentMethod:'direct'})
  const first=await book(p)
  assert.deepEqual(await book(p,assert.fail),first)
  assert.deepEqual(first.receipt,{reference:first.reference,test:true,checkout:true,callRequested:false})
  assert.equal(rows('dev/payment/').length,1)
  assert.equal(rows('dev/payment/')[0].amount.value,'169.00')
  assert.equal(rows('test/checkout/').length,1)
})
