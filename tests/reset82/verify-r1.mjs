// #79 I04-R1-V. Synthetic DEV only. Run from repository root with HB_MARIADB_BASE
// and HB_DEV_PACKAGE as for tests/reset26.mjs. JSON lines, nonzero on deviations. Requires build:booking. Optional argv: group and case regex.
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

import {additional,setup,sources} from './r1-preparation.mjs'
import {operate} from '../../dev/operator26/profile.mjs'
import {generateKeyPairSync,sign} from 'node:crypto'
assert.equal(hash(readFileSync('tests/reset82/native.mjs','utf8')),sources.native)
assert.equal(hash(readFileSync('tests/reset82/r1-preparation.mjs','utf8')),'ca9f5e1be9b79593402ba8a2a6dea2558553f9ced311e22227ba9ca4ac0ebf47')
const cancelled=id=>({calendar,id,http:200,status:'cancelled'})
const basis='751e044eebdd30ec8bce741c4ccff5b30a1818d5'
const raw=readFileSync(new URL('vectors.json',import.meta.url),'utf8')
assert.equal(hash(raw),'f397b4dd5bfe5f821694db4b023be7505604868d70e1e63d6bd2c92bd2d728d5')
execFileSync('git',['diff','--exit-code',basis,'--','dev','worker','deploy','tests/reset82/vectors.json'])
const {seed,cases}=JSON.parse(raw)
assert.ok(!process.argv[2]||['original','prior','proved','core','profile'].includes(process.argv[2]))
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
    await put(c,'test/orders/'+hash('D'),{reference,test:true,holdVersion:2,s:{...o.s,date:setup.history.date,endDate:setup.history.date},status:'aufgehoben',termsHash:o.termsHash,digest:hash('d')})
    await put(c,'submission-lock/test/orders/'+hash('D'),{})
    await put(c,'test/routes/'+hash('D'),{kind:'order'})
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
      creator:{email:origin==='manual'?'manual@example.invalid':pins.creator},visibility:'private',transparency:'opaque',status:'confirmed',etag:'e-'+e.id,
      start:{date:e.start},end:{date:e.end},summary:'['+(e.slug===slug?'MINI':'PARTY')+'] GEBUCHT · '+e.title})
  }
  for(const k of names)add(d.events[k],'application')
  add(d.protected.manual,'manual')
  add(d.protected.foreign,'foreign')
  if(control==='prior'&&d.protected.foreign)events.at(-1).extendedProperties={}
  if(control==='proved'&&d.protected.foreign){
    const e=events.at(-1)
    e.creator.email='outside@example.invalid'
    scope.foreign={[e.id]:{digest:hash(e),receipt:hash('witness:'+e.id)}}
  }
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
      async snapshot(cal){assert.equal(cal,calendar);if(effects.length)interrupt('after-calendar');return structuredClone({complete:true,calendar,events,gone,cancellations:gone.map(cancelled)})},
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
  const record=(status,code)=>({before:hash(before),preCal:hash(original),postCal:hash(events),ms:Math.round((performance.now()-started)*100)/100,node:process.version,schema,id,control,want,status,stage,first,code,effects:effects.length})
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
    if(['private','history'].includes(id)&&control==='proved'){
      const expected=id==='private'?'UNOWNED_EVENT':'DELETION_PROOF'
      assert.equal(e.resetCode,expected)
      await assert.rejects(run(p,'execute','unapproved-test'),x=>x.resetCode===expected)
      await noChange()
      stage='preview+execute'
    }
    const masked=want==='stop'&&e.resetCode==='FOREIGN_PROOF'
    return record(masked?'MASKED':want==='stop'||want==='replan'&&stage==='execute'?'OK':'BLOCK',e.resetCode)
  }
}
// Signed providers are isolated doubles. No external connection or product fallback.
const roles=['identity','permit','pause','ownership','calendar','restore','customer']
const pairs=Object.fromEntries(roles.map(k=>[k,generateKeyPairSync('ed25519')]))
const keys=Object.fromEntries(roles.map(k=>[k,pairs[k].publicKey]))
const ordered=arr=>[...arr].sort((a,b)=>a.id<b.id?-1:1)
function signed(p,id,readDB,snap,proof,mode,fingerprint){
  const {scope,pins}=p,runId='r1-'+id,configuration=hash(basis)
  const r={stand:proof.identity,plan:fingerprint,configuration,copy:'other',copyCalendar:'copy@example.invalid',
    database:proof.database,readDatabase:proof.database,calendar:proof.calendar,readCalendar:proof.calendar,receipt:'fixture'}
  const balanced={ledger:hash([]),receipts:hash([])}
  const read=async(role,nonce)=>{
    const {events,gone,cancellations}=snap(),revision=hash([events,gone])
    const plain=events.map(({origin,...e})=>e)
    let data
    switch(role){
      case 'identity':data={observed:pins,test:true,live:false,configuration,paymentMode:'test',calendarRole:'writer',
        metadata:['tables','columns','indexes','incoming','outgoing','triggers']};break
      case 'permit':data={mode,plan:fingerprint,scope:hash(scope),target:hash(pins),id:runId,configuration,until:Date.now()+60000,restore:hash(r)};break
      case 'pause':data={lease:'s',ingress:'closed',scheduler:'suspended',replay:'quarantined',writers:[],jobs:[],callbacks:[],deliveries:[],inFlight:[],mail:balanced,payments:balanced,reminders:balanced};break
      case 'restore':data=r;break
      case 'calendar':data={revision,pages:[{calendar,revision,cursor:null,next:'2',events:plain.slice(0,1),deleted:cancellations},
        {calendar,revision,cursor:'2',next:null,events:plain.slice(1),deleted:[]}]};break
      case 'ownership':{
        const entries=events.map((e,i)=>({id:e.id,origin:e.origin,digest:hash(plain[i]),ref:e.extendedProperties?.private?.reservation??null,
          receipt:e.origin==='foreign'?(id==='B01-late'&&mode!=='preview'?undefined:hash('external')):undefined}))
        if(id==='B01-digest')entries.find(e=>e.id==='abc02').digest=hash('old')
        data={calendar,revision:id==='B01-revision'?'older':revision,history:scope.history,entries:id==='B01-unknown'?entries.filter(e=>e.id!=='abc02'):entries}
        break
      }
      case 'customer':{
        const db=await readDB(),local=parse(db.booking_objects.find(x=>x.object_key===claims).body).entries
        const actual=scope.expected.map(({slug,date})=>({slug,date,
          orders:local.filter(e=>e.date<=date&&date<=e.endDate).length,
          disposition:(db.dis_orders??[]).filter(row=>names.some(k=>date===O[k].date&&row.ref===O[k].reference)).length,
          manual:events.filter(e=>e.origin==='manual'&&e.start.date<=date&&date<e.end.date).length,
          external:events.filter(e=>e.origin!=='manual'&&e.start.date<=date&&date<e.end.date).length}))
        const projected=scope.expected.map(({slug,date,available})=>({slug,date,orders:0,disposition:0,manual:0,external:available?0:1}))
        data={database:hash(db),calendar:hash({events:ordered(events),gone:[...gone].sort()}),restore:hash(r),actual,projected}
        break
      }
    }
    const payload=JSON.stringify(['HB026/I04',role,nonce,Date.now(),hash([runId,pins,scope,mode,fingerprint]),data])
    const signature=sign(null,Buffer.from(payload),pairs[role].privateKey)
    if(id==='B01-unsigned'&&role==='ownership')signature[0]^=1
    return {payload,signature}
  }
  return operate({...p,keys,read,runId,remove:p.calendar.remove},mode,fingerprint)
}

import {sample} from '../../dev/disposition/online.mjs'
import {bookingStore} from '../../deploy/netcup/storage.cjs'
import site from '../../dist/server/index.js'
// The vector aliases are not UUIDs. Exercise the real UUID-based Worker with
// a separate copy of the historical order under a transaction rolled back
// before the independently attested reset fixture is evaluated.
async function replayProbe(c,o){
  const payload=await sample('M',{party:Date.parse(o.s.date),end:Date.parse(o.s.date)},[],{paymentMethod:'direct'})
  const {key,selection:s,values:v,totalCents}=payload
  const root='https://check.invalid',u=hash(key),path='test/orders/'+u
  const store=bookingStore(c),writes=[]
  const old=globalThis.fetch
  let external=0
  globalThis.fetch=()=>{external++;throw Error('external transport prohibited')}
  await c.beginTransaction()
  try{
    await put(c,path,{...o,s,v,digest:hash([s,v,totalCents,'direct'])})
    await put(c,'submission-lock/'+path,{})
    const response=await site.fetch(new Request(root+'/api/bestellen',{method:'POST',
      headers:{Origin:root,'Content-Type':'application/json'},body:JSON.stringify(payload)}),{
        PUBLIC_ORIGIN:root,GOOGLE_TEST_CALENDAR_ID:'synthetic@group.calendar.google.com',
        GOOGLE_CALENDAR_SERVICE_ACCOUNT:'{}',ORDER_RECIPIENT:'team@example.invalid',
        MOLLIE_TEST_KEY:'test_dummy',BUCKET:{...store,put(k,...args){writes.push(k);return store.put(k,...args)}}})
    assert.equal(response.status,200)
    assert.equal((await response.json()).checkout,root+'/zahlung/?vorgang='+key)
    assert.deepEqual(writes,['submission-lock/'+path,'submission-lock/'+path])
    assert.equal(await store.get('test/routes/'+u),null)
    assert.equal(external,0)
  }finally{globalThis.fetch=old;await c.rollback()}
}

// Treat a stop as evidence only for the corresponding guard.
function guard(id,layer){
  const [family,...parts]=id.split('-'),variant=parts.join('-'),op=layer==='profile'
  if(family==='B01')return ({unknown:op?'EVENT':'EVENT_OWNER',digest:'EVENT',revision:'SNAPSHOT',
    unsigned:'SIGNATURE',bare:op?'ORIGIN':'FOREIGN_PROOF',creator:op?'ORIGIN':'FOREIGN_PROOF',
    late:op?'ORIGIN':'FOREIGN_PROOF'})[variant]??'FOREIGN_PROOF'
  if(family==='B02'||family==='B03'){
    const lease=family==='B02'
    return ({reverse:'ORPHAN',shared:'BINDING',swapped:'BINDING',historical:'SOURCE',conflict:'SOURCE',
      active:'LEASE',inquiry:'ROUTE',payload:lease?'LEASE':'ROUTE'})[variant]??(lease?'LEASE_REQUIRED':'ROUTE_REQUIRED')
  }
  if(family==='H'){
    if(['other','empty','local'].includes(variant.replace(/^resume-/,'')))
      return variant.startsWith('resume-')?'UNCONFIRMED':'DELETION_PROOF'
    if(!op&&id.endsWith('no-id'))return 'CALENDAR'
    return op?'DELETION':'DELETION_PROOF'
  }
  throw Error('unmapped guard '+id)
}

async function extension(c,local,server,schema,tc,control,dir,read){
  const {id,want,change}=tc,d=structuredClone(seed),start=performance.now()
  const history=tc.scope==='history',resume=id.startsWith('H-resume-'),profileLayer=control==='profile'
  d.select=['A','B']
  if(!id.startsWith('B01-'))d.protected.foreign=null
  const {p,events,gone,effects}=profile(c,local.socket,server,schema,d,id,dir,'extension')
  const {scope,pins}=p
  for(const event of events){
    const {origin,...raw}=event
    if(!raw.creator)Object.assign(raw,{creator:{email:'manual@example.invalid'},etag:'tag-'+raw.id,visibility:'private',transparency:'opaque'})
    for(const k of Object.keys(event))delete event[k]
    Object.assign(event,raw,{origin})
  }
  const b=events.find(e=>e.id===O.B.eventId),f=events.find(e=>e.id==='abc02')
  const drop=k=>c.execute('DELETE FROM booking_objects WHERE object_key=?',[k])
  const lease=k=>'submission-lock/'+key(k),route=k=>'test/routes/'+owner(O[k].owner)
  const setField=async(k,field,value)=>update(c,key(k),{...await get(c,key(k)),[field]:value})
  if(f){
    f.creator.email=setup.foreign.creator
    const priv=f.extendedProperties.private
    if(id==='B01-creator')f.creator.email=pins.creator
    if(id==='B01-ref')priv.reservation=O.C.reference
    if(id==='B01-target')priv.reservation=O.B.reference
    if(id==='B01-marker')priv.reviewStage='pending'
    if(id==='B01-unknown')f.origin='unknown'
    if(id==='B01-id'){events.splice(events.indexOf(b),1);f.id=O.B.eventId}
    if(id==='B01-binding'){
      f.id=b.id
      b.id='abc03'
      await update(c,'google-events/'+O.B.reference,b.id)
      scope.restored={[O.B.reference]:{old:f.id,current:b.id,verified:true}}
    }
    if(!['B01-bare','B01-unknown'].includes(id))scope.foreign={[f.id]:{digest:hash(f),receipt:hash('external')}}
  }
  if(history){
    await mutate(c,'history',d,schema==='warehouse')
    scope.refs.push(setup.history.reference)
    scope.expected.push({slug,date:setup.history.date,available:true})
  }
  if(change.kind){
    if(change.omit)await drop(change.omit)
    if(change.extra)await put(c,change.extra,change.body)
    if(change.extraField)await update(c,change.key,{...parse(change.body),...change.extraField})
    if(change.proof){
      const field=change.kind==='lease'?'lock':'route'
      for(const [k,v] of Object.entries(change.proof))await setField(k,field,v.slice(-64))
    }
  }
  if(id==='B02-active')await update(c,lease('B'),{until:Date.now()+60000})
  if(id==='B03-inquiry')await update(c,route('B'),{kind:'inquiry'})
  if(id==='B02-pending'){
    await drop(lease('B'))
    const q=await get(c,key('B'))
    for(const field of ['payment','paymentDone','paymentMethod','review'])delete q[field]
    q.status='ausstehend'
    await update(c,key('B'),q)
  }
  if(['B03-loss','B03-unproved','B03-conflict','B03-old','B03-replay','B02-old'].includes(id))await drop(route('B'))
  if(id==='B02-old')await drop(lease('B'))
  if(['B03-old','B03-replay','B02-old','B03-conflict','B02-historical','B03-historical'].includes(id)){
    const o=await get(c,key('B'))
    delete o.review
    delete o.disposition
    await update(c,key('B'),o)
    const row=(await read()).booking_objects.find(x=>x.object_key===key(id.endsWith('-historical')?'C':'B'))
    const source=id==='B03-conflict'?basis:sources.legacy
    scope.history={[O.B.reference]:{source,owner:owner(id.endsWith('-historical')?O.C.owner:O.B.owner),order:hash(row),receipt:hash([source,row])}}
    if(id==='B03-replay'){
      await replayProbe(c,o)
      assert.equal((await get(c,key('B'))).reference,O.B.reference)
      assert.ok(!(await read()).booking_objects.some(x=>x.object_key===route('B')))
    }
  }
  let ambiguous=resume,interrupted=false,attempts=0
  const snap=()=>{
    const deleted=gone.map(cancelled)
    if(history||ambiguous&&effects.length){
      const target=history?setup.history.eventId:O.A.eventId
      const e={...change.evidence}
      if(e.id==='expected')e.id=target
      if(e.calendar==='test-m')e.calendar=calendar
      if(e.http)deleted.push(e)
      if(e.gone&&profileLayer)deleted.push({calendar,id:target,status:'gone'})
    }
    const ids=deleted.map(x=>x.id)
    if((history||ambiguous&&effects.length)&&change.evidence?.gone)ids.push(history?setup.history.eventId:O.A.eventId)
    return {events,gone:ids,cancellations:deleted}
  }
  const remove=p.calendar.remove
  p.calendar.snapshot=async()=>structuredClone({complete:true,calendar,...snap()})
  p.calendar.remove=async(...args)=>{
    attempts++
    if(id==='H-interrupted'&&effects.length===1&&!interrupted){
      interrupted=true
      throw Object.assign(Error('interrupted'),{resetCode:'CUT'})
    }
    await remove(...args)
    if(resume&&effects.length===1){
      gone.pop()
      throw Object.assign(Error('lost'),{resetCode:'CUT'})
    }
  }
  const connect=p.connect
  if(id==='H-commit')p.connect=async()=>{
    const db=await connect(),commit=db.commit.bind(db)
    db.commit=async()=>{await commit();throw Object.assign(Error('commit'),{resetCode:'CUT'})}
    return db
  }
  let before=await read(),initial=structuredClone(events),stage='preview',first='',code='',mid=''
  const proof={restored:true,calendarTested:true,run:'DEV',database:hash(before),
    calendar:hash({events:ordered(events),gone:snap().gone.sort()}),
    identity:createHmac('sha256',p.key).update(JSON.stringify([pins,scope])).digest('hex')}
  p.recovery=async()=>proof
  async function invoke(mode='preview',pin=null){
    for(let i=0;i<100;i++){
      const [[x]]=await c.execute('SELECT IS_FREE_LOCK(?) AND IS_FREE_LOCK(?) AS ready',
        ['hb22:','hb26:'].map(k=>k+hash(database).slice(0,40)))
      if(Number(x.ready))return profileLayer?signed(p,id,read,snap,proof,mode,pin):run(p,mode,pin)
      await new Promise(resolve=>setTimeout(resolve,5))
    }
    throw Error('busy')
  }
  const record=status=>({id,schema,control,node:process.version,want,status,stage,first,code,attempts,effects:effects.length,
    before:hash(before),preCal:hash(initial),postCal:hash(events),mid,ms:Math.round(performance.now()-start)})
  try{
    const plan=await invoke(),pin=plan.fingerprint
    stage='execute'
    if(id==='B01-late'&&!profileLayer)delete scope.foreign
    if(change.afterPreview){await drop(change.key);before=await read()}
    let result
    if(resume||id==='H-commit'||id==='H-interrupted'){
      await assert.rejects(invoke('execute',pin),e=>e.resetCode==='CUT')
      assert.ok(existsSync(p.path))
      const checkpoint=await read()
      mid=hash(checkpoint)
      if(id!=='H-commit'){
        assert.deepEqual(checkpoint,before)
        assert.deepEqual(effects,[O.A.eventId])
      }else assert.equal(effects.length,2)
      stage='resume'
      if(want==='HOLD'){
        for(let i=0;i<2;i++){
          let reason
          try{await invoke('resume',pin)}catch(e){reason=e.resetCode}
          assert.ok(reason)
          assert.equal(reason,guard(id,control))
          first=reason
          assert.deepEqual(await read(),before)
          assert.equal(attempts,1)
          assert.deepEqual(events,initial.filter(e=>e.id!==O.A.eventId))
        }
        ambiguous=false
        gone.push(O.A.eventId)
      }
      result=await invoke('resume',pin)
    }else result=await invoke('execute',pin)
    stage='verify'
    code=result.status
    if(want==='STOP')return record('FAIL')
    assert.equal(result.status,'checked')
    assert.equal(result.releases,2)
    assert.equal(result.remaining,1)
    const after=await read()
    const ids=[O.A.eventId,O.B.eventId]
    assert.deepEqual(effects,ids)
    assert.deepEqual(events,initial.filter(e=>!ids.includes(e.id)))
    assert.deepEqual((await get(c,claims)).entries,[{reference:O.C.reference,date:O.C.date,endDate:O.C.endDate}])
    const tokens=[...ids,O.A.reference,O.B.reference,owner(O.A.owner),owner(O.B.owner),O.A.payment,O.B.payment]
    if(history)tokens.push(setup.history.reference,hash('D'),setup.history.eventId)
    for(const [table,list] of Object.entries(before)){
      const retained=r=>r.object_key!==claims&&!tokens.some(t=>JSON.stringify(r).includes(t))
      assert.deepEqual(after[table].filter(r=>r.object_key!==claims),list.filter(retained),table)
    }
    assert.deepEqual(await invoke('check',pin),result)
    assert.deepEqual(await invoke('execute',pin),result)
    assert.deepEqual(await read(),after)
    assert.deepEqual(effects,ids)
    assert.equal(attempts,id==='H-interrupted'?3:2)
    return record('OK')
  }catch(e){
    if(!e.resetCode)throw e
    code=e.resetCode
    if(want==='STOP'&&!attempts){
      assert.deepEqual(await read(),before)
      assert.deepEqual(events,initial)
      assert.ok(!existsSync(p.path))
      return record(code===guard(id,control)?'OK':'MASKED')
    }
    return record('BLOCK')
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
    for(const control of (process.argv[2]?[process.argv[2]]:['original','prior','proved','core','profile'])){
      const group=cases.filter(x=>w||x.schema==='both')
      if(['prior','proved'].includes(control))for(const id of ['private','history','route-body','lock-body'])group.push({id,want:'stop',change:{select:['A','B']}})
      const extra=['core','profile'].includes(control)
      for(const tc of extra?additional.filter(t=>t.layers.includes(control)):group){
        if(process.argv[3]&&!new RegExp(process.argv[3]).test(tc.id))continue
        const dir=mkdtempSync(join(tmpdir(),'i04-'))
        try{
          for(const t of tables){
            await c.query('DELETE FROM '+t)
            if(template[t].length)await c.query('INSERT INTO '+t+' VALUES ?',[template[t].map(r=>Object.values(r))])
          }
          assert.deepEqual(await read(),template)
          const line=await (extra?extension:exercise)(c,local,server,schema,tc,control,dir,read)
          line.after=hash(await read())
          if(line.status==='OK'&&['stop','replan'].includes(line.want))assert.equal(line.before,line.after)
          console.log(JSON.stringify(line))
          if(line.status!=='OK')process.exitCode=1
        }catch(e){console.error(schema,tc.id,control,e.code,e.message.slice(0,200),e.stack.split('\n').filter(l=>l.includes('verify-r1.mjs')).slice(0,2));process.exitCode=2}
        finally{
          if(tc.id==='partial')await c.query('DROP TABLE IF EXISTS incomplete')
          rmSync(dir,{recursive:true,force:true})
        }
      }
    }
  }finally{c.destroy();await local.close()}
}
for(const schema of ['bucket','warehouse'])await suite(schema)
