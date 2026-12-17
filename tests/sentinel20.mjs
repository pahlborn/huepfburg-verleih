// HB-DEV-020 R01 · EP-02/03. Independent service checks with isolated InnoDB.
// Run after build:booking, with HB_DEV_PACKAGE and HB_MARIADB_BASE as in local.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {dirname,join} from 'node:path'
import {bookingStore} from '../deploy/netcup/storage.cjs'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {install,importFixture} from '../dev/innodb/migrate.mjs'
import {openInnoDesk} from '../dev/innodb/desk.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'

const sha=key=>createHash('sha256').update(key).digest('hex')
const online=payload=>({action:'online',payload})
const s1='safety-set-1',s2='safety-set-2'
const notes='DEV Standort West'
const bindings=['events','batch_members','dis_orders','dis_blocks','dis_keys','dis_log',
  'business','local_calendar','local_reminders','local_mail']
const all=[...bindings,'booking_objects','web_receipts']
const convert=ref=>({action:'convertInquiry',ref,version:1,key:'convert',slot,
  site:'Prüfort DEV',verified:true,alternative:'fixed',reason:'Standort und Alternative geprüft'})
async function ask(model='P',surface='hartflaeche',extras=[],delivery=false,values={}) {
  const cmd=await sample(model,{...slot,delivery},extras,{surface,values:{notes,...values},paymentMethod:'inquiry'})
  cmd.wish={start:'09:00',party:'11:00',end:'19:00'}
  return cmd
}
async function fixture(t,mats=12) {
  const db=await startLocal(),socket=db.socket
  let c,now=received
  t.after(async()=>{c?.destroy();await db.close()})
  c=await connection(socket)
  const file=join(dirname(socket),'start.db')
  seed(file,{mats})
  await install(c)
  await importFixture(c,file)
  const restart=async()=>{
    await c.end()
    await db.restart()
    c=await connection(socket)
  }
  async function open(rights) {
    const d=await openInnoDesk({socket,now:()=>now,rights})
    t.after(()=>d.close())
    return d
  }
  const desk=await open()
  async function run(cmd,code) {
    const r=await desk.run(cmd)
    const label=[cmd.action,cmd.payload?.selection.slug,cmd.payload?.values.surface,
      cmd.payload?.selection.extras,r.code,r.message].filter(Boolean).join(' ')
    assert.equal(r.code,code,label)
    assert.equal(r.ok,!code,label)
    return r
  }
  const rows=async table=>(await c.query('SELECT * FROM '+table+' ORDER BY 1,2'))[0]
  async function snapshot(tables=all) {
    const result={}
    for(const table of tables) result[table]=await rows(table)
    return result
  }
  const object=async key=>{
    const [row]=(await c.execute('SELECT body FROM booking_objects WHERE object_key=?',[key]))[0]
    assert.ok(row,key)
    return JSON.parse(row.body)
  }
  return {run,open,desk,rows,snapshot,restart,object,get connection(){return c},time:at=>{now=at}}
}

test('S20-01 · 12 Direktwege mit Preis, Checkout und genau einer Bindung je Schlüssel',async t=>{
  const f=await fixture(t)
  let index=0
  for(const model of 'MPC') for(const delivery of [false,true]) for(const extras of [[],[s1]]) {
    const offset=index++*7*86400000
    const target={...slot,delivery,party:slot.party+offset,end:slot.end+offset}
    const payload=await sample(model,target,extras,{paymentMethod:'direct'})
    const cmd=online(payload)
    const {receipt,order}=await f.run(cmd)
    const {ref}=order
    assert.equal(receipt.reference,ref)
    assert.equal(receipt.checkout,true)
    assert.equal(order.status,'held')
    assert.equal(order.model,model)
    assert.equal(order.wish.delivery,delivery)
    assert.deepEqual(order.bom.offers,extras.length?['S1']:[])
    const saved=await f.object('test/orders/'+sha(payload.key))
    const payment=await f.object('dev/payment/'+ref)
    assert.equal(saved.price.totalCents,payload.totalCents)
    assert.equal(saved.reference,ref)
    assert.equal(payment.amount.value,(payload.totalCents/100).toFixed(2))
    assert.equal(payment.status,'open')
    assert.equal(payment.metadata.reference,ref)
    const before=await f.snapshot()
    assert.deepEqual((await f.run(cmd)).receipt,receipt)
    assert.deepEqual(await f.snapshot(),before)
  }
  const keys=(await f.rows('booking_objects')).map(r=>String(r.object_key))
  for(const prefix of ['test/orders/','test/checkout/','dev/payment/','dev/calendar/'])
    assert.equal(keys.filter(k=>k.startsWith(prefix)).length,12,prefix)
  for(const table of ['dis_orders','business','local_calendar']) assert.equal((await f.rows(table)).length,12)
})

test('S20-02 · 27 Anfragen, jeder Direktversuch abgewiesen, keine Bindung oder Zahlung',async t=>{
  const f=await fixture(t)
  const base=await f.snapshot(bindings)
  const refs=new Set()
  const cases=[
    ['hartflaeche',[]],['hartflaeche',[s1]],['hartflaeche',[s2]],
    ['halle',[]],['unklar',[]],['sonstiges',[]],
    ['rasen',['schallschutz']],['rasen',[s2]],['rasen',[],{anchoringUnclear:true}]
  ]
  for(const model of 'MPC') for(const [surface,extras,values] of cases) {
    const delivery=refs.size%2===1
    const payload=await ask(model,surface,extras,delivery,values)
    const prior=await f.snapshot()
    await f.run(online({...payload,paymentMethod:'direct'}),'RESELECT')
    assert.deepEqual(await f.snapshot(),prior)
    const {receipt,inquiry,order}=await f.run(online(payload))
    assert.equal(order,undefined)
    assert.equal(receipt.inquiry,true)
    assert.ok(!receipt.checkout)
    const {ref}=inquiry
    assert.equal(ref,receipt.reference)
    assert.equal(refs.has(ref),false)
    refs.add(ref)
    assert.equal(inquiry.model,model)
    assert.equal(inquiry.status,'open')
    assert.equal(inquiry.surface,surface)
    assert.deepEqual(inquiry.extras,extras)
    assert.equal(inquiry.notes,notes)
    assert.equal(inquiry.wish.delivery,delivery)
    for(const [key,value] of Object.entries(payload.wish)) assert.equal(inquiry.wish[key],value)
    const saved=await f.object('test/inquiries/'+sha(payload.key))
    assert.equal(saved.reference,ref)
    assert.equal(saved.v.surface,surface)
    assert.equal(saved.s.slug,payload.selection.slug)
    assert.equal(saved.price.totalCents,payload.totalCents)
    const mail=await f.object('dev/mail/'+ref+'/customer')
    await f.object('dev/mail/'+ref+'/operator')
    for(const body of [receipt.message,mail.text,mail.html]) {
      assert.match(body,/unverbindlich/i)
      assert.match(body,/keine Zahlung/i)
      assert.match(body,/Termin.*buchbar/i)
    }
    assert.deepEqual(await f.snapshot(bindings),base)
  }
  const keys=(await f.rows('booking_objects')).map(r=>String(r.object_key))
  assert.equal(keys.filter(k=>k.startsWith('dev/mail/')).length,2*refs.size)
  assert.ok(keys.every(k=>/^(test\/(routes|inquiries)|dev\/mail)\//.test(k)))
  assert.deepEqual((await f.run({action:'list'})).orders,[])
  for(const slug of ['mini-zirkus','partyburg','clown-standard'])
    assert.deepEqual((await f.run({action:'availability',slug})).days,[])
  const {inquiries,stats}=await f.run({action:'inquiries'})
  assert.deepEqual(new Set(inquiries.map(i=>i.ref)),refs)
  assert.equal(stats.reduce((sum,row)=>sum+row.count,0),27)
})

test('S20-03 · Pflichtfelder, Anhänger, Preisabweichung und Rückweg aus alter Zahlungswahl',async t=>{
  const f=await fixture(t)
  const payload=await ask()
  const {selection,values}=payload
  const base=await f.snapshot()
  for(const patch of [
    {values:{...values,surface:''}},{values:{...values,email:''}},
    {values:{...values,privacyAccepted:false}},{totalCents:payload.totalCents+1},
    {selection:{...selection,extras:['anhaenger']}},{selection:{...selection,quantity:2}},
    {wish:{start:'25:00'}},{wish:{start:'12:00',end:'11:00'}}
  ]) {
    const r=await f.desk.run(online({...payload,...patch}))
    assert.equal(r.ok,false,JSON.stringify(patch))
    assert.ok(['INVALID','RESELECT'].includes(r.code),r.code)
    assert.deepEqual(await f.snapshot(),base)
  }
  await f.run(online({...payload,paymentMethod:'reserve'}),'RESELECT')
  const {inquiry}=await f.run(online(payload))
  const state=await f.snapshot()
  await f.run(online({...payload,values:{...values,surface:'rasen'},paymentMethod:'direct'}),'KEY')
  const {default:site}=await import('../dist/server/index.js')
  const origin='https://dev.invalid'
  const env={PUBLIC_ORIGIN:origin,REVIEW:{},BUCKET:bookingStore(f.connection),MOLLIE_TEST_KEY:'test_dummy',
    GOOGLE_TEST_CALENDAR_ID:'synthetic@group.calendar.google.com'}
  const blocked=t.mock.method(globalThis,'fetch',async()=>{throw Error('Kein externer Dienst')})
  const status=await site.fetch(new Request(origin+'/api/mollie/status?vorgang='+payload.key),env)
  assert.equal(status.status,404)
  const invite=await site.fetch(new Request(origin+'/api/invite',{method:'POST',
    headers:{origin,'Content-Type':'application/json'},
    body:JSON.stringify({action:'start',token:payload.key+randomUUID()})}),env)
  assert.equal(invite.status,403)
  assert.equal(blocked.mock.callCount(),0)
  assert.deepEqual(await f.snapshot(),state)
  assert.equal((await f.run({action:'inquiry',ref:inquiry.ref})).inquiry.status,'open')
})

test('S20-04 · Doppelklick, Antwortverlust, Neustart, Zwischenbelegung und erfolglose Übernahme',async t=>{
  const f=await fixture(t)
  const payload=await ask()
  const cmd=online(payload)
  const peer=await f.open()
  const [a,b]=await Promise.all([f.run(cmd),peer.run(cmd)])
  assert.deepEqual(a.receipt,b.receipt)
  const {ref}=a.inquiry
  const first=await f.snapshot()
  await f.restart()
  assert.deepEqual((await f.run(cmd)).receipt,a.receipt)
  assert.deepEqual(await f.snapshot(),first)
  const {order}=await f.run(online(await sample('P',slot)))
  assert.equal(order.status,'held')
  const before=await f.snapshot()
  await f.run({...convert(ref),agreed:true},'CONFLICT')
  assert.deepEqual(await f.snapshot(),before)
  assert.equal((await f.run({action:'inquiry',ref})).inquiry.status,'open')
  assert.deepEqual((await f.run({action:'read',ref:order.ref})).order,order)
  assert.equal((await f.rows('dis_orders')).length,1)
})

test('S20-05 · Rechte, Standortnachweis, Vorschau, konkurrierende Übernahme und erneuter Eingang',async t=>{
  const f=await fixture(t)
  const payload=await ask('P','hartflaeche',[s1])
  const {inquiry:{ref}}=await f.run(online(payload))
  const cmd={...convert(ref),slot:{...slot,party:slot.party+3600000}}
  const state=await f.snapshot()
  const reader=await f.open(['read'])
  assert.equal((await reader.run(cmd)).code,'DENIED')
  for(const patch of [{verified:false},{reason:''},{site:''},{alternative:'water'},{version:0}]) {
    const r=await f.desk.run({...cmd,...patch})
    assert.equal(r.ok,false)
    assert.ok(['INVALID','CONFLICT','VERSION'].includes(r.code),r.code)
  }
  await f.run({...cmd,preview:true})
  assert.deepEqual(await f.snapshot(),state)
  const peer=await f.open()
  const both=await Promise.all([f.desk.run(cmd),peer.run({...cmd,key:'peer'})])
  assert.equal(both.filter(r=>r.ok).length,1,JSON.stringify(both.map(r=>r.code)))
  assert.ok(['VERSION','CONFLICT'].includes(both.find(r=>!r.ok).code))
  const {order,inquiry}=both.find(r=>r.ok)
  assert.equal(order.ref,inquiry.orderRef)
  assert.equal(inquiry.status,'converted')
  assert.equal(order.source,'inquiry')
  assert.equal(order.status,'held')
  assert.equal(order.dueAt,received+72*3600000)
  assert.deepEqual(order.bom.offers,['S1'])
  assert.equal(order.lines.find(l=>l.id==='mat').held,6)
  const after=await f.snapshot()
  const replay=await f.run({...cmd,key:both[0].ok?'convert':'peer'})
  assert.equal(replay.order.ref,order.ref)
  assert.equal((await f.run(online(payload))).inquiry.status,'converted')
  assert.deepEqual(await f.snapshot(),after)
  for(const table of ['dis_orders','business','local_calendar']) assert.equal(after[table].length,1)
  assert.ok(!after.booking_objects.some(r=>String(r.object_key).startsWith('dev/payment/')))
})

test('S20-06 · begründete Ablehnung und anonymisierte Auswertung',async t=>{
  const f=await fixture(t)
  const {inquiry:{ref}}=await f.run(online(await ask('M','halle')))
  const cmd={action:'declineInquiry',ref,version:1,key:'no',reason:'DEV Ort zu klein',reasonCode:'site'}
  const reader=await f.open(['read'])
  assert.equal((await reader.run(cmd)).code,'DENIED')
  for(const patch of [{reason:''},{reasonCode:'personenbezogener Freitext'}])
    assert.equal((await f.desk.run({...cmd,...patch})).ok,false)
  const {inquiry}=await f.run(cmd)
  assert.equal(inquiry.status,'declined')
  assert.equal(inquiry.reason,cmd.reason)
  const after=await f.snapshot()
  assert.deepEqual((await f.run(cmd)).inquiry,inquiry)
  assert.equal((await f.desk.run(convert(ref))).ok,false)
  assert.deepEqual(await f.snapshot(),after)
  const {stats}=await f.run({action:'inquiries'})
  assert.equal(stats.length,1)
  const [row]=stats
  assert.deepEqual([row.model,row.surface,row.status,row.reasonCode,row.count],['M','halle','declined','site',1])
  assert.ok(Object.keys(row).every(k=>['model','surface','status','reasonCode','alternative','count'].includes(k)))
  assert.ok(!JSON.stringify(stats).includes(ref))
  assert.equal(after.dis_orders.length,0)
})

test('S20-07 · S2 erfordert abgestimmte Alternative und bindet nie Wasser',async t=>{
  const f=await fixture(t)
  const {inquiry:{ref}}=await f.run(online(await ask('M','hartflaeche',[s2])))
  const state=await f.snapshot()
  const cmd={...convert(ref),slot:{...slot,party:slot.party+3600000}}
  await f.run(cmd,'CONFLICT')
  assert.deepEqual(await f.snapshot(),state)
  f.time(received+86400000)
  const {order,inquiry}=await f.run({...cmd,agreed:true})
  assert.deepEqual(order.bom.offers,['S1'])
  assert.deepEqual(inquiry.extras,[s2])
  assert.equal(order.lines.find(l=>l.id==='mat').held,5)
  assert.ok(order.lines.every(l=>['mat','M','vest','wind','bag','fan'].includes(l.id)))
  assert.equal(order.dueAt,received+96*3600000)
  assert.equal(order.inquiryRef,ref)
  assert.equal(inquiry.alternative,'fixed')
  const {stats}=await f.run({action:'inquiries'})
  assert.equal(stats[0].alternative,'fixed')
  assert.equal(stats[0].status,'converted')
  assert.equal(stats[0].count,1)
  await f.restart()
  assert.equal((await f.run({action:'inquiry',ref})).inquiry.orderRef,order.ref)
})

test('S20-08 · Knappe gemeinsame Matten verhindern eine zweite Übernahme verschiedener Modelle',async t=>{
  const f=await fixture(t,10)
  const cmds=[]
  for(const model of 'MP') {
    const {inquiry:{ref}}=await f.run(online(await ask(model,'hartflaeche',[s1])))
    cmds.push({...convert(ref),key:model,slot:{...slot,party:slot.party+3600000}})
  }
  const both=await Promise.all(cmds.map(cmd=>f.desk.run(cmd)))
  assert.equal(both.filter(r=>r.ok).length,1)
  assert.equal(both.find(r=>!r.ok).code,'CONFLICT')
  const {inquiries}=await f.run({action:'inquiries'})
  assert.deepEqual(inquiries.map(i=>i.status).sort(),['converted','open'])
  const [order]=await f.rows('dis_orders')
  assert.equal(JSON.parse(order.body).ref,both.find(r=>r.ok).order.ref)
  for(const table of ['dis_orders','business','local_calendar']) assert.equal((await f.rows(table)).length,1)
})

test('S20-09 · Übergabesperre, Eignung und Auftrag werden beim Übernehmen erneut geprüft',async t=>{
  const f=await fixture(t)
  const {inquiry:{ref}}=await f.run(online(await ask('C','unklar',[],true)))
  const cmd={...convert(ref),slot:{...slot,party:slot.party+3600000,delivery:true,collection:true}}
  await f.run({...cmd,preview:true})
  await f.run({action:'block',ref:'Pause',key:'pause',type:'handover',reason:'DEV',
    from:slot.start,to:slot.party})
  const blocked=await f.snapshot()
  await f.run(cmd,'CONFLICT')
  assert.deepEqual(await f.snapshot(),blocked)
  await f.run({action:'unblock',ref:'Pause',blockKey:'pause',key:'frei',reason:'DEV'})
  const start=await f.snapshot()
  f.time(slot.start+1)
  await f.run(cmd,'CONFLICT')
  assert.deepEqual(await f.snapshot(),start)
})

test('S21-01 · gleicher Inhalt, geänderte Nutzlast und tatsächliche Zwischenbelegung',async t=>{
  const f=await fixture(t)
  const payload=await ask()
  const {receipt}=await f.run(online(payload))
  const before=await f.snapshot()
  await f.restart()
  const reverse=o=>Object.fromEntries(Object.entries(o).reverse())
  const same={...payload,selection:reverse(payload.selection),values:reverse(payload.values),wish:reverse(payload.wish)}
  assert.deepEqual((await f.run(online(same))).receipt,receipt)
  for(const patch of [{values:{...payload.values,notes:'Anderer Standort'}},
    {wish:{...payload.wish,start:'09:07'}},{totalCents:payload.totalCents+1}]) {
    await f.run(online({...payload,...patch}),'KEY')
  }
  assert.deepEqual(await f.snapshot(),before)
  const regular=await sample('P',slot)
  const booking=await f.run(online(regular))
  const after=await f.snapshot()
  await f.run(online({...regular,wish:{start:'09:07'}}),'KEY')
  await f.run(online({...regular,key:randomUUID()}),'CONFLICT')
  assert.deepEqual((await f.run(online(regular))).receipt,booking.receipt)
  assert.deepEqual(await f.snapshot(),after)
})

test('S21-01 · Anfrage aus R01 bleibt trotz anderer Feldreihenfolge lesbar',async t=>{
  const f=await fixture(t)
  const payload=await ask()
  const {receipt}=await f.run(online(payload))
  const key='test/inquiries/'+sha(payload.key)
  const record=await f.object(key)
  record.digest=sha(JSON.stringify([record.s,record.v,record.price.totalCents,'inquiry',record.wish]))
  await f.connection.execute('UPDATE booking_objects SET body=? WHERE object_key=?',[JSON.stringify(record),key])
  const before=await f.snapshot()
  const values=Object.fromEntries(Object.entries(payload.values).reverse())
  assert.deepEqual((await f.run(online({...payload,values}))).receipt,receipt)
  await f.run(online({...payload,values:{...values,notes:'geändert'}}),'KEY')
  assert.deepEqual(await f.snapshot(),before)
})
