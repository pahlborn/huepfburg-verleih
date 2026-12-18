import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes,generateKeyPairSync,sign} from 'node:crypto'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {inspect} from '../dev/reset26/database.mjs'
import {hash} from '../dev/reset26/graph.mjs'
import {preflight24,upgrade22} from '../dev/innodb/upgrade22.mjs'
import {received} from '../dev/disposition/examples.mjs'
import clock from '../worker/review-clock.js'
import {operate} from '../dev/operator26/profile.mjs'

for(const schema of ['bucket','warehouse']) test('I04-R1 · '+schema+' · private ports with independent synthetic witnesses',async t=>{
  const local=await startLocal(),c=await connection(local.socket)
  const dir=mkdtempSync(join(tmpdir(),'i04-')),path=join(dir,'journal.db')
  t.after(async()=>{c.destroy();await local.close();rmSync(dir,{recursive:true,force:true})})
  const [[{server}]]=await c.query('SELECT @@hostname AS server')
  const calendar='test@example.invalid',creator='app@example.invalid'
  const pins={environment:'TEST',installation:'synthetic',revision:'26',socket:local.socket,server,
    database:'hb_dev18',schema,calendar,creator,rental:'other@example.invalid'}
  const ref='TEST-'+randomUUID().toUpperCase(),id='ab'+ref.slice(5).replaceAll('-','').toLowerCase()
  const slug='mini-zirkus',date='2027-06-10',blocked='2027-06-11'
  const scope={refs:[ref],expected:[{slug,date,available:true},{slug,date:blocked,available:false}]}
  await c.query(readFileSync(new URL('../deploy/netcup/schema.sql',import.meta.url),'utf8'))
  const put=(k,v)=>c.execute('INSERT INTO booking_objects VALUES (?,?,?)',
    [k,typeof v==='string'?v:JSON.stringify(v),randomUUID()])
  await put('terms/'+hash('terms'),'terms')
  const order={v:{surface:'rasen',timeSlot:'vormittag',lastName:'PRIVATE'},reference:ref,test:true,holdVersion:2,
    s:{slug,date,endDate:date,extras:[],fulfilment:'pickup'},termsHash:hash('terms'),
    digest:hash('digest'),status:'reserviert'}
  if(schema==='warehouse') {
    const snapshot=clock.createClock(order,{preparationHours:2,handoverHour:10},received)
    clock.tickClock(snapshot,received)
    order.review={phase:'pending',clock:snapshot}
  }
  await put('test/orders/'+hash('owner'),order)
  await put('test/holds/'+slug,{version:2,entries:[{reference:ref,date,endDate:date}]})
  await put('google-events/'+ref,id)
  await put('submission-lock/test/orders/'+hash('owner'),{})
  await put('test/routes/'+hash('owner'),{kind:'order'})
  if(schema==='warehouse') {
    const options={database:pins.database,at:received,stock:[]}
    for(const [articleId,part] of [['M','m1'],['fan','fan-2'],['bag','bag-M']]) {
      const add=(kind,x)=>options.stock.push({kind,articleId,date:'2027-01-01',id:'s'+options.stock.length,...x})
      add('article',{fields:{number:articleId,name:articleId,mode:'single',unit:'Stück',kind:'DEV',inspection:{months:12}}})
      add('in',{part,qty:1,reason:'DEV',inventory:'INV-'+part})
      add('inspect',{part,result:'pass'})
    }
    const report=await preflight24(c,options)
    assert.deepEqual(report.issues,[])
    await upgrade22(c,{...options,planHash:report.planHash})
  }
  const common={calendar,visibility:'private',transparency:'opaque',status:'confirmed'}
  const app={...common,id,creator:{email:creator},etag:'v1',extendedProperties:{private:{reservation:ref}},
    start:{date},end:{date:blocked},summary:'[MINI] RESERVIERT · SYNTHETIC'}
  const foreign={...common,id:'abc02',extendedProperties:{private:{reservation:'not-owned'}},creator:{email:'other@example.invalid'},etag:'v2',
    start:{date:blocked},end:{date:'2027-06-12'},summary:'[ALLE] GESPERRT'}
  const db=async()=>hash(await inspect(c,schema)),before=await db()
  let removed=false,calls=0,mode='preview',plan=null,restore,inject=()=>{}
  const snap=()=>({events:[...removed?[]:[{...app,origin:'application'}],{...foreign,origin:'foreign'}],
    gone:removed?[id]:[]})
  scope.foreign={abc02:{digest:hash(snap().events[1]),receipt:hash('external')}}
  const initial=hash({...snap(),events:snap().events.sort((a,b)=>a.id<b.id?-1:1)}),runId=randomUUID(),configuration=hash('configuration')
  const pairs={},keys={}
  for(const name of ['identity','permit','pause','ownership','calendar','restore','customer']) {
    pairs[name]=generateKeyPairSync('ed25519')
    keys[name]=pairs[name].publicKey
  }
  const balanced={ledger:hash([]),receipts:hash([])}
  const rows=()=>[{slug,date,orders:0,disposition:0,manual:0,external:0},
    {slug,date:blocked,orders:0,disposition:0,manual:0,external:1}]
  function source(role) {
    const revision=removed?'two':'one'
    switch(role) {
      case 'identity': return {observed:{...pins},test:true,live:false,configuration,paymentMode:'test',
        calendarRole:'writer',metadata:['tables','columns','indexes','incoming','outgoing','triggers']}
      case 'permit': return {mode,plan,scope:hash(scope),target:hash(pins),id:runId,configuration,
        until:Date.now()+60000,restore:restore&&hash(restore)}
      case 'pause': return {lease:'lease',ingress:'closed',scheduler:'suspended',replay:'quarantined',
        writers:[],jobs:[],callbacks:[],deliveries:[],inFlight:[],mail:balanced,payments:balanced,reminders:balanced}
      case 'calendar': return {revision,pages:[
        {calendar,revision,cursor:null,next:'p2',events:removed?[]:[app],deleted:removed?[{id,calendar,http:200,status:'cancelled'}]:[]},
        {calendar,revision,cursor:'p2',next:null,events:[foreign],deleted:[]}]}
      case 'ownership': return {revision,calendar,entries:snap().events.map(({origin,...event})=>
        ({origin,id:event.id,digest:hash(event),ref:event.id===id?ref:'not-owned',receipt:event.id===id?null:hash('external')}))}
      case 'restore': return restore
      case 'customer': return {restore:hash(restore),projected:rows(),actual:rows(),calendar:hash(snap())}
    }
  }
  const input={keys,scope,pins,path,runId,key:randomBytes(32),connect:()=>connection(local.socket),
    async read(role,nonce) {
      const data=structuredClone(source(role))
      if(role==='customer') {
        if(removed) data.database=await db()
        else data.actual[0].orders=1
      }
      const envelope=['HB026/I04',role,nonce,Date.now(),hash([runId,pins,scope,mode,plan]),data]
      inject(role,data,envelope)
      const payload=JSON.stringify(envelope)
      return {payload,signature:sign(null,Buffer.from(payload),pairs[role].privateKey)}
    },
    async remove(cal,event,options) {
      calls++
      assert.deepEqual([cal,event,options],[calendar,id,{ifMatch:'v1',sendUpdates:'none'}])
      removed=true
    }}
  const preview=await operate(input)
  assert.equal(preview.status,'preview')
  mode='execute'
  plan=preview.fingerprint
  restore={stand:preview.stand,plan,configuration,copy:'isolated',copyCalendar:'copy@example.invalid',
    database:before,readDatabase:before,calendar:initial,readCalendar:initial,receipt:'synthetic'}
  const execute=()=>operate(input,mode,plan)
  for(const [role,code,alter] of [
    ['identity','EVIDENCE',(d,e)=>e[2]='old'],
    ['identity','EVIDENCE',(d,e)=>e[3]-=60000],
    ['identity','EVIDENCE',(d,e)=>e[4]='other'],
    ['identity','IDENTITY',d=>d.observed.server='other'],
    ['identity','IDENTITY',d=>d.metadata.pop()],
    ['permit','PERMIT',d=>d.scope=hash([])],
    ['permit','PERMIT',d=>d.plan=null],
    ['permit','EXPIRED',d=>d.until=0],
    ['pause','FENCE',d=>d.jobs.push('job')],
    ['pause','FENCE',d=>d.mail.receipts=hash('missing')],
    ['pause','FENCE',d=>delete d.inFlight],
    ['calendar','INCOMPLETE',d=>d.pages.pop()],
    ['calendar','DELETION',d=>d.pages[0].deleted.push({id,calendar,http:404})],
    ['calendar','DELETION',d=>d.pages[0].deleted.push({id:'h',calendar,http:410,status:'gone'})],
    ['calendar','DELETION',d=>d.pages[0].deleted.push({id:'h',calendar,http:410,status:'cancelled'})],
    ['ownership','ORIGIN',d=>delete d.entries[1].receipt],
    ['ownership','HISTORY',d=>d.history={extra:{}}],
    ['ownership','ORIGIN',d=>d.entries[0].ref=null],
    ['restore','RESTORE',d=>d.copy=pins.installation],
    ['restore','RESTORE',d=>d.readCalendar=hash([])],
    ['customer','COVERAGE',d=>d.projected.pop()],
    ['customer','COVERAGE',d=>delete d.actual],
    ['customer','PROJECTION',d=>d.projected[1].external=0]
  ]) await t.test(role+' '+code+' '+alter,async()=>{
    inject=(r,d,e)=>{if(r===role) alter(d,e)}
    await assert.rejects(execute,{resetCode:code})
    assert.equal(calls,0)
    assert.equal(existsSync(path),false)
    assert.equal(await db(),before)
  })
  inject=()=>{}
  await assert.rejects(operate({...input,keys:{...keys,pause:keys.permit}},mode,plan),{resetCode:'KEY_REUSE'})
  await assert.rejects(operate({...input,keys:{...keys,permit:generateKeyPairSync('ed25519').publicKey}},mode,plan),
    {resetCode:'SIGNATURE'})
  inject=(r,d)=>{if(r==='pause'&&existsSync(path)) d.callbacks.push('late')}
  await assert.rejects(execute,{resetCode:'FENCE'})
  assert.equal(calls,0)
  assert.equal(await db(),before)
  mode='resume'
  let snapshots=0
  const changed={...app,summary:'changed with same etag'}
  inject=(r,d)=>{
    if(r==='calendar'&&++snapshots===3) d.pages[0].events[0]=changed
    if(r==='ownership'&&snapshots===3) d.entries[0].digest=hash(changed)
  }
  await assert.rejects(execute,{resetCode:'LATE_DRIFT'})
  assert.equal(calls,0)
  assert.equal(await db(),before)
  inject=()=>{}
  assert.equal((await execute()).status,'checked')
  assert.notEqual(await db(),before)
  mode='check'
  inject=(r,d)=>{if(r==='customer') d.actual[1].external=0}
  await assert.rejects(execute,{resetCode:'AVAILABILITY'})
  inject=()=>{}
  assert.equal((await execute()).status,'checked')
  assert.equal(calls,1)
})
