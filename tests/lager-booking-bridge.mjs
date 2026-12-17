import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openDispatch} from '../dev/disposition/service.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {pickupHold} from '../dev/disposition/booking.mjs'

function setup(t,mats=6) {
  const dir=mkdtempSync(join(tmpdir(),'booking-'))
  const path=join(dir,'dev.db')
  seed(path,{mats})
  const connect=actor=>openDispatch(path,{actor,now:()=>received})
  const web=connect('online'),desk=connect('telefon')
  t.after(()=>{web.close();desk.close();rmSync(dir,{recursive:true})})
  const order={reference:'TEST-01234567-0000-4000-8000-0123456789AB',test:true,
    status:'ausstehend',v:{name:'PRIVATE_MARKER'},s:{slug:'partyburg',date:'2027-06-10',
    endDate:'2027-06-10',fulfilment:'pickup',extras:['safety-set-1']}}
  const phone={action:'reserve',model:'P',slot,ref:'Telefon',key:'tel'}
  return {web,desk,order,phone}
}
for(const [slug,model,n] of [['mini-zirkus','M',5],['partyburg','P',6],['clown-standard','C',6]])
  test(slug+' · vollständige Stückliste, keine Kundendaten, keine Doppelbindung',t=>{
    const {web,desk,order}=setup(t)
    order.s.slug=slug
    const receipt=pickupHold(web,order,slot)
    assert.equal(receipt.status,'held')
    assert.deepEqual(Object.fromEntries(receipt.lines.map(l=>[l.id,l.held])),
      {[model]:1,bag:1,fan:1,mat:n,vest:2,wind:1})
    assert.deepEqual(pickupHold(web,order,slot),receipt)
    const log=desk.run({action:'history',ref:order.reference})
    assert.equal(log.length,1)
    assert.ok(!JSON.stringify(log).includes('PRIVATE_MARKER'))
    order.s.slug=slug==='partyburg'?'mini-zirkus':'partyburg'
    assert.throws(()=>pickupHold(web,order,slot),{code:'KEY'})
  })
test('Telefon gewinnt zwischen Vorschau und Speichern',t=>{
  const {web,desk,order,phone}=setup(t)
  pickupHold(web,order,slot,{preview:true})
  assert.deepEqual(desk.run({action:'list'}),[])
  desk.run(phone)
  assert.throws(()=>pickupHold(web,order,slot),{code:'CONFLICT'})
  assert.deepEqual(web.run({action:'list'}).map(o=>o.ref),['Telefon'])
})
test('Online gewinnt, Storno gibt frei, Wiederholung reaktiviert nichts',t=>{
  const {web,desk,order,phone}=setup(t)
  const {version,ref}=pickupHold(web,order,slot)
  assert.throws(()=>desk.run(phone),{code:'CONFLICT'})
  desk.run({action:'cancel',ref,version,key:'cancel',reason:'Teststorno'})
  desk.run(phone)
  assert.equal(pickupHold(web,order,slot).status,'cancelled')
})
test('Verschiedene Burgen, gemeinsamer Mattenbestand reicht nicht',t=>{
  const {web,desk,order,phone}=setup(t,10)
  desk.run({...phone,model:'M',mats:5,kit:true,reason:'Anfrage'})
  assert.throws(()=>pickupHold(web,order,slot),{code:'CONFLICT'})
  assert.equal(desk.run({action:'list'}).length,1)
  desk.run({...phone,key:'other',ref:'andere'})
})
test('Unklare Zuordnung führt zu keiner Teilbindung',t=>{
  const {web,order}=setup(t)
  for(const delta of [{slug:'unbekannt'},{date:'2027-06-11'},{endDate:'2027-06-11'},
    {fulfilment:'delivery'},{extras:[]},{extras:['safety-set-2']},{extras:['safety-set-1','anhaenger']}])
    assert.throws(()=>pickupHold(web,{...order,s:{...order.s,...delta}},slot))
  assert.throws(()=>pickupHold(web,{...order,test:false},slot))
  assert.deepEqual(web.run({action:'list'}),[])
})
