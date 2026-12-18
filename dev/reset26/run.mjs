// Offline only. The local operator supplies independent pins, an authenticated
// connection, maintenance evidence and a narrow, conditional calendar port.
import {createHmac,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {dirname,resolve} from 'node:path'
import {readFileSync,existsSync,lstatSync,realpathSync,openSync,closeSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {hash,check,analyze,confirmed} from './graph.mjs'
import {inspect,project,apply} from './database.mjs'

const liveHash='f80b32bcf3578a8cbb54f7b1965a8f77aeb693f7dbc273b8274d0e90934e088e'
const software=hash(['run','database','graph'].map(name=>hash(readFileSync(new URL('./'+name+'.mjs',import.meta.url),'utf8'))))
const nonempty=x=>typeof x==='string'&&x.trim().length>0
const sign=(key,x)=>createHmac('sha256',key).update(JSON.stringify(x)).digest('hex')
const ordered=events=>[...events].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
function privatePath(path,folder=false) {
  const stat=lstatSync(path)
  check(process.getuid()===stat.uid&&(stat.mode&0o077)===0&&realpathSync(path)===resolve(path)&&
    (folder?stat.isDirectory():stat.isFile()&&stat.nlink===1),'PRIVATE_PATH')
}

// Separate from both schemas. Each durable append is authenticated and bound
// to the preceding checkpoint. Never log customer payloads or credentials.
function journal(path,key,create) {
  privatePath(dirname(path),true)
  if(create) {
    try {closeSync(openSync(path,'wx',0o600))} catch(e) {if(e.code!=='EEXIST') throw e}
  }
  privatePath(path)
  const db=new DatabaseSync(path,{readOnly:!create})
  try {
    if(create) db.exec('PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS steps(n INTEGER PRIMARY KEY, entry BLOB NOT NULL)')
    let last='HB026',state
    for(const {entry} of db.prepare('SELECT entry FROM steps ORDER BY n').all()) {
      const buf=Buffer.from(entry)
      const cipher=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12))
      cipher.setAAD(Buffer.from(last))
      cipher.setAuthTag(buf.subarray(12,28))
      state=JSON.parse(Buffer.concat([cipher.update(buf.subarray(28)),cipher.final()]))
      last=hash(buf)
    }
    return {state,close:()=>db.close(),append(step) {
      const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce)
      cipher.setAAD(Buffer.from(last))
      const bytes=Buffer.concat([cipher.update(JSON.stringify({...step,at:new Date().toISOString()})),cipher.final()])
      const entry=Buffer.concat([nonce,cipher.getAuthTag(),bytes])
      db.prepare('INSERT INTO steps(entry) VALUES(?)').run(entry)
      last=hash(entry)
    }}
  } catch(e) {db.close();throw e}
}

async function attest(p,c,writing) {
  const {pins}=p
  check(process.env.BOOKING_LIVE===undefined&&pins.environment==='TEST'&&nonempty(pins.revision)&&
    nonempty(pins.server)&&nonempty(pins.database)&&nonempty(pins.creator)&&
    nonempty(pins.installation)&&nonempty(pins.calendar)&&/^[a-z0-9_-]+@[a-z0-9.-]+$/i.test(pins.calendar)&&nonempty(pins.rental)&&
    pins.calendar.toLowerCase()!==pins.rental.toLowerCase()&&hash(pins.calendar.toLowerCase())!==liveHash&&
    Buffer.isBuffer(p.key)&&p.key.length===32,'TARGET')
  const observed=await p.control()
  check(observed.test===true&&observed.live===false&&observed.paymentMode==='test'&&
    observed.environment==='TEST'&&observed.metadataComplete===true&&observed.calendarRole==='writer'&&
    ['installation','revision','database','calendar','creator','schema','server'].every(k=>observed[k]===pins[k]),'ATTESTATION')
  if(writing) check(observed.writersPaused===true&&observed.jobsPaused===true&&observed.jobs===0&&
    observed.callbacks===0&&observed.remindersReconciled===true&&observed.replayBlocked===true&&observed.pendingDeliveries===0&&observed.inFlight===0,'PAUSE')
  if(c) {
    const [[s]]=await c.query('SELECT DATABASE() AS db,@@hostname AS host,@@skip_networking AS isolated,@@datadir AS folder')
    check(s.db===pins.database&&s.host===pins.server,'DATABASE')
    if(pins.socket) {
      const cfg=c.connection.config
      privatePath(dirname(pins.socket),true)
      const isolated=Number(s.isolated)===1?cfg.socketPath===pins.socket:
        pins.socket.endsWith('/loopback')&&cfg.host==='127.0.0.1'&&!cfg.socketPath&&
        cfg.port===Number(readFileSync(pins.socket,'utf8'))
      check(s.db==='hb_dev18'&&isolated&&realpathSync(s.folder)===resolve(dirname(pins.socket),'data'),'ISOLATION')
    }
    else {
      const [[tls]]=await c.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
      const config=c.connection.config
      check(nonempty(tls?.Value)&&config.host===pins.host&&nonempty(pins.host)&&
        config.ssl?.rejectUnauthorized===true&&config.ssl.verifyIdentity===true,'TLS')
    }
  }
}

async function snapshot(p) {
  const calendar=p.pins.calendar
  const page=await p.calendar.snapshot(calendar)
  check(page.calendar===calendar&&page.complete===true&&Array.isArray(page.events)&&
    Array.isArray(page.gone)&&page.gone.every(nonempty)&&
    page.events.every(e=>nonempty(e.id)&&e.calendar===calendar&&!page.gone.includes(e.id)),'CALENDAR')
  const cancellations=page.cancellations??[]
  check(Array.isArray(cancellations)&&cancellations.length===page.gone.length&&
    new Set(page.gone).size===page.gone.length&&page.gone.every(id=>
      cancellations.some(row=>confirmed(row,calendar,id))),'DELETION_PROOF')
  return {events:ordered(page.events),gone:[...page.gone].sort(),cancellations}
}

const options=(p,s)=>({...p.scope,creator:p.pins.creator,calendar:p.pins.calendar,gone:s.gone,cancellations:s.cancellations})
const identity=p=>sign(p.key,[p.pins,p.scope])
function plan(p,db,s) {
  const result=project(db,s.events,options(p,s))
  const {after,rest,changes,tasks,groups,remaining,releases}=result
  for(const t of tasks) {
    const event=s.events.find(e=>e.id===t.id)
    for(let d=event.start.date;d<event.end.date;d=new Date(Date.parse(d)+86400000).toISOString().slice(0,10))
      check(p.scope.expected?.some(e=>e.date===d&&event.summary.startsWith(
      '['+({'mini-zirkus':'MINI',partyburg:'PARTY','clown-standard':'CLOWN'})[e.slug]+'] ')),'COVERAGE')
  }
  const effects=changes.map(({name,row,body,etag})=>({name,key:hash(row),body,etag}))
  const data={version:1,software,identity:identity(p),before:hash(db),after:hash(after),
    calendarBefore:hash({events:s.events,gone:s.gone}),kept:hash(rest),gone:s.gone,tasks,effects,remaining,releases,groups}
  const fingerprint=sign(p.key,data)
  return {...data,fingerprint}
}

function view(p,a,status) {
  return {status,version:a.version,schema:p.pins.schema,fingerprint:a.fingerprint,
    stand:a.identity,software,groups:a.groups,selected:p.scope.refs.length,remaining:a.remaining,releases:a.releases,
    calendar:a.tasks.length,rows:a.effects.length,
    references:p.scope.refs.map(ref=>sign(p.key,ref).slice(0,20))}
}

function matchCalendar(a,s,completed,intent) {
  const byId=new Map(s.events.map(e=>[e.id,e]))
  const ids=new Set(a.tasks.map(t=>t.id))
  check(hash(s.events.filter(e=>!ids.has(e.id)))===a.kept,'CALENDAR_DRIFT')
  const gone=[]
  for(const t of a.tasks) {
    const event=byId.get(t.id)
    if(event) check(!completed.includes(t.id)&&hash(event)===t.proof,'EVENT_DRIFT')
    else {
      check((completed.includes(t.id)||intent===t.id)&&s.gone.includes(t.id),'UNCONFIRMED')
      gone.push(t.id)
    }
  }
  check(hash([...a.gone,...gone].sort())===hash(s.gone),'TOMBSTONES')
  return gone
}

async function finalCheck(p,c,a) {
  await attest(p,c,true)
  const db=await inspect(c,p.pins.schema,true),s=await snapshot(p)
  check(hash(db)===a.after&&hash(s.events)===a.kept,'FINAL_STATE')
  matchCalendar(a,s,a.tasks.map(t=>t.id))
  const graph=analyze(db,s.events,options(p,s))
  check(graph.orders.size===a.remaining&&p.scope.refs.every(ref=>!graph.orders.has(ref)),'FINAL_LINKS')
  // An independent read of customer visibility, including protected blocks.
  const actual=await p.availability(c)
  check(Array.isArray(p.scope.expected)&&p.scope.expected.length&&
    p.scope.expected.every(e=>typeof e.available==='boolean'&&nonempty(e.slug)&&nonempty(e.date))&&
    hash(actual)===hash(p.scope.expected),'AVAILABILITY')
}

async function transact(p,c,mode,approval) {
  const preview=mode==='preview'
  await attest(p,c,!preview)
  const [[state]]=await c.query('SELECT @@autocommit AS ac')
  const [status]=await c.query('DO 0')
  check(Number(state.ac)===1&&!(status.serverStatus&1),'SESSION')
  if(!preview) {
    check(typeof p.path==='string'&&nonempty(p.path),'PRIVATE_PATH')
    for(const prefix of ['hb22:','hb26:']) {
      const [[r]]=await c.execute('SELECT GET_LOCK(?,0) AS ok',[prefix+hash(p.pins.database).slice(0,40)])
      check(Number(r.ok)===1,'BUSY')
    }
  }
  let log
  try {
    await c.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE')
    await c.query(preview?'START TRANSACTION READ ONLY':'START TRANSACTION')
    const db=await inspect(c,p.pins.schema,!preview),s=await snapshot(p)
    if(preview) return view(p,plan(p,db,s),'preview')
    check(nonempty(approval),'APPROVAL')
    if(mode!=='execute') check(existsSync(p.path),'RUN')
    if(mode==='execute'&&!existsSync(p.path)) {
      const proposed=plan(p,db,s)
      check(proposed.fingerprint===approval,'STALE_PLAN')
      check(proposed.effects.length>0,'EMPTY')
      check(Array.isArray(p.scope.expected)&&p.scope.expected.length&&typeof p.availability==='function'&&
        p.scope.expected.every(e=>typeof e.available==='boolean'&&nonempty(e.slug)&&nonempty(e.date)),'EXPECTED')
      const proof=await p.recovery()
      check(proof.database===proposed.before&&proof.calendar===proposed.calendarBefore&&
        proof.identity===proposed.identity&&proof.restored===true&&proof.calendarTested===true&&
        nonempty(proof.run),'RECOVERY')
      log=journal(p.path,p.key,true)
      check(!log.state,'EXISTING_RUN')
      log.append({plan:proposed,stage:'prepared',completed:[],proof:hash(proof)})
      log.state={plan:proposed,stage:'prepared',completed:[],proof:hash(proof)}
    } else log=journal(p.path,p.key,mode==='resume')
    const entry=log.state
    check(entry&&entry.plan.software===software&&entry.plan.fingerprint===approval&&entry.plan.identity===identity(p),'RUN')
    const a=entry.plan
    let completed=entry.completed
    const save=(stage,intent)=>log.append({plan:a,stage,completed,intent,proof:entry.proof})
    if(hash(db)===a.after) {
      check(['committing','checked'].includes(entry.stage),'UNEXPECTED_COMMIT')
      await finalCheck(p,c,a)
      if(mode==='resume'&&entry.stage!=='checked') save('checked')
      return view(p,a,entry.stage==='checked'||mode==='resume'?'checked':'resume-required')
    }
    check((mode==='resume'||entry.stage==='prepared')&&mode!=='check'&&entry.stage!=='checked'&&hash(db)===a.before,'DB_DRIFT')
    check(hash(await p.recovery())===entry.proof,'RECOVERY_CHANGED')
    completed=matchCalendar(a,s,completed,entry.intent)
    for(const t of a.tasks) {
      if(completed.includes(t.id)) continue
      await attest(p,c,true)
      matchCalendar(a,await snapshot(p),completed)
      await attest(p,c,true)
      save('calendar',t.id)
      await p.calendar.remove(p.pins.calendar,t.id,{ifMatch:t.etag,sendUpdates:'none'})
      completed=matchCalendar(a,await snapshot(p),completed,t.id)
      check(completed.includes(t.id),'UNCONFIRMED')
      save('confirmed')
    }
    await attest(p,c,true)
    matchCalendar(a,await snapshot(p),completed)
    await attest(p,c,true)
    const changes=a.effects.map(({name,key,body,etag})=>{
      const row=db[name].find(r=>hash(r)===key)
      check(row,'ROW')
      return {name,row,body,etag}
    })
    await apply(c,changes)
    await finalCheckBeforeCommit(p,c,a,completed)
    save('committing')
    await c.commit()
    await c.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE')
    await c.beginTransaction()
    await finalCheck(p,c,a)
    save('checked')
    return view(p,a,'checked')
  } finally {log?.close();await c.rollback().catch(()=>{})}
}

async function finalCheckBeforeCommit(p,c,a,completed) {
  await attest(p,c,true)
  const current=await inspect(c,p.pins.schema,true),s=await snapshot(p)
  check(hash(current)===a.after&&hash(s.events)===a.kept,'BEFORE_COMMIT')
  matchCalendar(a,s,completed)
  analyze(current,s.events,options(p,s))
}

export async function run(p,mode='preview',approval) {
  check(['preview','execute','resume','check'].includes(mode),'MODE')
  await attest(p,null,mode!=='preview')
  const c=await p.connect()
  try {return await transact(p,c,mode,approval)}
  finally {c.destroy()} // also releases the session lock, even on lost commit acknowledgement
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  try {
    const file=process.env.HB_RESET_PROFILE
    privatePath(dirname(file),true)
    privatePath(file)
    const {default:profile}=await import(pathToFileURL(file))
    check(process.argv.length<=4,'ARGS')
    console.log(JSON.stringify(await run(profile,process.argv[2],process.argv[3])))
  } catch(e) {
    console.error('STOP',/^[A-Z_]+$/.test(e.resetCode)?e.resetCode:'UNVERIFIED')
    process.exitCode=1
  }
}
