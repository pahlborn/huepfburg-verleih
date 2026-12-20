import {packOrder} from './pack-order.mjs'
import {legacyOrder} from './legacy20.mjs'
// #62 · open online wishes through Worker, dispatch, warehouse and effects.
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

const hour=3600000
const shift=n=>Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+n*24*hour:v]))
const plan=(ref,slot,version=1)=>({action:'plan',ref,slot,key:'plan-'+ref+'-'+version,version,reason:'Termin abgestimmt'})

function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'hb18-plan-'))
  const path=join(dir,'dev.db')
  seed(path,{mats:6})
  let at=received
  const desk=openDesk(path,{now:()=>at})
  const db=new DatabaseSync(path,{readOnly:true})
  t.after(()=>{db.close();desk.close();rmSync(dir,{recursive:true})})
  const worker=prefix=>db.prepare('SELECT body FROM booking_objects WHERE object_key GLOB ?').all(prefix+'*')
    .map(row=>JSON.parse(row.body))
  async function run(cmd,code) {
    const result=await desk.run(cmd)
    assert.equal(result.ok,!code,cmd.action+' '+(result.message??''))
    assert.equal(result.code,code)
    return result
  }
  const stock=async(from=slot.pack,to=slot.ready)=>(await desk.stock({action:'read',scenario:{from,to}})).summary
  return {run,path,worker,db,stock,setTime:value=>{at=value}}
}

for(const model of ['M','P','C']) for(const delivery of [false,true]) {
  test('Ohne Plan · '+model+' · '+(delivery?'Lieferung':'Selbstabholung')+' bis zur Freigabe',async t=>{
    const {run,worker,stock,setTime,db}=setup(t)
    const target={...slot,delivery,collection:delivery}
    const payload=await sample(model,target)
    const request={action:'online',payload}
    const {order,receipt}=await run(request)
    const {ref,version}=order
    assert.deepEqual(order.wish,{date:'2027-06-10',endDate:'2027-06-10',timeSlot:'vormittag',delivery})
    assert.equal(order.pendingPlan,true)
    assert.equal(order.status,'held')
    assert.equal(order.original,null)
    assert.equal(order.slot,null)
    assert.equal(ref,receipt.reference)
    assert.equal(order.clock.receivedAt,received)
    assert.equal(order.originalClock.dueAt,instant('2027-05-04T10:00'))
    assert.equal((await stock()).mat.free,model==='M'?1:0)
    const {from,to}=order.hold
    assert.deepEqual((await run({action:'calendar',from,to:from+1})).orders,[order])
    assert.deepEqual((await run({action:'calendar',from:to,to:to+1})).orders,[])
    const command=plan(ref,target)
    await run({action:'confirm',key:'early',ref,version},'CONFLICT')
    await run({action:'issue',key:'early',ref,version,all:true},'CONFLICT')
    await run({...command,preview:true})
    for(const table of ['local_calendar','business','dis_orders']) {
      const row=JSON.parse(db.prepare('SELECT body FROM '+table).get().body)
      assert.equal(row.slot,null)
      assert.equal(row.pendingPlan,true)
    }
    const {history}=await run({action:'history',ref})
    assert.equal(history.length,1)
    assert.equal(history[0].request.slot,null)
    assert.equal(history[0].after.slot,null)
    assert.equal(worker('dev/calendar/')[0].slot,null)
    const {order:planned}=await run(command)
    assert.deepEqual((await run(command)).order,planned)
    assert.deepEqual((await run(request)).order,planned)
    assert.equal(planned.pendingPlan,false)
    assert.equal(planned.status,'held')
    assert.deepEqual(planned.original,target)
    assert.equal(planned.clock.prepareAt,target.pack)
    assert.deepEqual(planned.originalClock,order.clock)
    assert.equal(planned.dueAt,order.dueAt)
    assert.equal((await stock(from,slot.pack))[model].free,1)
    await run({action:'confirm',ref,version:2,key:'ok'})
    const [saved]=worker('test/orders/')
    assert.equal(saved.status,'gebucht')
    assert.equal(saved.price.totalCents,payload.totalCents)
    assert.deepEqual(saved.disposition.slot,target)
    assert.equal(saved.reference,ref)
    assert.deepEqual(worker('dev/calendar/')[0].slot,target)
    setTime(slot.start)
    const packed=await packOrder(run,ref)
    await run({action:'issue',ref,key:'out',...packed})
    setTime(slot.end)
    const returned=await run({action:'return',ref,version:packed.version+1,key:'back',positionIds:packed.positionIds})
    assert(returned.order.lines.every(l=>l.toCheck===l.held))
    setTime(slot.ready)
    await run({action:'check',clean:true,dry:true,passed:true,ref,version:packed.version+2,key:'clean',positionIds:packed.positionIds,reason:'Kontrolle'})
    assert.equal((await stock(slot.ready,slot.ready+hour))[model].free,0)
    const query={action:"availability",slug:payload.selection.slug}
    assert.ok((await run(query)).days.includes("2027-06-11"))
    await run({action:'release',ref,version:packed.version+3,key:'ready',positionIds:packed.positionIds})
    assert.equal((await stock(slot.ready,slot.ready+hour))[model].free,1)
    assert.ok(!(await run(query)).days.includes("2027-06-11"))
  })
}

test('Beide Wege und Feier bleiben Wünsche, Änderungen erfordern Zustimmung und Grund',async t=>{
  const {run,worker}=setup(t)
  const payload=await sample('P',slot,[],{timeSlot:'absprache'})
  const wish={start:'09:00',party:'10:00',end:'19:00'}
  for(const invalid of [null,[],{start:'9:00'},{end:'24:00'},{party:'19:00',end:'18:00'},{email:'DEV'}])
    await run({action:'online',payload:{...payload,wish:invalid}},'INVALID')
  assert.deepEqual(worker('test/orders/'),[])
  const {order}=await run({action:'online',payload:{...payload,wish}})
  const {ref}=order
  assert.deepEqual(order.wish,{...wish,date:'2027-06-10',endDate:'2027-06-10',timeSlot:'absprache',delivery:false})
  await run({action:'online',payload:{...payload,wish:{...wish,end:'18:00'}}},'KEY')
  for(const k of Object.keys(wish)) await run(plan(ref,{...slot,[k]:slot[k]+60000}),'CONFLICT')
  await run(plan(ref,slot))
  const changed=plan(ref,{...slot,end:slot.end-hour},2)
  await run(changed,'CONFLICT')
  await run({...changed,agreed:true,reason:''},'INVALID')
  await run({...changed,agreed:true,slot:shift(1)},'INVALID')
  await run({...changed,agreed:true})
  await run({...changed,key:'stale'},'VERSION')
  const [saved]=worker('test/orders/')
  assert.equal(saved.disposition.slot.end,changed.slot.end)
  assert.deepEqual(saved.disposition.wish,order.wish)
  assert.equal(saved.disposition.status,'held')
})

test('Kurzfristiger Wunsch ohne konkrete Uhrzeiten gibt die DEV-Rufnummer des Workers zurück',async t=>{
  const {run,setTime}=setup(t)
  setTime(slot.start-48*hour)
  const {order,receipt}=await run({action:'online',payload:await sample('P',slot,[],{timeSlot:'absprache'})})
  assert.equal(receipt.callRequested,true)
  assert.equal(receipt.callPhone,'00000000')
  assert.equal(order.slot,null)
})

test('Offene Bindung mit Vortag schützt Bestand bis Ablehnung, Uhrzeit und Rechte werden geprüft',async t=>{
  const {run,path,stock}=setup(t)
  const payload=await sample('P',slot,undefined,{timeSlot:'vortag'})
  const {order:{ref,hold}}=await run({action:'online',payload})
  assert.equal(hold.from,instant('2027-06-09T00:00'))
  assert.equal(hold.to,instant('2027-06-11T00:00'))
  const prior=shift(-1)
  const tel={action:'reserve',ref:'TEL',key:'tel',slot:prior,model:'P'}
  await run(tel,'CONFLICT')
  await run({...tel,model:'M',mats:1,reason:'Probe'},'CONFLICT')
  await run(plan(ref,slot),'INVALID')
  const reader=openDesk(path,{rights:['read'],now:()=>received})
  try {assert.equal((await reader.run(plan(ref,slot))).code,'DENIED')} finally {reader.close()}
  await run({action:'reject',ref,version:1,key:'no',reason:'nicht verfügbar'})
  assert.equal((await stock()).mat.free,6)
  await run(tel)
})

test('Sperren, Verlängerung der Vorbereitung und abweichendes Zeitfenster blockieren den Plan',async t=>{
  const {run}=setup(t)
  const block={action:'block',ref:'Pause',key:'pause',type:'full',from:slot.start,to:slot.party,reason:'DEV'}
  const payload=await sample('P',slot,[],{timeSlot:'nachmittag'})
  await run(block)
  await run({action:'online',payload},'CONFLICT')
  await run({action:'unblock',ref:'Pause',key:'free',blockKey:'pause',reason:'DEV'})
  await run({...block,key:'break',type:'handover'})
  const {order:{ref}}=await run({action:'online',payload})
  const command={...plan(ref,slot),agreed:true}
  await run(command,'CONFLICT')
  await run({action:'unblock',ref:'Pause',key:'done',blockKey:'break',reason:'DEV'})
  await run(plan(ref,slot),'CONFLICT')
  await run({action:'reserve',ref:'TEL',key:'tel',slot:shift(-1),model:'P'})
  await run({...command,slot:{...slot,pack:shift(-1).end}},'CONFLICT')
  await run(command)
})

test('Samstag und Sonntag benötigen beim zweiten konkreten Plan einen Personalnachweis',async t=>{
  const {run}=setup(t)
  const sat=shift(2),sun=shift(3)
  const {order:a}=await run({action:'online',payload:await sample('P',sat)})
  const {order:b}=await run({action:'online',payload:await sample('P',sun)})
  await run(plan(a.ref,sat))
  await run(plan(b.ref,sun),'INVALID')
  await run({...plan(b.ref,sun),weekend:{checked:true,personAvailable:true,by:'DEV'}})
  await run({action:'confirm',ref:b.ref,version:2,key:'sunday'})
})

test('Offener Checkout bleibt geschützt, auch bei Planung und Storno',async t=>{
  const {run,worker}=setup(t)
  const payload=await sample('M',slot,[],{paymentMethod:'direct'})
  const {order:{ref}}=await run({action:'online',payload})
  await run(plan(ref,slot),'CONFLICT')
  await run({action:'cancel',ref,version:1,key:'cancel',reason:'DEV'},'CONFLICT')
  assert.equal(worker('dev/payment/')[0].status,'open')
  assert.equal(worker('test/orders/')[0].disposition.version,1)
})

test('Ballast bleibt gesperrt, Eigenabsicherung muss separat geprüft werden',async t=>{
  const {run,path}=setup(t)
  const options={surface:'hartflaeche'}
  await run({action:'online',payload:await sample('P',slot,['safety-set-2'],options)},'RESELECT')
  const migrated=join(dirname(path),'converted.db')
  const order=await legacyOrder(migrated,{action:'online',payload:await sample('P',slot,[],options)})
  const migratedDesk=openDesk(migrated,{now:()=>received})
  t.after(()=>migratedDesk.close())
  async function checkOld(cmd,code) {
    const r=await migratedDesk.run(cmd)
    assert.equal(r.code,code,r.message)
    assert.equal(r.ok,!code)
    return r
  }
  const {ref}=order

  await checkOld(plan(ref,slot))
  await checkOld({action:'confirm',ref,version:2,key:'confirm'},'CONFLICT')
  await checkOld({action:'verify',ref,version:2,key:'proof',safety:true,site:'DEV',model:'P',reason:'Nachweis'})
  await checkOld({action:'confirm',ref,version:3,key:'confirm'})
})

test('Offene Übergaben warnen vor Sperren, Bestätigung prüft die Uhr erneut',async t=>{
  const {run,setTime,worker}=setup(t)
  const payload=await sample('P',slot)
  const {order:{ref}}=await run({action:'online',payload})
  const block={action:'block',ref:'Pause',key:'pause',type:'handover',from:slot.start,to:slot.party,reason:'DEV'}
  assert.deepEqual((await run(block)).block.conflicts,[ref])
  assert.equal((await run({action:'read',ref})).order.conflict,true)
  for(const action of ['list','calendar']) assert.equal((await run({action,from:slot.pack,to:slot.ready})).orders[0].conflict,true)
  const next={...slot,start:slot.party}
  assert.equal((await run(plan(ref,next))).order.conflict,false)
  setTime(next.start+1)
  await run({action:'confirm',ref,version:2,key:'late'},'CONFLICT')
  assert.equal(worker('test/orders/')[0].disposition.status,'held')
})
