import test from 'node:test'
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as delay} from 'node:timers/promises'

import {openDispatch} from '../dev/disposition/service.mjs'
import {slot,received,seed} from '../dev/disposition/examples.mjs'

import {instant,local} from '../dev/lager/berlin.mjs'

// The two processes open independent SQLite connections before either writes.
// A third connection holds the writer lock until both requests have started.
async function compete(path,commands,now=received) {
  const lock=new DatabaseSync(path)
  const children=commands.map(()=>fork(import.meta.filename,['worker',path,String(now)],{
    timeout:15000,execArgv:[],stdio:['ignore','inherit','inherit','ipc']
  }))
  const exits=children.map(c=>once(c,'exit'))
  const next=async (child,index)=>{
    const [value]=await Promise.race([
      once(child,'message'),
      exits[index].then(([code,signal])=>{throw Error('Unexpected worker exit '+(signal??code))}),
    ])
    return value
  }
  try {
    assert.deepEqual(await Promise.all(children.map(next)),commands.map(()=>'ready'))
    lock.exec('BEGIN IMMEDIATE')
    const starts=children.map(next)
    children.forEach((c,i)=>c.send(commands[i]))
    assert.deepEqual(await Promise.all(starts),commands.map(()=>'writing'))
    const results=Promise.all(children.map(next))
    await delay(50)
    lock.exec('COMMIT')
    const replies=await results
    for (const c of children) c.send('done')
    for (const status of await Promise.all(exits)) assert.deepEqual(status,[0,null])
    for (const {error} of replies) if(error)
      assert.doesNotMatch(error,/SQLITE|database is (?:locked|busy)|transaction|cannot read|undefined/i)
    return replies
  } finally {
    lock.close()
    for(const c of children) if (c.connected) c.kill()
    await Promise.all(exits)
  }
}

const options={now:()=>received}
const reserve={key:'first',ref:'D3',action:'reserve',model:'P',slot}
const list={action:'list'}
const read={action:'read',ref:'D3'}

function fixture(t,mats=4) {
  const dir=mkdtempSync(join(tmpdir(),'race-50-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'journal.db')
  seed(path,{mats})
  function run(cmd,rights,now=received) {
    const service=openDispatch(path,{now:()=>now,rights})
    try {return service.run(cmd)}
    finally {service.close()}
  }
  function sql(work) {
    const db=new DatabaseSync(path)
    try {return work(db)}
    finally {db.close()}
  }
  function counts() {
    return sql(db=>['dis_orders','dis_log','dis_keys'].map(table=>
      db.prepare('select count(*) as n from '+table).get().n))
  }
  assert.deepEqual(run(list),[])
  return {path,run,sql,counts}
}

if(process.argv[2]==='worker') {
  const dropping=process.argv[4]==='drop'
  const service=openDispatch(process.argv[3],dropping?options:{now:()=>Number(process.argv[4])})
  process.once('message',cmd=>{
    process.send('writing')
    let result
    try {result={order:service.run(cmd)}}
    catch(error) {result={error:error.message}}
    // Simulate process loss after commit, before handing anything to the caller.
    if(dropping && result.order) process.exit(73)
    service.close()
    process.once('message',()=>process.disconnect())
    process.send(result)
  })
  process.send('ready')
} else {
  test('A08 · zwei Prozesse, gleiche Burg, unterschiedliche Referenzen',async t=>{
    const f=fixture(t)
    const result=await compete(f.path,[reserve,{...reserve,key:'second',ref:'B'}])
    const accepted=result.filter(x=>x.order)
    assert.equal(accepted.length,1,JSON.stringify(result))
    assert.ok(result.find(x=>x.error))
    assert.deepEqual(f.run(list).map(o=>o.ref),[accepted[0].order.ref])
    assert.deepEqual(f.counts(),[1,1,1])
  })

  test('A08 · parallele Wiederholung und abweichender Inhalt',async t=>{
    const f=fixture(t)
    const result=await compete(f.path,[reserve,reserve])
    assert.deepEqual(result.map(x=>x.order?.ref),['D3','D3'],JSON.stringify(result))
    assert.deepEqual(f.counts(),[1,1,1])
    assert.throws(()=>f.run({...reserve,ref:'B'}))
    assert.throws(()=>f.run({...reserve,model:'C'}))
    assert.throws(()=>f.run({...reserve,key:'replacement',model:'C'}))
    assert.equal(f.run(read).model,'P')
    assert.deepEqual(f.counts(),[1,1,1])
  })

  test('A08 · Prozessverlust nach Commit, Wiederanlauf und Antwortwiederholung',async t=>{
    const f=fixture(t)
    const child=fork(import.meta.filename,['worker',f.path,'drop'],{
      timeout:15000,execArgv:[],stdio:['ignore','inherit','inherit','ipc']
    })
    const exit=once(child,'exit')
    child.once('message',()=>child.send(reserve))
    assert.deepEqual(await exit,[73,null])
    const saved=f.run(read)
    assert.equal(saved.ref,'D3')
    assert.equal(saved.status,'held')
    assert.equal(f.run(reserve).version,saved.version)
    assert.deepEqual(f.counts(),[1,1,1])
    assert.deepEqual(f.run(read),saved)
  })

  test('A08 · SQLite-Abbruch vor Commit verwirft Bindung, Protokoll und Schlüssel',t=>{
    const f=fixture(t)
    f.sql(db=>db.exec(`CREATE TRIGGER stop_write AFTER INSERT ON dis_keys
      BEGIN SELECT RAISE(ABORT,'Testabbruch'); END`))
    assert.throws(()=>f.run(reserve),/Testabbruch/)
    assert.deepEqual(f.counts(),[0,0,0])
    assert.deepEqual(f.run(list),[])
    f.sql(db=>db.exec('DROP TRIGGER stop_write'))
    const saved=f.run(reserve)
    assert.equal(saved.status,'held')
    assert.deepEqual(f.counts(),[1,1,1])
  })

  test('A08 · Leserecht erlaubt weder Schreiben noch Umgehen über Wiederholung',t=>{
    const f=fixture(t)
    assert.throws(()=>f.run(reserve,['read']))
    assert.deepEqual(f.counts(),[0,0,0])
    const saved=f.run(reserve)
    assert.equal(f.run(read,['read']).ref,'D3')
    assert.throws(()=>f.run(read,[]))
    assert.throws(()=>f.run(reserve,['read']))
    assert.throws(()=>f.run({key:'cancel',ref:'D3',action:'cancel',version:saved.version,reason:'Probe'},['read']))
    assert.deepEqual(f.run(read),saved)
    assert.deepEqual(f.counts(),[1,1,1])
  })

  test('A16 · parallele Ergänzungen derselben Version, nur eine Änderung möglich',async t=>{
    const f=fixture(t)
    const {version}=f.run(reserve)
    const result=await compete(f.path,[3,4].map(mats=>({
      key:'edit-'+mats,ref:'D3',action:'edit',mats,reason:'Probe',version
    })))
    assert.equal(result.filter(x=>x.order).length,1,JSON.stringify(result))
    const after=f.run(read)
    assert.equal(after.version,version+1)
    const mats=after.lines.filter(x=>x.id==='mat').reduce((n,x)=>n+x.held,0)
    assert.equal(mats,result[0].order?3:4)
    assert.deepEqual(f.counts(),[1,2,2])
  })

  test('A08 R2 · zwei Burgen, elf Matten, keine ungewollte Teilbindung',async t=>{
    const f=fixture(t,11)
    const at=hour=>instant(local(slot.start).slice(0,10)+'T'+String(hour).padStart(2,'0')+':00')
    const tasks=['P','C'].map((model,index)=>({
      ...reserve,key:'request-'+model,ref:model,model,mats:6,reason:'R2',
      slot:{pack:at(8+index),start:at(9+index),party:at(10+index),end:at(13+2*index),ready:at(14+2*index),delivery:false}
    }))
    const result=await compete(f.path,tasks)
    assert.equal(result.filter(x=>x.order).length,1,JSON.stringify(result))
    const [order]=f.run(list)
    assert.deepEqual(f.counts(),[1,1,1])
    assert.equal(order.lines.filter(x=>x.id==='mat').reduce((n,x)=>n+x.held,0),6)
    const loser=tasks.find(task=>task.ref!==order.ref)
    assert.equal(f.run({...loser,mats:5,key:'partial'}).status,'held')
    assert.deepEqual(f.counts(),[2,2,2])
  })

  test('A16 · abgebrochene Vorschau schützt vorherige Vormerkung',t=>{
    const f=fixture(t)
    const previous=f.run(reserve)
    const cmd={action:'edit',ref:'D3',key:'preview',version:previous.version,mats:4,reason:'Probe'}
    const service=openDispatch(f.path,options)
    try {service.preview(cmd)}
    finally {service.close()}
    assert.deepEqual(f.counts(),[1,1,1])
    assert.deepEqual(f.run(read),previous)
    assert.equal(f.run(cmd).version,previous.version+1)
    assert.deepEqual(f.counts(),[1,2,2])
  })

  test('PK-27 · parallele Ausgabe und Doppelklick bei Rücknahme',async t=>{
    const f=fixture(t,6)
    const {version}=f.run({...reserve,mats:6,reason:'Probe'})
    const booked=f.run({key:'confirm',action:'confirm',ref:'D3',version})
    const issue={action:'issue',ref:'D3',version:booked.version,items:[{part:'mat-1',qty:4}]}
    const attempts=await compete(f.path,['one','two'].map(key=>({...issue,key})),slot.start)
    assert.equal(attempts.filter(x=>x.order).length,1,JSON.stringify(attempts))
    const issued=f.run(read,undefined,slot.start)
    assert.equal(issued.lines.find(x=>x.id==='mat').issued,4)
    const back={action:'return',key:'back',ref:'D3',version:issued.version,items:[{part:'mat-1',qty:3}]}
    const replies=await compete(f.path,[back,back],slot.end)
    assert.ok(replies.every(x=>x.order),JSON.stringify(replies))
    const after=f.run(read,undefined,slot.end)
    const mat=after.lines.find(x=>x.id==='mat')
    assert.deepEqual([mat.held,mat.issued,mat.returned,mat.outside],[6,4,3,1])
    assert.deepEqual(f.counts(),[1,4,4])
  })

  test('A24 · parallele Fälligkeiten und Wiederholung nach Neustart',async t=>{
    const f=fixture(t)
    let held=f.run(reserve)
    for (const n of [1,2]) {
      const now=held.dueAt
      const cmd={action:'tick',ref:'D3',key:'tick-'+n,version:held.version}
      const responses=await compete(f.path,[cmd,cmd],now)
      assert.ok(responses.every(x=>x.order),JSON.stringify(responses))
      const next=f.run(read,undefined,now)
      assert.equal(next.status,'held')
      assert.equal(next.dueAt,now+86400000)
      assert.equal(next.notices.filter(x=>x.kind==='delay').length,n)
      assert.equal(next.notices.filter(x=>x.kind==='trusted').length,n-1)
      assert.deepEqual(f.run(cmd,undefined,now),next)
      assert.deepEqual(f.counts(),[1,n+1,n+1])
      held=next
    }
  })

  test('PK-27 · SQLite-Abbruch der Rückgabe rollt auch die Nutzung zurück',async t=>{
    const f=fixture(t,6)
    const {version}=f.run({...reserve,mats:6,reason:'Probe'})
    const booked=f.run({key:'confirm',action:'confirm',ref:'D3',version})
    const issued=f.run({action:'issue',key:'all',ref:'D3',version:booked.version,all:true},undefined,slot.start)
    const back={action:'return',key:'back',ref:'D3',version:issued.version,all:true}
    const uses=()=>f.sql(db=>db.prepare("SELECT count(*) n FROM events WHERE json_extract(body,'$.kind')='hireUse'").get().n)
    f.sql(db=>db.exec(`CREATE TRIGGER stop_return AFTER INSERT ON dis_keys
      BEGIN SELECT RAISE(ABORT,'Testabbruch'); END`))
    assert.throws(()=>f.run(back,undefined,slot.end),/Testabbruch/)
    assert.equal(uses(),0)
    assert.deepEqual(f.counts(),[1,3,3])
    assert.ok(f.run(read,undefined,slot.end).lines.every(l=>l.returned===0))
    f.sql(db=>db.exec('DROP TRIGGER stop_return'))
    const replies=await compete(f.path,[back,back],slot.end)
    assert.ok(replies.every(x=>x.order),JSON.stringify(replies))
    assert.equal(uses(),1)
    assert.deepEqual(f.counts(),[1,4,4])
  })

  for (const type of ['full','handover']) test('A28 · konkurrierende Zusage und Sperre · '+type,async t=>{
    const f=fixture(t,6)
    const {version}=f.run({...reserve,mats:6,reason:'Probe'})
    const confirm={key:'confirm',action:'confirm',ref:'D3',version}
    const block={key:'block',action:'block',ref:'B',type,from:slot.start,to:slot.start+60000,reason:'Probe'}
    const [decision,restriction]=await compete(f.path,[confirm,block])
    assert.deepEqual(restriction.order?.conflicts,['D3'])
    const current=f.run(read)
    assert.equal(current.conflict,true)
    assert.equal(current.status,decision.order?'booked':'held')
    const n=decision.order?3:2
    assert.deepEqual(f.counts(),[1,n,n])
    assert.throws(()=>f.run({...confirm,key:'again',version:current.version}))
    f.run({action:'unblock',key:'remove',ref:'B',blockKey:'block',reason:'Erledigt'})
    assert.equal(f.run(read).conflict,false)
    if(!decision.order) assert.equal(f.run(confirm).status,'booked')
  })
}
