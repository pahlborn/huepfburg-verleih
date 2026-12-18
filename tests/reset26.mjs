import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes,createHmac} from 'node:crypto'
import {writeFileSync,readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {preflight24,upgrade22} from '../dev/innodb/upgrade22.mjs'
import {openPersistent} from '../dev/innodb/persistent.mjs'
import {received} from '../dev/disposition/examples.mjs'
import clock from '../worker/review-clock.js'
import {hash} from '../dev/reset26/graph.mjs'
import {inspect} from '../dev/reset26/database.mjs'
import {run} from '../dev/reset26/run.mjs'

const database='hb_dev18',slug='mini-zirkus',calendar='test@example.invalid'
const ref=()=> 'TEST-'+randomUUID().toUpperCase()
const id=r=>'ab'+r.slice(5).replaceAll('-','').toLowerCase()
const ddl=readFileSync(new URL('../deploy/netcup/schema.sql',import.meta.url),'utf8')
const date=i=>'2027-06-'+(10+i)
const put=(c,k,v)=>c.execute('INSERT INTO booking_objects VALUES (?,?,?)',
  [k,typeof v==='string'?v:JSON.stringify(v),randomUUID()])
const get=async(c,k)=>(await c.execute('SELECT body FROM booking_objects WHERE object_key=?',[k]))[0][0]?.body.toString()
const freeze={environment:'TEST',jobs:0,test:true,live:false,metadataComplete:true,calendarRole:'writer',paymentMode:'test',
  writersPaused:true,jobsPaused:true,callbacks:0,remindersReconciled:true,replayBlocked:true,pendingDeliveries:0,inFlight:0}

async function setup(t,schema='bucket') {
  const local=await startLocal(),c=await connection(local.socket)
  const dir=mkdtempSync(join(tmpdir(),'reset26-'))
  t.after(async()=>{c.destroy();await local.close();rmSync(dir,{recursive:true,force:true})})
  const [[{server}]]=await c.query('SELECT @@hostname AS server')
  const pins={environment:'TEST',installation:'synthetic',revision:'26',socket:local.socket,server,
    database,schema,calendar,creator:'app@example.invalid',rental:'other@example.invalid'}
  const observed={...pins,...freeze}
  const scope={refs:[],conflicts:{},expected:[0,1,2,3,4].map(i=>({slug,date:date(i),available:i<2}))}
  const events=[],gone=[],calls=[]
  const options={database,at:received,stock:[]}
  await c.query(ddl)
  const terms='synthetic terms'
  await put(c,'terms/'+hash(terms),terms)
  await put(c,'test/payment-queue',[])
  await put(c,'submission-lock/'+slug,{})
  const holds=[],orders=[]
  for(let i=0;i<4;i++) {
    const reference=ref(),owner=hash('owner'+i)
    const s={slug,date:date(i%2),endDate:date(i%2),fulfilment:'pickup',extras:[]}
    const o={reference,test:true,holdVersion:2,s,v:{surface:'rasen',timeSlot:'vormittag',lastName:'PRIVATE'},
      termsHash:hash(terms),digest:hash('digest'+i),status:['gebucht','reserviert','aufgehoben','ausstehend'][i]}
    if(i<2) {
      holds.push({reference,date:s.date,endDate:s.endDate})
      events.push({calendar,origin:'application',visibility:'private',transparency:'opaque',creator:{email:pins.creator},status:'confirmed',etag:'etag-'+i,
        id:id(reference),extendedProperties:{private:{reservation:reference}},start:{date:s.date},end:{date:date(i+1)},
        summary:'[MINI] '+(i?'RESERVIERT':'GEBUCHT')+' · PRIVATE'})
      if(schema==='warehouse') {
        const snapshot=clock.createClock(o,{preparationHours:2,handoverHour:10},received)
        clock.tickClock(snapshot,received)
        o.review={phase:i?'pending':'booked',clock:snapshot}
      }
    }
    if(i<3) {
      await put(c,'google-events/'+reference,id(reference))
      await put(c,'smtp/'+reference+'-eingang',JSON.stringify('zum Versand angenommen'))
    } else scope.conflicts[reference]={status:409,code:'availability',owner,digest:o.digest,direct:false}
    if(i===2) gone.push(id(reference))
    if(i%2===0) {
      const payment='tr_TestPayment'+i
      o.paymentMethod='direct'
      o.paymentDone=true
      o.payment={id:payment,status:i?'expired':'paid'}
      await put(c,'test/attempt/'+reference,JSON.stringify(owner))
      await put(c,'test/checkout/'+owner,{id:payment})
      await put(c,'test/mollie/'+payment,JSON.stringify(owner))
      await put(c,'test/reconcile/'+payment,{})
    }
    await put(c,'test/orders/'+owner,o)
    await put(c,'submission-lock/test/orders/'+owner,{})
    await put(c,'test/routes/'+owner,{kind:'order'})
    orders.push(o)
    scope.refs.push(reference)
  }
  await put(c,'test/holds/'+slug,{version:2,entries:holds})
  for(const [i,summary] of ['[MINI] GESPERRT','Hüpfburg-Winterferien','[ALLE] GESPERRT'].entries())
    events.push({calendar,id:'manual'+i,origin:i?'manual':'foreign',creator:{email:'other@example.invalid'},summary,status:'confirmed',
      start:{date:date(2+i)},end:{date:date(3+i)}})
  if(schema==='warehouse') {
    Object.assign(options,{conflicts:scope.conflicts})
    for(const [articleId,part] of [['M','m1'],['fan','fan-2'],['bag','bag-M']]) {
      const add=(kind,x)=>options.stock.push({kind,articleId,date:'2027-01-01',id:'s'+options.stock.length,...x})
      add('article',{fields:{number:articleId,name:articleId,mode:'single',unit:'Stück',kind:'DEV',inspection:{months:12}}})
      add('in',{part,qty:1,reason:'DEV',inventory:'INV-'+part})
      add('inspect',{part,result:'pass'})
    }
    const report=await preflight24(c,options)
    assert.deepEqual(report.issues,[])
    await upgrade22(c,{...options,planHash:report.planHash})
    const service=await openPersistent({connect:()=>connection(local.socket),now:()=>received})
    try {
      const desk=service.desk({actor:'test',rights:['read','plan']})
      const block=await desk.run({action:'block',key:'manual-key',ref:'manual',type:'full',reason:'DEV',
        from:Date.parse(date(4)),to:Date.parse(date(4))+3600000})
      assert.equal(block.ok,true)
    } finally {await service.close()}
  }
  const foreign=events.find(e=>e.origin==='foreign')
  scope.foreign={[foreign.id]:{digest:hash(foreign),receipt:hash('external record')}}
  const port={
    async snapshot(requested) {
      assert.equal(requested,calendar)
      return structuredClone({complete:true,calendar,events,gone,cancellations:gone.map(id=>({calendar,id,http:200,status:'cancelled'}))})
    },
    async remove(requested,key,headers) {
      assert.equal(requested,calendar)
      const index=events.findIndex(e=>e.id===key)
      assert.ok(index>=0)
      assert.deepEqual(headers,{ifMatch:events[index].etag,sendUpdates:'none'})
      calls.push(key)
      events.splice(index,1)
      gone.push(key)
    }
  }
  const p={pins,key:randomBytes(32),scope,calendar:port,path:join(dir,'journal.db'),
    connect:()=>connection(local.socket),control:async()=>observed,
    async availability(db) {
      const localClaims=JSON.parse(await get(db,'test/holds/'+slug)).entries
      return [0,1,2,3,4].map(i=>({slug,date:date(i),available:!events.some(e=>e.start.date<=date(i)&&
        e.end.date>date(i))&&!localClaims.some(e=>e.date<=date(i)&&e.endDate>=date(i))}))
    }}
  const backup=await inspect(c,schema)
  const source=structuredClone({events,gone})
  const proof={restored:true,calendarTested:true,run:'DEV',database:hash(backup),
    calendar:hash({events:[...events].sort((a,b)=>a.id<b.id?-1:1),gone:[...gone].sort()}),
    identity:createHmac('sha256',p.key).update(JSON.stringify([pins,scope])).digest('hex')}
  p.recovery=async()=>proof
  return {c,p,observed,events,gone,calls,orders,backup,proof,source}
}

for(const schema of ['bucket','warehouse']) test('026 · '+schema+' · preview, atomic closure, protected rows and repeat',async t=>{
  const {p,c,backup,calls,events,source}=await setup(t,schema)
  const plan=await run(p)
  assert.equal(plan.selected,4)
  assert.equal(plan.releases,2)
  assert.equal(plan.calendar,2)
  assert.ok(!JSON.stringify(plan).includes('PRIVATE')&&!JSON.stringify(plan).includes('TEST-'))
  assert.deepEqual(await run(p),plan)
  assert.ok(!existsSync(p.path))
  assert.deepEqual(await inspect(c,schema),backup)
  const result=await run(p,'execute',plan.fingerprint)
  assert.equal(result.status,'checked')
  assert.equal(result.remaining,0)
  assert.deepEqual(await run(p,'check',plan.fingerprint),result)
  assert.deepEqual(await run(p,'execute',plan.fingerprint),result)
  assert.equal(new Set(calls).size,2)
  assert.equal(calls.length,2)
  assert.deepEqual(events,source.events.slice(2))
  const after=await inspect(c,schema)
  assert.equal(after.booking_objects.length,4)
  assert.deepEqual(JSON.parse(await get(c,'test/holds/'+slug)),{version:2,entries:[]})
  for(const row of after.booking_objects) if(!row.object_key.startsWith('test/holds/'))
    assert.deepEqual(row,backup.booking_objects.find(b=>b.object_key===row.object_key))
  if(schema==='warehouse') {
    for(const name of ['events','batch_members','hb_gate','dis_blocks']) assert.deepEqual(after[name],backup[name])
    assert.equal(after.dis_orders.length+after.business.length+after.local_calendar.length,0)
    assert.equal(after.dis_log.length,1)
    assert.equal(after.dis_keys.length,1)
  }
})

test('026 · wrong target, open jobs, invalid proof, changed source, unknown schema',async t=>{
  const {p,observed,c,calls,proof}=await setup(t)
  const {fingerprint}=await run(p)
  for(const [key,value] of Object.entries({test:false,live:true,metadataComplete:false,calendar:'foreign',
    calendarRole:'reader',paymentMode:'live',writersPaused:false,jobsPaused:false,jobs:1,inFlight:1,callbacks:1,
    pendingDeliveries:1,remindersReconciled:false,replayBlocked:false})) {
    const old=observed[key]
    observed[key]=value
    await assert.rejects(run(p,'execute',fingerprint),/ATTESTATION|PAUSE/)
    observed[key]=old
  }
  await assert.rejects(run({...p,pins:{...p.pins,environment:'PROD'}}),/TARGET/)
  await assert.rejects(run({...p,pins:{...p.pins,rental:calendar}}),/TARGET/)
  await assert.rejects(run({...p,pins:{...p.pins,calendar:''}}),/TARGET/)
  await assert.rejects(run(p,'execute','not-approved'),/STALE_PLAN/)
  proof.restored=false
  await assert.rejects(run(p,'execute',fingerprint),/RECOVERY/)
  proof.restored=true
  await c.query("UPDATE booking_objects SET etag=UUID() WHERE object_key='test/payment-queue'")
  await assert.rejects(run(p,'execute',fingerprint),/STALE_PLAN/)
  await c.query('CREATE TABLE other(id INT PRIMARY KEY) ENGINE=InnoDB')
  await assert.rejects(run(p),/TABLES/)
  assert.equal(calls.length,0)
  assert.ok(!existsSync(p.path))
})

test('026 · foreign ownership, event orphan, duplicate, wrong calendar, private reference or range',async t=>{
  const {p,events,source,calls}=await setup(t)
  for(const change of [{origin:'manual'},{creator:{email:'other'}},{etag:''},{calendar:'wrong'},
    {extendedProperties:{}},{extendedProperties:{private:{reservation:ref()}}},{summary:'[PARTY] GEBUCHT · PRIVATE'},
    {end:{date:date(4)}},{status:'cancelled'},{transparency:'transparent'},{id:'restoredWithoutProof'},
    {attendees:[{}]}]) {
    events[0]={...source.events[0],...change}
    await assert.rejects(run(p))
  }
  events[0]=source.events[0]
  events.push({...events[0],id:'duplicate'})
  await assert.rejects(run(p))
  events.pop()
  events.shift()
  await assert.rejects(run(p),/MISSING_EVENT/)
  assert.equal(calls.length,0)
})

test('026 · orphaned links, mixed objects, bad leases, pending payment and mail',async t=>{
  const {p,c,orders,calls,backup}=await setup(t)
  const r=orders[0].reference
  for(const [k,value] of [
    ['test/payment-queue',['tr_TestPayment0']],['test/reconcile/tr_TestPayment0',{until:1}],
    ['test/mollie/tr_TestPayment0',hash('owner1')],['test/checkout/'+hash('owner0'),{id:'tr_TestPayment2'}],
    ['test/attempt/'+r,hash('owner2')],['smtp/'+r+'-eingang','Versand ausstehend'],
    ['submission-lock/mini-zirkus',{until:9999999999999}],
    ['test/orders/'+hash('owner0'),{...orders[0],test:false}],
    ['test/orders/'+hash('owner0'),{...orders[0],paymentDone:false}],
    ['test/orders/'+hash('owner0'),{...orders[0],paymentIssue:'unknown'}],
    ['test/orders/'+hash('owner0'),{...orders[0],review:{phase:'pending',outbox:[{}]}}],
    ['test/orders/'+hash('owner0'),{...orders[0],nested:{ref:orders[1].reference}}],
    ['test/holds/'+slug,{version:2,entries:[]}],['test/holds/'+slug,{version:1,entries:[]}],
    ['test/holds/'+slug,{version:2,entries:[...JSON.parse(await get(c,'test/holds/'+slug)).entries,
      {reference:ref(),date:date(8),endDate:date(8)}]}],
    ['terms/'+hash('synthetic terms'),'different']
  ]) {
    const update=body=>c.execute('UPDATE booking_objects SET body=? WHERE object_key=?',[body,k])
    const old=await get(c,k)
    await update(JSON.stringify(value))
    await assert.rejects(run(p))
    await update(old)
  }
  for(const k of ['live/orders/'+hash('prod'),'test/mystery','test/reconcile/tr_orphan','test/routes/'+hash('lost'),
    'test/inquiries/'+hash('pending'),'submission-lock/other','test/checkout/'+hash('lost'),'google-events/'+ref()]) {
    await put(c,k,{})
    await assert.rejects(run(p))
    await c.execute('DELETE FROM booking_objects WHERE object_key=?',[k])
  }
  assert.deepEqual(await inspect(c,'bucket'),backup)
  assert.equal(calls.length,0)
})

test('026 · warehouse JSON, journal, replay, projection, receipts and cross-links',async t=>{
  const {p,c,backup,calls,orders}=await setup(t,'warehouse')
  for(const [table,column,field,change] of [
    ['events','seq','body',e=>({...e,reference:orders[0].reference})],
    ['events','seq','body',e=>({...e,kind:'hireUse'})],
    ['events','seq','body',e=>({...e,kind:'unknown'})],
    ['business','ref','body',e=>({...e,items:[]})],
    ['local_calendar','ref','body',e=>({...e,ref:ref()})],
    ['dis_orders','ref','body',e=>({...e,lines:[]})],
    ['dis_orders','ref','body',e=>({...e,nested:{orderRef:ref()}})],
    ['dis_keys','id','response',e=>({...e,ref:ref()})],
    ['dis_log','seq','after',e=>({...e,ref:ref()})],
    ['dis_blocks','ref','body',e=>({...e,reason:orders[1].reference})]
  ]) {
    const row=backup[table][0]
    const update=v=>c.execute('UPDATE '+table+' SET `'+field+'`=? WHERE '+column+'=?',[v,row[column]])
    await update(JSON.stringify(change(JSON.parse(row[field]))))
    await assert.rejects(run(p))
    await update(row[field])
  }
  for(const table of ['local_mail','local_reminders','web_receipts']) {
    await c.execute('INSERT INTO '+table+' VALUES(?,?,?)',['lost','id','{}'])
    await assert.rejects(run(p))
    await c.query('DELETE FROM '+table+" WHERE "+(table==='web_receipts'?'id':'ref')+"='lost'")
  }
  await c.query('UPDATE batch_members SET size=99 WHERE position=0')
  await assert.rejects(run(p),/BATCH/)
  assert.equal(calls.length,0)
})

test('026 · selective scope retains the second reservation, shared terms and blocked days',async t=>{
  const {p,c,proof,events,calls,orders}=await setup(t)
  p.scope.refs=[orders[0].reference]
  p.scope.expected[1].available=false
  proof.identity=createHmac('sha256',p.key).update(JSON.stringify([p.pins,p.scope])).digest('hex')
  const {fingerprint}=await run(p)
  const r=await run(p,'execute',fingerprint)
  assert.equal(r.remaining,3)
  assert.equal(r.releases,1)
  assert.equal(events.length,4)
  assert.deepEqual(calls,[id(orders[0].reference)])
  assert.equal(JSON.parse(await get(c,'test/holds/'+slug)).entries[0].reference,orders[1].reference)
  assert.equal(await get(c,'terms/'+hash('synthetic terms')),'synthetic terms')
})

for(const point of ['before-event','lost-response','before-commit','after-commit','availability']) {
  test('026 · reconcile '+point+' without a second release',async t=>{
    const {p,c,backup,calls}=await setup(t)
    const {fingerprint}=await run(p)
    let cut=true
    const remove=p.calendar.remove,connect=p.connect,read=p.availability
    p.calendar.remove=async(...args)=>{
      if(cut&&point==='before-event') throw Error('cut')
      await remove(...args)
      if(cut&&point==='lost-response') throw Error('cut')
    }
    p.connect=async()=>{
      const db=await connect(),commit=db.commit.bind(db)
      db.commit=async()=>{
        if(cut&&point==='before-commit') throw Error('cut')
        await commit()
        if(cut&&point==='after-commit') throw Error('cut')
      }
      return db
    }
    p.availability=db=>cut&&point==='availability'?[]:read(db)
    await assert.rejects(run(p,'execute',fingerprint),/cut|AVAILABILITY/)
    if(!['after-commit','availability'].includes(point)) assert.deepEqual(await inspect(c,'bucket'),backup)
    else assert.equal((await inspect(c,'bucket')).booking_objects.length,4)
    cut=false
    const result=await run({...p},'resume',fingerprint)
    assert.equal(result.status,'checked')
    assert.equal(calls.length,2)
    assert.equal(new Set(calls).size,2)
    assert.deepEqual(await run(p,'check',fingerprint),result)
  })
}

test('026 · missing event without tombstone never authorizes DB cleanup',async t=>{
  const {p,c,backup,events,calls}=await setup(t)
  const {fingerprint}=await run(p)
  p.calendar.remove=async()=>events.shift()
  await assert.rejects(run(p,'execute',fingerprint),/UNCONFIRMED/)
  await assert.rejects(run(p,'resume',fingerprint),/UNCONFIRMED/)
  assert.deepEqual(await inspect(c,'bucket'),backup)
  assert.equal(calls.length,0)
})

test('026 · concurrent command excluded and concurrent writer waits for the transaction',async t=>{
  const {p,c,calls}=await setup(t)
  const {fingerprint}=await run(p)
  const remove=p.calendar.remove
  let checked=false
  p.calendar.remove=async(...args)=>{
    if(!checked) {
      await assert.rejects(run(p,'execute',fingerprint),/BUSY/)
      await c.query('SET SESSION innodb_lock_wait_timeout=1')
      await assert.rejects(c.query("UPDATE booking_objects SET etag=UUID() WHERE object_key='test/payment-queue'"),
        e=>e.errno===1205)
      checked=true
    }
    await remove(...args)
  }
  await run(p,'execute',fingerprint)
  assert.ok(checked)
  assert.equal(calls.length,2)
})

test('026 · verified restore to another disposable DB with changed external IDs',async t=>{
  const {p,backup,events,gone,calls,orders,proof}=await setup(t)
  const other=await startLocal(),db=await connection(other.socket)
  t.after(async()=>{db.destroy();await other.close()})
  await db.query(ddl)
  for(const {object_key,body,etag} of backup.booking_objects)
    await db.execute('INSERT INTO booking_objects VALUES(?,?,?)',[object_key,body,etag])
  assert.deepEqual(await inspect(db,'bucket'),backup)
  const old=events[0].id,current='restored01'
  events[0].id=current
  events.push({id:old,calendar,origin:'manual',summary:'[ALLE] GESPERRT',start:{date:date(0)},end:{date:date(1)}})
  p.scope.expected[0].available=false
  p.connect=()=>connection(other.socket)
  p.pins.socket=other.socket
  await assert.rejects(run(p),/RESTORE_ID|UNOWNED_EVENT/)
  p.scope.restored={[orders[0].reference]:{old,current,verified:true}}
  await assert.rejects(run(p),/EVENT_MISMATCH|UNOWNED_EVENT/)
  await db.execute('UPDATE booking_objects SET body=?,etag=? WHERE object_key=?',[current,randomUUID(),'google-events/'+orders[0].reference])
  proof.database=hash(await inspect(db,'bucket'))
  proof.identity=createHmac('sha256',p.key).update(JSON.stringify([p.pins,p.scope])).digest('hex')
  proof.calendar=hash({events:[...events].sort((a,b)=>a.id<b.id?-1:1),gone:[...gone].sort()})
  const plan=await run(p)
  await run(p,'execute',plan.fingerprint)
  assert.deepEqual(calls,[current,id(orders[1].reference)])
  assert.ok(events.some(e=>e.id===old&&e.origin==='manual'))
})

test('026 · second event fails before effect, journal survives process exit and blocks tampering',async t=>{
  const {p,observed,c,backup,source,proof}=await setup(t)
  const {spawnSync}=await import('node:child_process')
  const {fileURLToPath}=await import('node:url')
  const path=p.path+'.mjs',file=p.path+'.json'
  const config={pins:p.pins,scope:p.scope,path:p.path,observed,proof,file,secret:p.key.toString('hex')}
  writeFileSync(file,JSON.stringify({...source,removed:[]}),{mode:0o600})
  writeFileSync(path,`
    import {connection} from '${new URL('../dev/innodb/local.mjs',import.meta.url)}'
    import {readFileSync,writeFileSync} from 'node:fs'
    const {pins,scope,path,observed,proof,file,secret}=${JSON.stringify(config)}
    const current=()=>JSON.parse(readFileSync(file,'utf8'))
    export default {pins,scope,path,key:Buffer.from(secret,'hex'),control:async()=>observed,
      connect:()=>connection(pins.socket),recovery:async()=>proof,
      calendar:{
        snapshot:async calendar=>({...current(),complete:true,calendar,
          cancellations:current().gone.map(id=>({calendar,id,http:200,status:'cancelled'}))}),
        async remove(calendar,id,options) {
          const s=current()
          if(s.removed.length===1&&process.argv[2]==='execute') process.exit(77)
          const event=s.events.find(e=>e.id===id)
          if(!event||event.etag!==options.ifMatch||calendar!==pins.calendar) throw Error()
          s.events=s.events.filter(e=>e.id!==id)
          s.removed.push(id)
          s.gone.push(id)
          writeFileSync(file,JSON.stringify(s))
        }
      },
      availability:async db=>{
        const [[row]]=await db.query("SELECT body FROM booking_objects WHERE object_key='test/holds/mini-zirkus'")
        const holds=JSON.parse(row.body).entries
        return scope.expected.map(({slug,date})=>({slug,date,available:!holds.some(x=>x.date===date)&&
          !current().events.some(e=>e.start.date<=date&&e.end.date>date)}))
      }}
  `,{mode:0o600})
  const cli=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../dev/reset26/run.mjs',import.meta.url)),...args],
    {encoding:'utf8',env:{...process.env,HB_RESET_PROFILE:path}})
  const preview=cli()
  assert.equal(preview.status,0,preview.stderr)
  const {fingerprint}=JSON.parse(preview.stdout)
  assert.ok(!preview.stdout.includes('PRIVATE')&&!preview.stdout.includes(config.secret))
  assert.equal(cli('execute',fingerprint).status,77)
  assert.deepEqual(await inspect(c,'bucket'),backup)
  assert.equal(JSON.parse(readFileSync(file)).removed.length,1)
  const done=cli('resume',fingerprint)
  assert.equal(done.status,0,done.stderr)
  assert.equal(JSON.parse(done.stdout).status,'checked')
  assert.equal(cli('check',fingerprint).status,0)
  assert.equal(JSON.parse(readFileSync(file)).removed.length,2)
  const bytes=readFileSync(p.path)
  assert.ok(!bytes.includes('PRIVATE')&&!bytes.includes('TEST-'))
  writeFileSync(p.path,Buffer.from('bad journal'))
  assert.equal(cli('resume',fingerprint).status,1)
  assert.equal(JSON.parse(readFileSync(file)).removed.length,2)
})

test('026 · warehouse retains manual closure and unselected bindings in runtime availability',async t=>{
  const {p,c,proof,orders,backup}=await setup(t,'warehouse')
  p.scope.refs=[orders[0].reference]
  p.scope.expected[1].available=false
  proof.identity=createHmac('sha256',p.key).update(JSON.stringify([p.pins,p.scope])).digest('hex')
  const r=orders[0].reference
  await c.execute('INSERT INTO web_receipts VALUES (?,?,?)',['owner0',hash('receipt'),JSON.stringify({reference:r,test:true})])
  await c.execute('INSERT INTO local_mail VALUES (?,?,?)',[r,'1',JSON.stringify({ref:r,action:'reserve'})])
  proof.database=hash(await inspect(c,'warehouse'))
  const plan=await run(p)
  assert.equal((await run(p,'execute',plan.fingerprint)).releases,1)
  const after=await inspect(c,'warehouse')
  assert.deepEqual(after.web_receipts,[])
  assert.deepEqual(after.local_mail,[])
  assert.deepEqual(after.dis_orders,backup.dis_orders.filter(x=>x.ref!==r))
  const service=await openPersistent({connect:p.connect,now:()=>received})
  try {
    const desk=service.desk({actor:'test',rights:['read']})
    const result=await desk.run({action:'availability',slug})
    assert.deepEqual(result.days,[date(1),date(4)])
  } finally {await service.close()}
})

test('026 · mixed checkout and conflict history, incomplete calendar evidence remains blocked',async t=>{
  const {p,events,gone,c,proof,orders,calls}=await setup(t)
  const base=await get(c,'test/holds/'+slug)
  const holds=JSON.parse(base)
  for(const i of [5,6,7]) {
    const reference=ref(),owner=hash('sample'+i)
    const o={...orders[i===7?3:0],reference,digest:hash('version'+i),paymentMethod:'direct'}
    if(i===7) p.scope.conflicts[reference]={owner,status:409,digest:o.digest,code:'availability',direct:true}
    else {
      o.s={...o.s,date:date(i),endDate:date(i)}
      const payment='tr_Another'+i
      o.payment={id:payment,status:'paid'}
      for(const [k,v] of [['test/attempt/'+reference,JSON.stringify(owner)],['test/checkout/'+owner,{id:payment}],
        ['test/mollie/'+payment,JSON.stringify(owner)],['test/reconcile/'+payment,{}],
        ['google-events/'+reference,id(reference)],['smtp/'+reference+'-bezahlt-kunde',JSON.stringify('zum Versand angenommen')],
        ['smtp/'+reference+'-bezahlt-vermieter',JSON.stringify('zum Versand angenommen')]]) await put(c,k,v)
      holds.entries.push({reference,date:date(i),endDate:date(i)})
      events.push({...events[0],id:id(reference),extendedProperties:{private:{reservation:reference}},
        start:{date:date(i)},end:{date:date(i+1)}})
      p.scope.expected.push({slug,date:date(i),available:true})
    }
    await put(c,'test/orders/'+owner,o)
    await put(c,'submission-lock/test/orders/'+owner,{})
    await put(c,'test/routes/'+owner,{kind:'order'})
    p.scope.refs.push(reference)
  }
  await c.execute('UPDATE booking_objects SET body=? WHERE object_key=?',[JSON.stringify(holds),'test/holds/'+slug])
  const prior=await inspect(c,'bucket')
  const history=gone.pop()
  const privateData=events[0].extendedProperties
  delete events[0].extendedProperties
  await assert.rejects(run(p),/UNOWNED_EVENT/)
  events[0].extendedProperties=privateData
  await assert.rejects(run(p),/DELETION_PROOF/)
  assert.deepEqual(await inspect(c,'bucket'),prior)
  assert.deepEqual(calls,[])
  gone.push(history)
  proof.identity=createHmac('sha256',p.key).update(JSON.stringify([p.pins,p.scope])).digest('hex')
  proof.database=hash(prior)
  proof.calendar=hash({events:[...events].sort((a,b)=>a.id<b.id?-1:1),gone:[...gone].sort()})
  const plan=await run(p)
  assert.equal(plan.selected,7)
  assert.equal(plan.releases,4)
  assert.equal(plan.calendar,4)
  p.availability=async db=>{
    const current=JSON.parse(await get(db,'test/holds/'+slug))
    return p.scope.expected.map(({slug,date})=>({slug,date,available:!current.entries.some(e=>e.date===date)&&
      !events.some(e=>e.start.date<=date&&e.end.date>date)}))
  }
  assert.equal((await run(p,'execute',plan.fingerprint)).remaining,0)
  assert.equal(new Set(calls).size,4)
  assert.ok(!calls.includes(history))
})

test('026 · reject foreign keys and partial layouts without changing foreign key checks',async t=>{
  const {p,c,calls}=await setup(t,'warehouse')
  await c.query('ALTER TABLE dis_orders ADD CONSTRAINT existing_link FOREIGN KEY (ref) REFERENCES business(ref) ON DELETE CASCADE')
  await assert.rejects(run(p),/CONSTRAINTS/)
  assert.equal((await c.query('SELECT @@foreign_key_checks AS enabled'))[0][0].enabled,1)
  await c.query('RENAME TABLE dis_keys TO unknown_keys')
  await assert.rejects(run(p),/TABLES/)
  assert.equal(calls.length,0)
})

test('026 · stale scope, drifted calendar, missing proof and pause lost between effects',async t=>{
  const {p,c,events,observed,calls,backup}=await setup(t)
  const {fingerprint}=await run(p)
  p.scope.refs.reverse()
  await assert.rejects(run(p,'execute',fingerprint),/STALE_PLAN/)
  p.scope.refs.reverse()
  const tag=events[0].etag
  events[0].etag='changed'
  await assert.rejects(run(p,'execute',fingerprint),/STALE_PLAN/)
  events[0].etag=tag
  assert.deepEqual(calls,[])
  const remove=p.calendar.remove
  p.calendar.remove=async(...args)=>{
    await remove(...args)
    observed.jobs=1
  }
  await assert.rejects(run(p,'execute',fingerprint),/PAUSE/)
  assert.equal(calls.length,1)
  assert.deepEqual(await inspect(c,'bucket'),backup)
  await assert.rejects(run(p,'resume',fingerprint),/PAUSE/)
  observed.jobs=0
  p.calendar.remove=remove
  assert.equal((await run(p,'resume',fingerprint)).status,'checked')
  assert.equal(new Set(calls).size,2)
})

for(const schema of ['bucket','warehouse']) test('I04-R1 · '+schema+' · ownership, required keys and history',async t=>{
  const {p,c,backup,calls,events,orders,proof,gone}=await setup(t,schema)
  const {fingerprint}=await run(p)
  const blocked=async code=>{
    const before=await inspect(c,schema)
    const snapshot=structuredClone(events)
    for(const mode of ['preview','execute']) await assert.rejects(run(p,mode,fingerprint),{resetCode:code})
    assert.deepEqual(await inspect(c,schema),before)
    assert.deepEqual(events,snapshot)
    assert.deepEqual(calls,[])
    assert.ok(!existsSync(p.path))
  }
  const drop=k=>c.execute('DELETE FROM booking_objects WHERE object_key=?',[k])
  const replace=(k,v)=>c.execute('UPDATE booking_objects SET body=? WHERE object_key=?',[JSON.stringify(v),k])
  const row=k=>backup.booking_objects.find(x=>x.object_key===k)
  const restore=async k=>{
    const {body,etag}=row(k)
    await drop(k)
    await c.execute('INSERT INTO booking_objects VALUES (?,?,?)',[k,body,etag])
  }
  for(const [prefix,missing,invalid,field] of [
    ['submission-lock/test/orders/','LEASE_REQUIRED','LEASE','lock'],
    ['test/routes/','ROUTE_REQUIRED','ROUTE','route']
  ]) {
    for(const [i,o] of orders.entries()) await t.test(missing+' '+o.status,async()=>{
      const k=prefix+hash('owner'+i)
      await drop(k) // collapse onto another existing owner's primary key
      await blocked(missing)
      await restore(k)
    })
    await t.test(invalid+' · reverse and swapped claims',async()=>{
      const key=prefix+hash('owner0')
      await replace(key,{kind:'order',owner:hash('owner1')})
      await blocked(invalid)
      await restore(key)
      for(const i of [0,1]) await replace('test/orders/'+hash('owner'+i),{...orders[i],[field]:hash('owner'+(1-i))})
      await blocked('BINDING')
      for(const i of [0,1]) await restore('test/orders/'+hash('owner'+i))
      const orphan=prefix+hash('orphan')
      await put(c,orphan,field==='lock'?{}:{kind:'order'})
      await blocked('ORPHAN')
      await drop(orphan)
    })
  }
  await t.test('H · positive cancellation for the exact resource only',async()=>{
    const marker='google-events/'+orders[2].reference
    await drop(marker)
    await blocked('DELETION_PROOF')
    await restore(marker)
    const read=p.calendar.snapshot
    for(const patch of [null,{http:410,status:'gone'},{http:404},{http:410},{status:'gone'},
      {calendar:'other'},{id:'other'},{status:'local'},{http:200,status:'cancelled',fallback:true}]) {
      p.calendar.snapshot=async cal=>{
        const s=await read(cal)
        if(patch) Object.assign(s.cancellations[0],patch)
        else delete s.cancellations
        return s
      }
      await blocked('DELETION_PROOF')
    }
    p.calendar.snapshot=read
  })
  const foreign=events.find(e=>e.origin==='foreign')
  const original=JSON.parse(readFileSync(new URL('./reset82/vectors.json',import.meta.url))).seed.protected.foreign
  Object.assign(foreign,{id:original.id,extendedProperties:original.extendedProperties})
  const attest=()=>{p.scope.foreign={[foreign.id]:{digest:hash(foreign),receipt:hash('separate record')}}}
  await t.test('B01 · original without evidence and contradictory evidence',async()=>{
    delete p.scope.foreign
    await blocked('FOREIGN_PROOF')
    for(const value of [orders[0].reference,orders[1].reference.toLowerCase(),gone[0],hash('owner2')]) {
      foreign.extendedProperties.private.reservation=value
      attest()
      await blocked('FOREIGN_PROOF')
    }
    foreign.extendedProperties.private.reservation='not-owned'
    foreign.id=gone[0]
    attest()
    await blocked('CALENDAR')
    foreign.id=original.id
    attest()
  })
  const owner=hash('owner2'),ref=orders[2].reference,key='test/orders/'+owner
  const route='test/routes/'+owner,lease='submission-lock/test/orders/'+owner
  const source='afd82b3e7cd676a40d8823a0c8284eee547651e3'
  await t.test('K02 · row-specific evidence, no route, lease mandatory',async()=>{
    const evidence={source,owner,order:hash(row(key)),receipt:hash('source record')}
    p.scope.history={[ref]:evidence}
    await blocked('ROUTE_REQUIRED')
    await drop(route)
    for(const patch of [{owner:hash('owner0')},{order:hash('other')},{receipt:null},{source:'unknown'}]) {
      p.scope.history[ref]={...evidence,...patch}
      await blocked('SOURCE')
    }
    p.scope.history[ref]=evidence
    await drop(lease)
    await blocked('LEASE_REQUIRED')
    await restore(lease)
    assert.equal((await run(p)).status,'preview')
  })
  await t.test('pre-V2 · slug lease, source and payment record required',async()=>{
    const legacy={...orders[2]}
    delete legacy.holdVersion
    await replace(key,legacy)
    await drop(lease)
    const attempt='test/attempt/'+ref
    await drop(attempt)
    const k02=p.scope.history[ref]
    delete p.scope.history
    await blocked('SOURCE')
    p.scope.history={[ref]:{...k02,source:'022f18d1309b5c27e988c5a826084ffdd3e4c4b3',
      order:hash({...row(key),body:JSON.stringify(legacy)})}}
    await blocked('PAYMENT_LINK')
    p.scope.legacyPayments={[ref]:legacy.payment.id}
    await drop('submission-lock/'+slug)
    await blocked('LEGACY_LEASE')
    await restore('submission-lock/'+slug)
    assert.equal((await run(p)).status,'preview')
    delete p.scope.legacyPayments
    p.scope.history[ref]=k02
    for(const k of [key,lease,attempt]) await restore(k)
  })
  const saved=structuredClone(foreign)
  proof.identity=createHmac('sha256',p.key).update(JSON.stringify([p.pins,p.scope])).digest('hex')
  proof.database=hash(await inspect(c,schema))
  proof.calendar=hash({events:[...events].sort((a,b)=>a.id<b.id?-1:1),gone:[...gone].sort()})
  const plan=await run(p)
  const remove=p.calendar.remove
  p.calendar.remove=async(...args)=>{await remove(...args);throw Error('interrupted')}
  await assert.rejects(run(p,'execute',plan.fingerprint),/interrupted/)
  assert.equal(hash(await inspect(c,schema)),proof.database)
  p.calendar.remove=remove
  assert.equal((await run(p,'resume',plan.fingerprint)).status,'checked')
  assert.deepEqual(calls,orders.slice(0,2).map(o=>id(o.reference)))
  assert.deepEqual(events.find(e=>e.id===original.id),saved)
})
