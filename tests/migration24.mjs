// #78 · no host parameters. Every case gets a disposable local MariaDB.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {startLocal,connection} from '../dev/innodb/local.mjs'
import {preflight24,upgrade22,rollback22,verify22} from '../dev/innodb/upgrade22.mjs'
import {openPersistent} from '../dev/innodb/persistent.mjs'
import {catalog} from '../dev/lager/catalog.mjs'
import {withCurrentBom} from '../dev/lager/current-bom.mjs'
import {received} from '../dev/disposition/examples.mjs'
import clock from '../worker/review-clock.js'

const database='hb_dev18'
const owner=i=>String(i).padStart(64,'0')
const key=i=>'test/orders/'+owner(i)
const slug='mini-zirkus',hold='test/holds/'+slug
const rows=async(c,table='booking_objects')=>(await c.query('SELECT * FROM '+table+' ORDER BY 1,2'))[0]
const put=(c,k,value)=>c.execute('INSERT INTO booking_objects VALUES(?,?,?)',
  [k,Buffer.isBuffer(value)?value:JSON.stringify(value),randomUUID()])
const objectsOnly=async c=>assert.equal((await c.query('SHOW TABLES'))[0].length,1)
async function setup(t) {
  const instance=await startLocal(),{socket}=instance
  let c=await connection(socket)
  t.after(async()=>{c.destroy();await instance.close()})
  await c.query(readFileSync(new URL('../deploy/netcup/schema.sql',import.meta.url),'utf8'))
  // Six explicit, synthetic items only. No fallback to a sample warehouse.
  const stock=[]
  for(const [articleId,part,qty] of [['M','M-1',1],['bag','bag-M',1],['fan','fan-2',1],
    ['mat','mat-1',5],['vest','vest-1',2],['wind','wind-1',1]]) {
    const single=qty===1
    const add=(kind,values)=>stock.push({id:'dev-'+stock.length,articleId,kind,date:'2027-01-01',...values})
    add('article',{fields:{number:articleId,name:articleId,unit:'Stück',kind:'DEV',
      mode:single?'single':'bulk',inspection:{months:12}}})
    add('in',{part,qty,reason:'DEV',...single&&{inventory:'DEV-'+part}})
    add('inspect',{part:single?part:null,result:'pass'})
  }
  return {c,stock,socket,async restart(){
    await c.end()
    await instance.restart()
    c=await connection(socket)
    return c
  }}
}
async function mixed(c,stock) {
  const options={database,at:received,stock,clocks:{},conflicts:{},legacyPayments:{}}
  const entries=[],orders=[]
  for(let i=1;i<=7;i++) {
    const reference='TEST-'+randomUUID().toUpperCase(),date=new Date(Date.UTC(2027,4,10)+[0,0,28,35,42,35,42,42][i]*86400000).toISOString().slice(0,10)
    const s={slug,date,endDate:date,fulfilment:'pickup',extras:i===3?['safety-set-1']:[]}
    const v={surface:'rasen',timeSlot:'vormittag'}
    const o={reference,s,v,test:true,digest:owner(i),holdVersion:2,
      status:i<=3?'gebucht':i===4?'reserviert':i===5?'aufgehoben':'ausstehend'}
    if(i<=5) await put(c,'google-events/'+reference,Buffer.from('ab'+reference.slice(5).replaceAll('-','').toLowerCase()))
    if(i<=4) {
      entries.push({reference,date,endDate:date})
      const snapshot=clock.createClock(o,{preparationHours:2,handoverHour:10},received)
      clock.tickClock(snapshot,received)
      options.clocks[reference]={rule:'D4',confirmed:true,receivedAt:received,
        prepareAt:snapshot.prepareAt,extensions:0,clock:JSON.parse(JSON.stringify(snapshot))}
      if(i===4) {
        await put(c,'smtp/'+reference+'-eingang','zum Versand angenommen')
        await put(c,'test/routes/'+owner(i),{kind:'order'})
      }
      await put(c,'submission-lock/'+key(i),{})
    }
    if(i<=3||i===5) {
      const id='tr_A'+i
      Object.assign(o,{paymentDone:true,paymentMethod:'direct',payment:{id,status:i===5?'expired':'paid'}})
      await put(c,'test/checkout/'+owner(i),{id})
      if(i<=2) {
        delete o.holdVersion
        options.legacyPayments[reference]={source:'022f18d',owner:owner(i),id}
      } else await put(c,'test/attempt/'+reference,owner(i))
      await put(c,'test/mollie/'+id,owner(i))
      await put(c,'test/reconcile/'+id,{})
    }
    if(i===7) o.paymentMethod='direct'
    if(i>5) options.conflicts[reference]={direct:i===7,owner:owner(i),digest:o.digest,status:409,code:'availability'}
    await put(c,key(i),o)
    orders.push(JSON.parse(JSON.stringify(o)))
  }
  await put(c,hold,{version:2,entries})
  await put(c,'submission-lock/'+slug,{})
  await put(c,'terms/historical',Buffer.from([0,255,1]))
  return {options,orders,entries}
}

test('024 · mixed V2, one allocation per order, restart and reversible activation',async t=>{
  const f=await setup(t)
  let c=f.c
  const {options,orders}=await mixed(c,f.stock)
  const before=await rows(c)
  t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected transport'))
  const checked=await preflight24(c,options)
  assert.deepEqual(checked.issues,[])
  assert.equal(checked.cases.length,before.length)
  assert.deepEqual(checked.cases.filter(x=>['paid','reserved','expired','conflict'].includes(x.kind)).map(x=>x.kind),
    ['paid','paid','paid','reserved','expired','conflict','conflict'])
  await objectsOnly(c)
  assert.deepEqual(await rows(c),before)
  await assert.rejects(upgrade22(c,options),/Prüfstand/)
  const revised=options.stock.map(e=>e.kind==='in'&&e.articleId==='mat'?{...e,qty:6}:e)
  await assert.rejects(upgrade22(c,{...options,stock:revised,planHash:checked.planHash}),/Prüfstand/)
  await objectsOnly(c)
  options.planHash=checked.planHash
  const result=await upgrade22(c,options)
  assert.equal(result.fingerprint,checked.fingerprint)
  await assert.rejects(upgrade22(c,options),/Bereits aktiv/)
  c=await f.restart()
  await verify22(c)
  const service=await openPersistent({connect:()=>connection(f.socket),now:()=>received})
  try {
    const desk=service.desk({actor:'check',rights:['read']})
    const availability=await desk.run({action:'availability',slug})
    assert.deepEqual(availability.days,orders.slice(0,4).map(o=>o.s.date))
    for(const o of orders.slice(0,4)) {
      const view=await desk.run({action:'read',ref:o.reference})
      assert.equal(view.ok,true,JSON.stringify(view))
      assert.equal(view.order.status,'held')
      assert.equal(view.order.pendingPlan,true)
      assert.equal(view.order.conflict,false)
      assert.deepEqual(view.order.clock,o.review?.clock??options.clocks[o.reference].clock)
      assert.equal(view.order.bom.version,3)
      assert.equal(withCurrentBom(catalog).models.find(m=>m.id==='M'&&m.version===3).offers.S1,1)
      const set=o.s.extras.length>0
      assert.deepEqual(view.order.bom.offers,set?['S1']:[])
      assert.equal(view.order.lines.length,set?6:3)
      for(const [id,n] of [['M',1],['mat',set?5:0],['bag',1],['fan',1],['vest',set?2:0],['wind',set?1:0]])
        assert.equal(view.order.lines.filter(l=>l.id===id).reduce((a,l)=>a+l.held,0),n)
    }
  } finally {await service.close()}
  for(const name of ['dis_orders','business','local_calendar','dis_keys','dis_log'])
    assert.equal((await rows(c,name)).length,4)
  for(const name of ['local_mail','local_reminders','web_receipts']) assert.deepEqual(await rows(c,name),[])
  const events=await rows(c,'events')
  assert.equal(events.length,f.stock.length)
  const down={...options,...result}
  await rollback22(c,down)
  await assert.rejects(verify22(c),/nicht aktiviert/)
  await upgrade22(c,options)
  assert.deepEqual(await rows(c,'events'),events)
  assert.equal((await rows(c,'dis_orders')).length,4)
  assert.deepEqual(await rows(c),before)
  assert.equal(fetch.mock.callCount(),0)
  await c.query("UPDATE events SET actor='changed' WHERE seq=1")
  await assert.rejects(rollback22(c,down),/Bestandsänderungen/)
  await verify22(c)
})

test('024 · rejected preflight never executes target DDL, even with multiple blockers',async t=>{
  const {c,stock}=await setup(t)
  const {options,orders,entries}=await mixed(c,stock)
  const old=await rows(c)
  const writes=[]
  for(const method of ['query','execute']) {
    const original=c[method].bind(c)
    t.mock.method(c,method,(sql,...args)=>{
      if(!/^(SELECT|DO 0|SHOW)/i.test(sql.trim())) writes.push(sql)
      return original(sql,...args)
    })
  }
  for(const change of [{stock:[]},{stock:stock.map(e=>e.kind==='in'&&e.articleId==='mat'?{...e,qty:4}:e)},
    {clocks:{}},{legacyPayments:{}},{conflicts:{}},{at:undefined}]) {
    const args={...options,...change}
    const report=await preflight24(c,args)
    assert.equal(report.ok,false)
    if(change.conflicts) assert.equal(report.issues.length,2)
    await assert.rejects(upgrade22(c,args),/Altbestand/)
  }
  assert.deepEqual(writes,[])
  const valid=await preflight24(c,options)
  assert.equal(valid.ok,true)
  assert.deepEqual(writes,[])
  assert.deepEqual(await rows(c),old)
  t.mock.restoreAll()
  for(const [k,value] of [
    [hold,{version:2,entries:entries.slice(1)}],
    [hold,{version:2,entries:[...entries,entries[0]]}],
    [hold,{version:2,entries:[{...entries[0],endDate:'2027-06-13'},...entries.slice(1)]}],
    [key(1),{...orders[0],paymentDone:false}],
    [key(7),{...orders[6],paymentMethod:undefined}],
    [key(6),{...orders[5],s:orders[0].s,holdVersion:1}],
    ['test/mollie/tr_A1',owner(2)],['test/attempt/'+orders[2].reference,owner(1)],
    ['test/reconcile/tr_A1',{until:received}],
    ['test/routes/'+owner(4),{kind:'inquiry'}],
    ['smtp/'+orders[3].reference+'-eingang','Versand ausstehend'],
    [key(4),{...orders[3],review:{...orders[3].review,phase:'approved',expiresAt:received-1}}],
    [key(4),{...orders[3],reference:orders[0].reference}],
    [key(4),{...orders[3],s:{...orders[3].s,slug:'partyburg'}}],
    [key(5),{...orders[4],releasePending:true}],
    ['google-events/'+orders[0].reference,Buffer.from('wrong')],
    ['submission-lock/'+slug,{until:1}],['submission-lock/'+key(1),{token:'old'}]
  ]) {
    const previous=old.find(r=>r.object_key.toString()===k)
    const update=b=>c.execute('UPDATE booking_objects SET body=? WHERE object_key=?',[b,k])
    await update(Buffer.isBuffer(value)?value:JSON.stringify(value))
    await assert.rejects(upgrade22(c,options),/Altbestand/)
    await update(previous.body)
  }
  await put(c,'submission-lock/partyburg',{})
  await put(c,'submission-lock/other',{})
  await put(c,'submission-lock/'+key(8),{})
  await put(c,'test/calendar-conflicts/'+slug,[{date:entries[0].date}])
  await put(c,'test/mystery',{})
  await put(c,'test/checkout/'+owner(9),{id:'tr_Z'})
  assert.equal((await preflight24(c,options)).issues.length,6)
  await assert.rejects(upgrade22(c,options),/Altbestand/)
  await objectsOnly(c)
})

test('024 · partial schema and interrupted write stay closed, restart without duplicate effects',async t=>{
  const f=await setup(t)
  let c=f.c
  const {options}=await mixed(c,f.stock)
  options.planHash=(await preflight24(c,options)).planHash
  const before=await rows(c)
  for(const [method,match] of [['query',/CREATE TABLE IF NOT EXISTS dis_orders/],['execute',/INSERT INTO business/]]) {
    const original=c[method].bind(c)
    t.mock.method(c,method,(sql,...args)=>{
      if(match.test(sql)) throw Error('cut')
      return original(sql,...args)
    })
    await assert.rejects(upgrade22(c,options),/cut/)
    c=await f.restart()
    assert.deepEqual(await rows(c),before)
    assert.deepEqual(await rows(c,'events'),[])
    assert.deepEqual(await rows(c,'hb_gate'),[])
    await assert.rejects(verify22(c))
  }
  const up=await upgrade22(c,options)
  assert.deepEqual(await rows(c),before)
  await c.execute('UPDATE booking_objects SET etag=? WHERE object_key=?',[randomUUID(),key(1)])
  await assert.rejects(rollback22(c,{...options,...up}),/Buchungsänderungen/)
  await verify22(c)
})

test('024 · empty bucket and explicit stock, stale preflight rejected before DDL',async t=>{
  const {c,stock}=await setup(t)
  const options={database,stock,at:received}
  const checked=await preflight24(c,{database})
  assert.equal(checked.rows,0)
  assert.equal(checked.ok,true)
  const initial=await preflight24(c,options)
  assert.equal(initial.ok,true)
  await put(c,'terms/added','change')
  await assert.rejects(upgrade22(c,{...options,planHash:initial.planHash}),/Prüfstand/)
  await objectsOnly(c)
  const {planHash}=await preflight24(c,options)
  await upgrade22(c,{...options,planHash})
  assert.equal((await rows(c,'events')).length,stock.length)
  assert.deepEqual(await rows(c,'dis_orders'),[])
})

test('024 · changed source during additive DDL prevents the next table and activation',async t=>{
  const {c,socket}=await setup(t)
  const other=await connection(socket)
  t.after(()=>other.destroy())
  const execute=c.query.bind(c)
  let ddl=0
  t.mock.method(c,'query',async(sql,...args)=>{
    const result=await execute(sql,...args)
    if(sql.includes('CREATE TABLE IF NOT EXISTS')&&++ddl===1)
      await put(other,'submission-lock/unknown',{})
    return result
  })
  await assert.rejects(upgrade22(c,{database}),/Altbestand geändert/)
  assert.equal(ddl,1)
  assert.deepEqual(await rows(c,'hb_gate'),[])
  await assert.rejects(upgrade22(c,{database}),/Altbestand/)
  assert.equal(ddl,1)
})

test('024 · unconfirmed legacy reservation clock blocks migration without releasing its claim',async t=>{
  const {c,stock}=await setup(t)
  const {options,orders}=await mixed(c,stock)
  const before=await rows(c)
  const ref=orders[3].reference
  const proof=options.clocks[ref]
  for(const entry of [undefined,{...proof,confirmed:false},{...proof,rule:'other'},
    {...proof,prepareAt:0},{...proof,extensions:1},{...proof,receivedAt:received-1}]) {
    const args={...options,clocks:{...options.clocks,[ref]:entry}}
    const r=await preflight24(c,args)
    assert.equal(r.issues.length,1)
    assert.match(r.issues[0].reason,/Frist ungeklärt/)
    assert.equal(before[r.issues[0].row-1].object_key.toString(),key(4))
    await assert.rejects(upgrade22(c,args),/Frist ungeklärt/)
    await objectsOnly(c)
    assert.deepEqual(await rows(c),before)
  }
  const changed={...options,at:proof.clock.dueAt}
  await assert.rejects(upgrade22(c,changed),/Fristfortschreibung/)
  await objectsOnly(c)
  assert.deepEqual(await rows(c),before)
})
