import {legacyOrder} from './legacy20.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {dirname,join} from 'node:path'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {install,importFixture} from '../dev/innodb/migrate.mjs'
import {openInnoDesk} from '../dev/innodb/desk.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {sample} from '../dev/disposition/online.mjs'

async function setup(t,mats=12) {
  const server=await startLocal(),socket=server.socket
  const path=join(dirname(socket),'source.db')
  t.after(()=>server.close())
  seed(path,{mats})
  const c=await connection(socket)
  t.after(()=>c.destroy())
  await install(c)
  await importFixture(c,path)
  const open=async rights=>{
    const d=await openInnoDesk({socket,now:()=>received,rights})
    t.after(()=>d.close())
    return d
  }
  const desk=await open()
  async function run(cmd,code) {
    const r=await desk.run(cmd)
    assert.equal(r.code,code,cmd.action+' '+(r.message??''))
    assert.equal(r.ok,!code)
    return r.order
  }
  const rows=async table=>(await c.query('SELECT * FROM '+table+' ORDER BY 1'))[0]
  const snapshot=async()=>Promise.all(['business','dis_orders','booking_objects','local_calendar',
    'dis_log','events','web_receipts','local_mail','local_reminders','dis_keys'].map(rows))
  return {open,desk,run,rows,snapshot,socket}
}

test('D01 R02 · identische 14 Antworten aus SQLite und InnoDB',async t=>{
  const {desk}=await setup(t,4)
  const lines=execFileSync(process.execPath,['dev/disposition/examples-r02.mjs'],{encoding:'utf8'}).trim().split('\n')
  assert.equal(lines.length,14)
  for(const line of lines) {
    const {request,response}=JSON.parse(line)
    assert.deepEqual(JSON.parse(JSON.stringify(await desk.run(request))),response)
  }
})

test('Lager · nur die Aktion steuert die Vorschau, Berechtigung vor Speicherung',async t=>{
  const {open,desk,rows}=await setup(t)
  const cmd={action:'write',preview:true,events:[{id:'argus',date:'2027-04-01',kind:'correction',
    articleId:'mat',part:'mat-1',qty:-1,reason:'TEST'}]}
  const reader=await open(['read'])
  const initial=await rows('events')
  await assert.rejects(reader.stock(cmd),{code:'FORBIDDEN'})
  assert.equal((await reader.run({action:'reserve',ref:'x',key:'x',model:'P',slot})).code,'DENIED')
  await desk.stock({...cmd,action:'preview'})
  assert.deepEqual(await rows('events'),initial)
  assert.ok((await desk.stock(cmd)).ok)
  assert.equal((await rows('events')).length,initial.length+1)
  await desk.stock(cmd)
  assert.equal((await rows('events')).length,initial.length+1)
})

test('Sechs S2-Ablehnungen ohne Nebeneffekt, getrennte Prüfung der Eigenabsicherung',async t=>{
  const {run,snapshot,socket}=await setup(t)
  const before=await snapshot(),options={surface:'hartflaeche'}
  for(const model of 'MPC') for(const delivery of [true,false]){
    const payload=await sample(model,{...slot,delivery},['safety-set-2'],options)
    await run({action:'online',payload},'RESELECT')
    assert.deepEqual(await snapshot(),before)
  }
  const file=join(dirname(socket),'converted.db')
  const {ref}=await legacyOrder(file,{action:'online',payload:await sample('P',slot,[],options)},12)
  const fresh=await startLocal()
  t.after(()=>fresh.close())
  const db=await connection(fresh.socket)
  try {await install(db);await importFixture(db,file)} finally {db.destroy()}
  const migrated=await openInnoDesk({socket:fresh.socket,now:()=>received})
  t.after(()=>migrated.close())
  async function checkOld(cmd,code) {
    const r=await migrated.run(cmd)
    assert.equal(r.code,code,r.message)
    assert.equal(r.ok,!code)
    return r.order
  }
  await checkOld({action:'plan',ref,slot,key:'plan',reason:'DEV',version:1})
  await checkOld({action:'confirm',ref,key:'confirm',version:2},'CONFLICT')
  await checkOld({action:'verify',ref,key:'proof',version:2,safety:true,site:'DEV',model:'P',reason:'DEV'})
  assert.equal((await checkOld({action:'confirm',ref,key:'confirm',version:3})).status,'booked')
})

test('Online · gescheiterte Umbuchung bewahrt Ursprung, Storno gibt genau einmal frei',async t=>{
  const {run,rows,snapshot}=await setup(t)
  const payload=await sample('P',slot)
  payload.wish={start:'09:00',party:'10:00',end:'19:00'}
  const cmd={action:'online',payload}
  const {ref,originalClock}=await run(cmd)
  const plan={action:'plan',ref,key:'plan',version:1,slot,reason:'DEV'}
  const held=await snapshot()
  await run({...plan,preview:true})
  assert.deepEqual(await snapshot(),held)
  await run(plan)
  await run({action:'confirm',ref,key:'confirm',version:2})
  const next=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+86400000:v]))
  await run({action:'reserve',model:'P',slot:next,ref:'Tel',key:'Tel'})
  const booked=await snapshot()
  await run({action:'move',ref,key:'move',version:3,slot:next,logisticsChecked:true},'CONFLICT')
  assert.deepEqual(await snapshot(),booked)
  const order=await run(cmd)
  assert.deepEqual(order.originalClock,originalClock)
  assert.equal(order.slot.start,slot.start)
  const cancel={action:'cancel',ref,key:'stop',version:3,reason:'DEV'}
  await run(cancel)
  const after=await snapshot()
  await run(cancel)
  assert.equal((await run(cmd)).status,'cancelled')
  assert.deepEqual(await snapshot(),after)
  const obj=async prefix=>JSON.parse((await rows('booking_objects')).find(r=>String(r.object_key).startsWith(prefix)).body)
  assert.deepEqual((await obj('test/holds/')).entries,[])
  assert.equal((await obj('test/orders/')).status,'aufgehoben')
  assert.equal((await obj('dev/calendar/'+ref)).status,'cancelled')
  assert.notEqual((await run({action:'online',payload:await sample('P',slot)})).ref,ref)
})

test('Kundenkalender · nur aktive Belegungen, Vollsperren und ausgewiesene Wintertage',async t=>{
  const {run,desk}=await setup(t)
  const read=async(slug='partyburg')=>{
    const {ok,days,winter}=await desk.run({action:'availability',slug})
    assert.ok(ok)
    return {days,winter}
  }
  await run({action:'availability',slug:'falsch'},'INVALID')
  const {ref}=await run({action:'online',payload:await sample('P',slot)})
  assert.deepEqual(await read(),{days:['2027-06-10'],winter:[]})
  assert.deepEqual(await read('mini-zirkus'),{days:[],winter:[]})
  await run({action:'cancel',ref,key:'stop',version:1,reason:'DEV'})
  await run({action:'block',ref:'h',key:'h',type:'handover',reason:'DEV',from:slot.start,to:slot.end})
  assert.deepEqual(await read(),{days:[],winter:[]})
  await run({action:'block',ref:'w',key:'w',type:'full',reason:'Hüpfburg-Winterferien',
    from:Date.parse('2027-12-01T00:00+01:00'),to:Date.parse('2027-12-03T00:00+01:00')})
  const days=['2027-12-01','2027-12-02']
  assert.deepEqual(await read(),{days,winter:days})
})
