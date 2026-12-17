// Additional isolated Linux run: node tests/pk04-innodb.mjs <package> [MariaDB base directory]
// Always create our own server. Never accept connection details for an existing database.
import assert from 'node:assert/strict'
import {legacySite} from './legacy20.mjs'
import { execFileSync, fork, spawn } from 'node:child_process'
import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const root = resolve(process.argv[2])
const require = createRequire(resolve(root, 'app.js'))
const mysql = require('mysql2/promise')
const origin = 'https://test.invalid'

async function runWorker() {
  const [{connection, privateKey, actor}] = await once(process, 'message')
  const pool = mysql.createPool(connection)
  const store = require('./storage.cjs').bookingStore(pool)
  // Stop after the real SELECT, before either process can attempt the CAS.
  // Never synthesize rows or modify the result returned by the adapter.
  const read = store.get.bind(store)
  let parallel
  store.get = async key => {
    const row = await read(key)
    if (parallel === 'decision' ? key.startsWith('submission-lock/test/orders/') :
        parallel && key === 'test/holds/mini-zirkus') {
      parallel = false
      process.send({etag:row?.etag ?? null})
      const [release] = await once(process,'message')
      assert.equal(release,'continue')
    }
    return row
  }
  const counts = {events:0, checkouts:0, mails:0}
  require('nodemailer').createTransport = () => ({
    sendMail: async () => { counts.mails++ }
  })
  const env = {
    BUCKET:store, GOOGLE_TEST_CALENDAR_ID:'synthetic-only@group.calendar.google.com',
    GOOGLE_CALENDAR_SERVICE_ACCOUNT:JSON.stringify({client_email:'test@example.invalid',private_key:privateKey}),
    ORDER_RECIPIENT:'team@example.invalid', MOLLIE_TEST_KEY:'test_dummy',
    sendBookingMail:require('./mailer.cjs').createBookingMailer({SMTP_USER:'mail@example.invalid'},store)
  }
  const key=randomUUID()
  const reviewEnv={...env,PUBLIC_ORIGIN:origin,reviewCalendar:async()=>{},REVIEW:{
    clock:{preparationHours:8,handoverHour:8}, linkHours:24,
    people:[{id:actor,hash:createHash('sha256').update(key).digest('hex'),rights:['list','approve','reject']}]
  }}
  let event,deleted
  globalThis.fetch = async (target,init={}) => {
    const url = new URL(target)
    if (url.hostname === 'oauth2.googleapis.com') return Response.json({access_token:'dummy',expires_in:3600})
    if (url.hostname === 'www.googleapis.com' && url.pathname.endsWith('/events')) {
      if (init.method !== 'POST') return Response.json({accessRole:'writer',items:[]}) // always stale
      counts.events++
      event={...JSON.parse(init.body),etag:'v1'}
      return Response.json(event)
    }
    if (url.hostname==='www.googleapis.com' && event && url.pathname.endsWith('/events/'+event.id)) {
      if (init.method==='DELETE' && init.headers['If-Match']===event.etag) {
        deleted++
        event=null
        return new Response(null,{status:204})
      }
      if (!init.method || init.method==='GET') return Response.json(event)
    }
    if (url.href === 'https://api.mollie.com/v2/payments' && init.method === 'POST') {
      counts.checkouts++
      const id = 'tr_' + randomUUID().replaceAll('-','').slice(0,10)
      return Response.json({...JSON.parse(init.body),mode:'test',id,status:'open',_links:{checkout:{href:origin+'/checkout'}}})
    }
    throw Error('Unexpected HTTP operation')
  }
  const {default:site} = await import(resolve(root,'booking-site.mjs'))
  await pool.query('SELECT 1')
  process.send('ready')
  for (;;) {
    const [message] = await once(process,'message')
    if (!message) break
    parallel = message.parallel
    const {order,decision,review}=message
    event=message.event
    deleted=0
    counts.events = counts.checkouts = counts.mails = 0
    const handler=message.legacy?await legacySite():site
    const response = await handler.fetch(new Request(origin+(decision?'/api/review':'/api/bestellen'),{
      method:'POST',headers:{Origin:origin,...(decision?{'X-Review-Key':key,'Content-Type':'application/json'}:{})},
      body:JSON.stringify(decision || order)
    }),review || decision ? reviewEnv : env)
    const result={status:response.status,...counts}
    if (decision) result.deleted=deleted
    if (decision?.action==='list') result.items=(await response.json()).items
    if (review) result.event=event
    process.send(result)
  }
  await pool.end()
}

function order(date,paymentMethod) {
  const values={otherDelivery:false,venueStreet:'',venuePostal:'',venueCity:'',business:false,company:'',
    addressPostal:'85778',firstName:'Test',lastName:'Test',recipient:'',billingEmail:'',billingPhone:'',
    otherRecipient:false,separateBilling:false,deliveryStreet:'Test 1',deliveryCity:'Test',
    email:'test@example.invalid',phone:'00000000',street:'',postalCode:'',city:'',timeSlot:'vormittag',
    surface:'rasen',notes:'',termsAccepted:true,privacyAccepted:true}
  return {key:randomUUID(),selection:{slug:'mini-zirkus',fulfilment:'pickup',date,endDate:date,extras:[]},
    values,totalCents:16900,paymentMethod}
}

async function submit(child,msg) {
  const reply=once(child,'message',{signal:AbortSignal.timeout(20000)})
  child.send(msg)
  return (await reply)[0]
}

// Force both decision handlers past the same real lease SELECT. The first
// two rounds also cover both possible winners with a delayed competing CAS.
async function decisions(db,children,restart) {
  const safety=Boolean(restart)
  const store=require('./storage.cjs').bookingStore(db)
  for (let round=0;round<6;round++) {
    const date=new Date(Date.now()+((safety?70:60)+round)*86400000).toISOString().slice(0,10)
    const booking=order(date,'reserve')
    if(safety) booking.values.surface='hartflaeche'
    const {event,...receipt}=await submit(children[0],{review:true,order:booking,legacy:safety})
    assert.deepEqual(receipt,{status:200,events:1,checkouts:0,mails:2})
    const reference=event.extendedProperties.private.reservation
    assert.ok(reference)
    const quiet={events:0,checkouts:0,mails:0,deleted:0}
    const actions=safety && round>=4 ? ['approve','approve'] : ['approve','reject']
    const commands=actions.map(action=>({event,decision:{action,reference}}))
    const list=async()=>{
      const {items}=await submit(children[0],{event,decision:{action:'list'}})
      return items.find(item=>item.reference===reference)
    }
    if(safety) {
      // An old approval request without evidence may neither invite nor release.
      assert.deepEqual(await submit(children[0],commands[0]),{status:409,...quiet})
      const item=await list()
      assert.equal(item.safety.required,true)
      assert.equal(item.safety.confirmed,false)
      assert.ok(item.safety.selection)
      for(const {decision} of commands) if(decision.action==='approve') {
        Object.assign(decision,{safetyConfirmed:true,selection:item.safety.selection,revision:item.revision})
      }
    }
    const snapshots=await Promise.all(children.map((child,i)=>
      submit(child,{...commands[i],parallel:'decision'})))
    assert.equal(typeof snapshots[0].etag,'string',JSON.stringify(snapshots))
    assert.deepEqual(snapshots[0],snapshots[1])
    const results=[]
    if (round<2) {
      results[round]=await submit(children[round],'continue')
      results[1-round]=await submit(children[1-round],'continue')
    } else {
      results.push(...await Promise.all(children.map(child=>submit(child,'continue'))))
    }
    // The old hold still serializes competing decisions. Even with a
    // valid historical safety proof, approval cannot create a new link.
    const winner=results.findIndex(r=>r.status!==503)
    assert.notEqual(winner,-1,JSON.stringify(results))
    if (round<2) assert.equal(winner,round)
    const rejected=actions[winner]==='reject'
    const denied=safety && !rejected
    assert.deepEqual(results[winner],denied?{status:409,...quiet}:
      {status:200,events:0,checkouts:0,mails:1,deleted:Number(rejected)})
    assert.deepEqual(results[1-winner],{status:503,...quiet})
    if(safety && round===5) {
      children=await restart()
      assert.deepEqual(await submit(children[winner],commands[winner]),{status:409,...quiet})
    }
    if(!denied || actions[1-winner]==='approve')
      assert.deepEqual(await submit(children[1-winner],commands[1-winner]),{status:409,...quiet})
    const rows=(await store.reviews()).filter(r=>r.order.reference===reference)
    assert.equal(rows.length,1)
    const {review,status}=rows[0].order
    assert.deepEqual(review.history.map(h=>h.action),denied?[]:[commands[winner].decision.action])
    assert.equal(review.phase,denied?'pending':rejected?'rejected':'approved')
    assert.equal(status,rejected?'aufgehoben':'reserviert')
    assert.equal(Boolean(review.tokenHash),!rejected && !denied)
    const holds=JSON.parse(await (await store.get('test/holds/mini-zirkus')).text())
    assert.equal(holds.entries.filter(e=>e.reference===reference).length,rejected?0:1)
    if(safety && !rejected) {
      const item=await list()
      assert.equal(item.safety.confirmed,false)
      assert.ok(!item.actions.includes('approve'))
      assert.equal(item.safety.selection,commands[winner].decision.selection)
      if(actions[1-winner]==='reject') {
        assert.deepEqual(await submit(children[1-winner],commands[1-winner]),
          {status:200,events:0,checkouts:0,mails:1,deleted:1})
        const after=await (await store.get('test/holds/mini-zirkus')).json()
        assert.ok(!after.entries.some(e=>e.reference===reference))
      }
    }
  }
  if(safety) console.log('A04-07 legacy hold: ordered CAS 2/2, concurrent CAS 2/2, simultaneous approvals blocked 2/2')
  else console.log('TC-005/006 approve vs reject: ordered CAS 2/2, concurrent CAS 4/4')
}

async function exercise(db,connection) {
  const privateKey = generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'})
  const workers = new Set()
  async function start(actor='reviewer-0') {
    const child=fork(import.meta.filename,[root])
    workers.add(child)
    assert.equal(await submit(child,{connection,privateKey,actor}),'ready')
    return child
  }
  const rejected={status:409,events:0,checkouts:0,mails:0}
  try {
    const children=await Promise.all([start(),start()])
    const dates=[]
    for (const a of ['request','direct']) for (const b of ['request','direct']) {
      for (let round=0;round<5;round++) {
        const date=new Date(Date.now()+(30+dates.length)*86400000).toISOString().slice(0,10)
        dates.push(date)
        const methods=[a,b]
        const snapshots=await Promise.all(children.map((child,i)=>
          submit(child,{parallel:true,order:order(date,methods[i])})))
        assert.deepEqual(snapshots[0],snapshots[1])
        if (dates.length === 1) assert.equal(snapshots[0].etag,null)
        else assert.equal(typeof snapshots[0].etag,'string')
        const results=await Promise.all(children.map(child=>submit(child,'continue')))
        const winner=results.findIndex(r=>r.status===200)
        assert.notEqual(winner,-1,JSON.stringify(results))
        const direct=methods[winner]==='direct'
        assert.deepEqual(results[winner],{status:200,events:1,checkouts:direct?1:0,mails:direct?0:2})
        assert.deepEqual(results[1-winner],rejected)
      }
      console.log('PK04-R01',a,b,'5/5')
    }
    const [rows]=await db.execute("SELECT body FROM booking_objects WHERE object_key LIKE 'test/orders/%'")
    const saved=rows.map(r=>JSON.parse(r.body)).filter(o=>o.status==='reserviert')
    assert.deepEqual(saved.map(o=>o.s.date).sort(),dates)
    const stop=group=>Promise.all(group.map(child=>{
      const done=once(child,'exit')
      child.send(null)
      return done
    }))
    await stop(children)
    const fresh=await start()
    for (const date of dates) for (const method of ['request','direct']) {
      assert.deepEqual(await submit(fresh,{order:order(date,method)}),rejected)
    }
    console.log('PK04-R04 process restart 40/40')
    const reviewers=[fresh,await start('reviewer-1')]
    await decisions(db,reviewers)
    await decisions(db,reviewers,async()=>{
      await stop(reviewers)
      return Promise.all([start(),start('reviewer-1')])
    })
  } finally {
    for (const child of workers) if (child.exitCode===null) child.kill()
  }
}

async function main() {
  const base=resolve(process.argv[3] || '/usr')
  const dir=mkdtempSync(resolve(tmpdir(),'pk04-'))
  const host='127.0.0.1'
  const probe=createServer().listen(0,host)
  await once(probe,'listening')
  const connection={host,port:probe.address().port,user:'pk04',password:randomUUID(),database:'pk04'}
  probe.close()
  await once(probe,'close')
  const args=['--no-defaults','--basedir='+base,'--tmpdir='+dir,'--datadir='+dir+'/data']
  let server,done,db
  try {
    execFileSync(base+'/bin/mariadb-install-db',[...args,'--skip-test-db','--auth-root-authentication-method=socket'])
    writeFileSync(dir+'/init.sql',[
      'CREATE DATABASE pk04;',
      "CREATE USER 'pk04'@'127.0.0.1' IDENTIFIED BY '"+connection.password+"';",
      "GRANT ALL ON pk04.* TO 'pk04'@'127.0.0.1';"
    ].join('\n'),{mode:0o600})
    server=spawn(base+'/sbin/mariadbd',[...args,'--socket=','--bind-address='+host,
      '--port='+connection.port,'--skip-name-resolve','--init-file='+dir+'/init.sql',
      '--pid-file='+dir+'/server.pid',
      '--log-error='+dir+'/server.log','--innodb-buffer-pool-size=32M'])
    done=once(server,'exit')
    for (let attempt=0;;attempt++) {
      try { db=await mysql.createConnection(connection); break }
      catch (err) {
        if (attempt>=100 || server.exitCode!==null) throw err
        await sleep(100)
      }
    }
    await db.query(readFileSync(root+'/schema.sql','utf8'))
    const [[info]]=await db.query("SELECT VERSION() AS version, ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA='pk04' AND TABLE_NAME='booking_objects'")
    assert.equal(info.engine,'InnoDB')
    console.log(process.version,info)
    await exercise(db,connection)
  } finally {
    await db?.end()
    server?.kill()
    await done
    rmSync(dir,{recursive:true,force:true})
  }
}

if (process.send) await runWorker()
else await main()
