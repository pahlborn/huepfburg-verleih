// #79 I04. Synthetic DEV only. Run from repository root with HB_MARIADB_BASE
// and HB_DEV_PACKAGE as for tests/reset26.mjs. JSON lines, nonzero on deviations.
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHmac,randomBytes,randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {startLocal,connection} from '../../dev/innodb/local.mjs'
import {preflight24,upgrade22} from '../../dev/innodb/upgrade22.mjs'
import {openPersistent} from '../../dev/innodb/persistent.mjs'
import {received} from '../../dev/disposition/examples.mjs'
import clock from '../../worker/review-clock.js'
import {hash} from '../../dev/reset26/graph.mjs'
import {inspect} from '../../dev/reset26/database.mjs'
import {run} from '../../dev/reset26/run.mjs'

const basis='f9d57fddc1d3d6e7641068b6359ad591aa324a69'
const raw=readFileSync(new URL('vectors.json',import.meta.url),'utf8')
assert.equal(hash(raw),'f397b4dd5bfe5f821694db4b023be7505604868d70e1e63d6bd2c92bd2d728d5')
execFileSync('git',['diff','--exit-code',basis,'--','dev','worker','deploy','tests/reset82/vectors.json'])
const {seed,cases}=JSON.parse(raw)
const {orders:O}=seed,slug=O.A.slug,calendar='test-m@example.invalid',database='hb_dev18'
const owner=x=>hash(x),key=k=>'test/orders/'+owner(O[k].owner)
const put=(c,k,v,etag=randomUUID())=>c.execute('INSERT INTO booking_objects VALUES (?,?,?)',
  [k,typeof v==='string'?v:JSON.stringify(v),etag])
const claims='test/holds/'+slug
const parse=x=>JSON.parse(x.toString())
const rows=async(c,t)=>(await c.query('SELECT * FROM '+t+' ORDER BY 1,2'))[0]
const get=async(c,k)=>parse((await c.execute('SELECT body FROM booking_objects WHERE object_key=?',[k]))[0][0].body)
const update=(c,k,v)=>c.execute('UPDATE booking_objects SET body=? WHERE object_key=?',[typeof v==='string'?v:JSON.stringify(v),k])
const names=['A','B','C']
const block=seed.protected.block
async function fixture(c,socket,warehouse) {
  await c.query(readFileSync('deploy/netcup/schema.sql','utf8'))
  await put(c,'terms/'+hash(seed.terms.V1),seed.terms.V1)
  await put(c,'test/payment-queue',[])
  await put(c,'submission-lock/'+slug,{})
  const entries=[]
  for(const k of names) {
    const a=O[k],{reference,date,endDate,etag}=a,id=a.payment,u=owner(a.owner)
    const o={reference,test:true,holdVersion:2,s:{slug,date,endDate,fulfilment:'pickup',extras:[]},
      v:{surface:'rasen',timeSlot:'vormittag',lastName:seed.protected.privateMarker},
      termsHash:hash(seed.terms.V1),digest:hash(k),status:a.status,paymentMethod:'direct',
      paymentDone:true,payment:{id,status:a.paymentState},callback:a.callback,mail:a.mail,reminder:a.reminder}
    if(warehouse) {
      const t=clock.createClock(o,{preparationHours:2,handoverHour:10},received)
      clock.tickClock(t,received)
      o.review={phase:'booked',clock:t}
    }
    await put(c,key(k),o,etag)
    entries.push({reference,date,endDate})
    await put(c,'google-events/'+reference,a.eventId)
    await put(c,'smtp/'+reference+'-eingang',JSON.stringify('zum Versand angenommen'))
    await put(c,'test/attempt/'+reference,JSON.stringify(u))
    await put(c,'test/checkout/'+u,{id})
    await put(c,'test/mollie/'+id,JSON.stringify(u))
    await put(c,'test/reconcile/'+id,{})
    await put(c,'submission-lock/'+key(k),{})
    await put(c,'test/routes/'+u,{kind:'order'})
  }
  await put(c,claims,{version:2,entries})
  if(!warehouse)return
  const stock=[]
  for(const [articleId,part] of [['M','m1'],['fan','fan-2'],['bag','bag-M']]){
    const add=(kind,x)=>stock.push({kind,articleId,date:'2027-01-01',id:'s'+stock.length,...x})
    add('article',{fields:{number:articleId,name:articleId,mode:'single',unit:'Stück',kind:'DEV',inspection:{months:12}}})
    add('in',{part,qty:1,reason:'DEV',inventory:'INV-'+part})
    add('inspect',{part,result:'pass'})
  }
  const opts={database,at:received,stock}
  const report=await preflight24(c,opts)
  assert.deepEqual(report.issues,[])
  await upgrade22(c,{...opts,planHash:report.planHash})
  const service=await openPersistent({connect:()=>connection(socket),now:()=>received})
  try {
    const desk=service.desk({actor:'test',rights:['read','plan']})
    assert.ok((await desk.run({action:'block',key:'manual-key',ref:'manual',type:'full',reason:'DEV',
      from:Date.parse(block),to:Date.parse(block)+86400000})).ok)
  } finally {await service.close()}
  for(const k of names)await c.execute('INSERT INTO web_receipts VALUES(?,?,?)',
    [O[k].owner,hash(k),JSON.stringify({reference:O[k].reference,test:true})])
}
async function mutate(c,id,d,w) {
  const a=d.orders.A,o=await get(c,key('A'))
  if(id==='mixed')await update(c,key('C'),{...await get(c,key('C')),test:false})
  if(id==='shared'){
    const z=await get(c,key('C'))
    z.payment.id=d.orders.C.payment
    await update(c,key('C'),z)
  }
  if(id==='partial')await c.query('CREATE TABLE incomplete(id INT PRIMARY KEY) ENGINE=InnoDB')
  if(id==='payment')o.payment.status=a.paymentState
  if(id==='callback')o.callback=a.callback
  if(id==='outbox')o.mail=a.mail
  if(id==='reminder')o.reminder=a.reminder
  if(id==='missing-contract')o.termsHash=hash(a.terms)
  if(id==='orphan-hold'){
    const h=await get(c,claims)
    h.entries[0].reference=a.hold
    await update(c,claims,h)
  }
  if(id==='reverse')await update(c,'test/mollie/'+a.payment,JSON.stringify(owner(O[d.reversePayment.tr_FIXA].owner)))
  if(id==='duplicate-owner')await update(c,'test/attempt/'+a.reference,JSON.stringify(owner(a.attempt)))
  if(id==='checkout')await update(c,'test/checkout/'+owner(a.owner),{id:a.checkout})
  // These maps encode ownership only in a unique key. Rebinding A to
  // an existing B key collapses both entries, leaving A without a key.
  if(['replay','route'].includes(id)){
    const prefix=id==='route'?'test/routes/':'submission-lock/test/orders/'
    const target=owner(id==='route'?a.route:a.lock)
    assert.deepEqual(await get(c,prefix+target),await get(c,prefix+owner(a.owner)))
    await c.execute('DELETE FROM booking_objects WHERE object_key=?',[prefix+owner(a.owner)])
  }
  // Explicitly encoded foreign payloads in addition to the unique-key collision tests.
  if(id==='route-body')await update(c,'test/routes/'+owner(a.owner),{kind:'order',owner:owner(O.B.owner)})
  if(id==='lock-body')await update(c,'submission-lock/'+key('A'),{owner:owner(O.B.owner)})
  if(id==='receipt'){
    if(w)await c.execute('UPDATE web_receipts SET body=? WHERE id=?',[JSON.stringify({reference:a.receipt,test:true}),a.owner])
    else o.receipt={reference:a.receipt}
  }
  if(d.otherReferences.length)await put(c,'test/unclassified',d.otherReferences)
  if(id==='restored-valid')await update(c,'google-events/'+a.reference,a.eventId)
  if(id==='journal')await c.execute('UPDATE dis_log SET request=JSON_SET(request,"$.note",?) WHERE ref=?',
    [d.warehouse.bindings.C.journal[0],O.C.reference])
  if(['allocation','disposition','missing-article'].includes(id)){
    const b=d.warehouse.bindings.A
    const v=parse((await c.execute('SELECT body FROM dis_orders WHERE ref=?',[a.reference]))[0][0].body)
    if(id==='allocation')v.lines=(await rows(c,'dis_orders')).map(r=>parse(r.body)).find(x=>x.ref===O.C.reference).lines.map(l=>({...l,allocation:b.allocation,ref:O.C.reference}))
    if(id==='disposition')v.ref=b.disposition
    if(id==='missing-article')v.lines.find(l=>l.id==='M').id=b.article
    await c.execute('UPDATE dis_orders SET body=? WHERE ref=?',[JSON.stringify(v),a.reference])
  }
  await update(c,key('A'),o)
  if(id==='history'){
    const reference='TEST-00000000-0000-4000-8000-000000000004'
    await put(c,'test/orders/'+hash('D'),{reference,test:true,s:o.s,status:'aufgehoben',termsHash:o.termsHash,digest:hash('d')})
    await put(c,'google-events/'+reference,'ab'+reference.slice(5).replaceAll('-',''))
  }
}
function profile(c,socket,server,schema,d,id,dir,control) {
  const pins={environment:d.target,installation:'dev-only',revision:basis,socket,server,database,
    schema:d.schema==='unknown'?'unknown':schema,calendar,creator:'app@example.invalid',rental:'other@example.invalid'}
  const observed={...pins,test:true,live:false,metadataComplete:d.verified,calendarRole:'writer',paymentMode:'test',
    writersPaused:d.paused,jobsPaused:true,jobs:d.jobs,callbacks:0,remindersReconciled:true,replayBlocked:true,pendingDeliveries:0,inFlight:0}
  const scope={refs:d.select.map(k=>O[k].reference),expected:[...names.map(k=>({slug,date:O[k].date,
    available:d.select.includes(k)&&(k!=='A'||id==='free-day')})),{slug,date:block,available:false},{slug,date:d.protected.winter[0],available:false}]}
  const events=[],gone=[],effects=[]
  function add(e,origin){
    if(!e)return
    events.push({calendar:e.calendar==='test-m'?calendar:e.calendar,id:e.id,origin,extendedProperties:e.extendedProperties,
      creator:{email:pins.creator},visibility:'private',transparency:'opaque',status:'confirmed',etag:'e-'+e.id,
      start:{date:e.start},end:{date:e.end},summary:'['+(e.slug===slug?'MINI':'PARTY')+'] GEBUCHT · '+e.title})
  }
  for(const k of names)add(d.events[k],'application')
  add(d.protected.manual,'manual')
  add(d.protected.foreign,'foreign')
  if(control&&d.protected.foreign)events.at(-1).extendedProperties={}
  if(id==='private')delete events[1].extendedProperties.private.reservation
  if(id==='restored-valid'){
    add({...seed.events.A,extendedProperties:{}},'manual')
    scope.restored={[O.A.reference]:{old:O.A.eventId,current:d.events.A.id,verified:true}}
  }
  for(const [name,start,end] of [['winter',...d.protected.winter],['blocked',block,'2027-05-31']])
    events.push({calendar,id:name,origin:'manual',summary:name==='winter'?'Hüpfburg-Winterferien':'[ALLE] GESPERRT',
      status:'confirmed',start:{date:start},end:{date:end}})
  let fault=true
  function interrupt(stage){
    if(fault&&id===stage){fault=false;throw Object.assign(Error(stage),{resetCode:'INJECT'})}
  }
  const p={pins,scope,key:randomBytes(32),path:join(dir,'steps.db'),control:async()=>observed,
    connect:async()=>{
      const db=await connection(socket),commit=db.commit.bind(db)
      db.commit=async()=>{interrupt('before-commit');await commit();interrupt('after-commit')}
      return db
    },
    calendar:{
      async snapshot(cal){assert.equal(cal,calendar);if(effects.length)interrupt('after-calendar');return structuredClone({complete:true,calendar,events,gone})},
      async remove(cal,event,headers){
        assert.equal(cal,calendar)
        const i=events.findIndex(e=>e.id===event)
        assert.ok(i>=0)
        assert.deepEqual(headers,{ifMatch:events[i].etag,sendUpdates:'none'})
        interrupt('before-calendar')
        if(effects.length===1)interrupt('partial-external')
        effects.push(event)
        events.splice(i,1)
        if(id!=='unclear')gone.push(event)
        interrupt('lost')
        interrupt('unclear')
      }
    },
    async availability(db){
      const h=(await get(db,claims)).entries
      if(id==='failed-postcheck'&&fault){fault=false;return []}
      return scope.expected.map(({slug,date})=>({slug,date,available:!events.some(e=>e.start.date<=date&&date<e.end.date)&&
        !h.some(e=>e.date<=date&&date<=e.endDate)}))
    }}
  return {p,observed,events,gone,effects}
}
async function exercise(c,local,server,schema,tc,control,dir,read) {
  const {id,want}=tc,d=structuredClone(seed)
  for(const [path,value] of Object.entries(tc.change)){
    const parts=path.split('.'),k=parts.pop()
    parts.reduce((a,b)=>a[b],d)[k]=value
  }
  await mutate(c,id,d,schema==='warehouse')
  const {p,observed,events,gone,effects}=profile(c,local.socket,server,schema,d,id,dir,control)
  // Wait for the previous connection teardown between sequential invocations.
  // Never wait or retry in the competing pair itself.
  async function released(){
    for(let i=0;i<100;i++){
      const [[r]]=await c.execute('SELECT IS_FREE_LOCK(?) AND IS_FREE_LOCK(?) AS ready',
        ['hb22:','hb26:'].map(prefix=>prefix+hash(database).slice(0,40)))
      if(Number(r.ready)===1)return
      await new Promise(resolve=>setTimeout(resolve,5))
    }
    throw Error('Session lock not released')
  }
  const original=structuredClone(events)
  // Recovery attestation itself is simulated. Never connect to a real operator profile.
  let before=await read(),stage='preview',first='',result
  const proof={restored:d.recoveryVerified,calendarTested:true,run:'DEV',
    database:hash(before),calendar:hash({events:[...events].sort((a,b)=>a.id<b.id?-1:1),gone:[]}),
    identity:createHmac('sha256',p.key).update(JSON.stringify([p.pins,p.scope])).digest('hex')}
  p.recovery=async()=>proof
  const started=performance.now()
  const record=(status,code)=>({ms:Math.round((performance.now()-started)*100)/100,node:process.version,schema,id,control,want,status,stage,first,code,effects:effects.length})
  async function noChange(){
    assert.deepEqual(await read(),before)
    assert.deepEqual(events,original)
    assert.equal(effects.length,0)
    assert.ok(!existsSync(p.path))
  }
  try{
    const plan=await run(p),pin=plan.fingerprint
    assert.ok(!JSON.stringify(plan).includes(d.protected.privateMarker)&&!JSON.stringify(plan).includes('TEST-'))
    if(id==='preview'){
      assert.deepEqual(await run(p),plan)
      assert.equal(plan.selected,1)
      assert.deepEqual(Object.keys(plan.groups).sort(),['control','master','movement','technical'])
      await noChange()
      return record('OK','PLAN')
    }
    if(id==='etag')await c.execute('UPDATE booking_objects SET etag=? WHERE object_key=?',[randomUUID(),key('A')])
    if(id==='scope')p.scope.refs.push(O.B.reference)
    if(id==='race'){
      const rival=await connection(local.socket)
      try{await update(rival,key('A'),{...await get(rival,key('A')),changed:true})}finally{rival.destroy()}
    }
    if(id==='worker-race')observed.jobs=1
    if(id==='restore')original[0].id=events[0].id='abc03'
    before=await read()
    stage='execute'
    if(id==='parallel'){
      const pair=await Promise.allSettled([run(p,'execute',pin),run(p,'execute',pin)])
      const bad=pair.filter(x=>x.status==='rejected')
      assert.ok(bad.length<=1&&bad.every(x=>x.reason.resetCode==='BUSY'))
      first=bad.length?'BUSY':'CHECKED'
      result=pair.find(x=>x.status==='fulfilled').value
    }else if(['retry','reconcile','hold','rollback','committed','closed','partial'].includes(want)){
      let err
      try{await run(p,'execute',pin)}catch(e){err=e}
      first=err?.resetCode
      assert.equal(first,id==='failed-postcheck'?'AVAILABILITY':'INJECT')
      assert.ok(existsSync(p.path))
      assert.equal(effects.length,want==='retry'?0:1)
      const midway=await read()
      if(['committed','closed'].includes(want))assert.ok(!midway.booking_objects.some(r=>r.object_key===key('A')))
      else assert.deepEqual(midway,before)
      await released()
      stage='resume'
      if(want==='hold'){
        await assert.rejects(run(p,'resume',pin),e=>e.resetCode==='UNCONFIRMED')
        assert.deepEqual(await read(),before)
        assert.equal(effects.length,1)
        return record('OK','UNCONFIRMED')
      }
      result=await run(p,'resume',pin)
    }else result=await run(p,'execute',pin)
    stage='verify'
    assert.equal(result.status,'checked')
    assert.ok(!JSON.stringify(result).includes(d.protected.privateMarker))
    assert.ok(!readFileSync(p.path).includes(d.protected.privateMarker))
    const after=await read(),selected=d.select.map(k=>O[k].reference)
    const expectedIds=d.select.map(k=>d.events[k].id)
    assert.deepEqual(effects,expectedIds)
    assert.deepEqual(events,original.filter(e=>!expectedIds.includes(e.id)))
    assert.equal(result.releases,d.select.length)
    assert.equal(result.remaining,3-d.select.length)
    const h=(await get(c,claims)).entries
    assert.deepEqual(h,names.filter(k=>!d.select.includes(k)).map(k=>{
      const {reference,date,endDate}=O[k];return {reference,date,endDate}
    }))
    // Independent row assertions. Retained rows must preserve all fields and ETags.
    const tokens=d.select.flatMap(k=>[O[k].reference,owner(O[k].owner),O[k].payment,d.events[k].id])
    for(const [table,list] of Object.entries(before)){
      const retained=r=>r.object_key!==claims&&!tokens.some(t=>JSON.stringify(r).includes(t))
      assert.deepEqual(after[table].filter(r=>r.object_key!==claims),list.filter(retained),table)
    }
    assert.ok(after.booking_objects.some(r=>r.object_key==='terms/'+hash(seed.terms.V1)&&r.body===seed.terms.V1))
    await released()
    assert.deepEqual(await run(p,'check',pin),result)
    await released()
    assert.deepEqual(await run(p,'execute',pin),result)
    assert.deepEqual(await read(),after)
    assert.deepEqual(effects,expectedIds)
    if(['stop','replan'].includes(want))return record('FAIL','UNEXPECTED_WRITE')
    return record('OK','CHECKED')
  }catch(e){
    if(!e.resetCode||stage==='verify'||stage==='resume'||e.resetCode==='BUSY')throw e
    await noChange()
    if(['private','history'].includes(id)){
      const expected=id==='private'?'UNOWNED_EVENT':'DELETION_PROOF'
      assert.equal(e.resetCode,expected)
      await assert.rejects(run(p,'execute','unapproved-test'),x=>x.resetCode===expected)
      await noChange()
      stage='preview+execute'
    }
    const masked=want==='stop'&&!control&&e.resetCode==='EVENT_OWNER'
    return record(masked?'MASKED':want==='stop'||want==='replan'&&stage==='execute'?'OK':'BLOCK',e.resetCode)
  }
}
async function suite(schema){
  const local=await startLocal(),c=await connection(local.socket)
  try{
    const w=schema==='warehouse'
    const [[{server}]]=await c.query('SELECT @@hostname AS server')
    await fixture(c,local.socket,w)
    const template=await inspect(c,schema)
    const tables=Object.keys(template)
    // Only the disposable socket created here. Restore pristine native rows for each test.
    const read=async()=>Object.fromEntries(await Promise.all(tables.map(async t=>[t,(await rows(c,t)).map(r=>
      Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Buffer.isBuffer(v)?v.toString():v])))])))
    for(const control of [false,true]){
      const group=cases.filter(x=>w||x.schema==='both')
      if(control)for(const id of ['private','history','route-body','lock-body'])group.push({id,want:'stop',change:{select:['A','B']}})
      for(const tc of group){
        const dir=mkdtempSync(join(tmpdir(),'i04-'))
        try{
          for(const t of tables){
            await c.query('DELETE FROM '+t)
            if(template[t].length)await c.query('INSERT INTO '+t+' VALUES ?',[template[t].map(r=>Object.values(r))])
          }
          assert.deepEqual(await read(),template)
          const line=await exercise(c,local,server,schema,tc,control,dir,read)
          console.log(JSON.stringify(line))
          if(line.status!=='OK')process.exitCode=1
        }catch(e){console.error(schema,tc.id,control,e.code,e.message.slice(0,200),e.stack.split('\n').filter(l=>l.includes('native.mjs')).slice(0,2));process.exitCode=2}
        finally{
          if(tc.id==='partial')await c.query('DROP TABLE IF EXISTS incomplete')
          rmSync(dir,{recursive:true,force:true})
        }
      }
    }
  }finally{c.destroy();await local.close()}
}
await Promise.all(['bucket','warehouse'].map(suite))
