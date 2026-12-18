import {randomUUID,verify,createHmac} from 'node:crypto'
import {run} from '../reset26/run.mjs'
import {inspect} from '../reset26/database.mjs'
import {hash,check,confirmed} from '../reset26/graph.mjs'

const roles=['identity','permit','pause','calendar','ownership','restore','customer']
const present=x=>typeof x==='string'&&x.trim().length>0
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const copy=x=>JSON.parse(JSON.stringify(x))
const equal=(a,b)=>hash([a])===hash([b])
const empty=x=>Array.isArray(x)&&x.length===0
const unique=a=>new Set(a).size===a.length
const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0

// Only the nonce and the requested observation go to a provider. No expected answers.
function reader(keys,read,context) {
  const trust=new Map(roles.map(role=>[role,keys[role]]))
  check(unique([...trust.values()].map(k=>{
    check(k?.type==='public'&&k.asymmetricKeyType==='ed25519','KEY')
    return k.export({type:'spki',format:'der'}).toString('hex')
  })),'KEY_REUSE')
  return async role=>{
    const nonce=randomUUID(),start=Date.now()
    const {payload,signature}=await read(role,nonce)
    check(typeof payload==='string'&&verify(null,Buffer.from(payload),trust.get(role),signature),'SIGNATURE')
    const [tag,source,challenge,at,binding,data]=JSON.parse(payload),now=Date.now()
    check(tag==='HB026/I04'&&source===role&&nonce===challenge&&binding===context&&
      Number.isSafeInteger(at)&&at>=start&&at<=now&&now-start<=30000,'EVIDENCE')
    return data
  }
}

function customer(rows,expected) {
  check(Array.isArray(rows)&&rows.length===expected.length,'COVERAGE')
  return rows.map(({slug,date,orders,disposition,manual,external},i)=>{
    const counts=[orders,disposition,manual,external]
    check(slug===expected[i].slug&&date===expected[i].date&&
      counts.every(n=>Number.isSafeInteger(n)&&n>=0),'CUSTOMER')
    return {slug,date,available:counts.every(n=>n===0)}
  })
}

async function calendarView(get,calendar,creator,scope) {
  const {pages,revision}=await get('calendar')
  const proof=await get('ownership')
  check(present(revision)&&proof.revision===revision&&proof.calendar===calendar&&
    Array.isArray(pages)&&pages.length>0&&Array.isArray(proof.entries),'SNAPSHOT')
  check(equal(proof.history??{},scope.history??{}),'HISTORY')
  const events=[],gone=[],cancellations=[],tokens=new Set()
  let cursor=null
  for(const page of pages) {
    check(page.revision===revision&&page.calendar===calendar&&page.cursor===cursor&&
      !tokens.has(cursor)&&Array.isArray(page.events)&&Array.isArray(page.deleted),'PAGE')
    tokens.add(cursor)
    cursor=page.next
    check(cursor===null||present(cursor),'CURSOR')
    for(const event of page.events) {
      const row=proof.entries.find(x=>x.id===event.id)
      check(row&&row.digest===hash(event)&&present(event.id)&&event.calendar===calendar&&
        present(event.etag)&&event.status==='confirmed'&&present(event.creator?.email)&&
        present(event.visibility)&&present(event.transparency)&&present(event.summary)&&
        present(event.start?.date??event.start?.dateTime)&&present(event.end?.date??event.end?.dateTime)&&
        !Object.hasOwn(event,'origin'),'EVENT')
      const ref=event.extendedProperties?.private?.reservation
      if(row.origin==='foreign') {
        const receipt=scope.foreign?.[event.id]?.receipt
        check(digest(receipt)&&row.receipt===receipt&&row.ref===(ref??null)&&
          event.creator.email.toLowerCase()!==creator.toLowerCase(),'ORIGIN')
      } else check(ref?row.origin==='application'&&event.creator.email===creator&&row.ref===ref:
        ref===undefined&&row.origin==='manual'&&event.creator.email.toLowerCase()!==creator.toLowerCase()&&row.ref===null,'ORIGIN')
      events.push({...event,origin:row.origin})
    }
    for(const row of page.deleted) {
      check(confirmed(row,calendar,row.id),'DELETION')
      cancellations.push(row)
      gone.push(row.id)
    }
  }
  check(cursor===null&&proof.entries.length===events.length&&
    unique([...events.map(e=>e.id),...gone]),'INCOMPLETE')
  return {events:events.sort(order),gone:gone.sort(),cancellations}
}

// The caller supplies protected local dependencies. No CLI, target or network client.
export async function operate(input,mode='preview',fingerprint=null) {
  const {pins,scope}=copy({pins:input.pins,scope:input.scope})
  const {runId,path}=input,key=Buffer.from(input.key)
  const {connect,remove,read,keys}=input
  const writing=mode!=='preview'
  check(present(runId)&&Array.isArray(scope.refs)&&scope.refs.length&&unique(scope.refs)&&
    Array.isArray(scope.expected)&&scope.expected.length&&
    unique(scope.expected.map(e=>JSON.stringify([e.slug,e.date])))&&
    scope.expected.every(e=>['mini-zirkus','partyburg','clown-standard'].includes(e.slug)&&
      /^\d{4}-\d\d-\d\d$/.test(e.date)&&Number.isFinite(Date.parse(e.date))&&
      new Date(e.date).toISOString().slice(0,10)===e.date&&typeof e.available==='boolean')&&
    (writing?digest(fingerprint)&&typeof remove==='function':fingerprint===null),'SCOPE')
  const stand=createHmac('sha256',key).update(JSON.stringify([pins,scope])).digest('hex')
  const get=reader(keys,read,hash([runId,pins,scope,mode,fingerprint]))
  const view=()=>calendarView(get,pins.calendar,pins.creator,scope)
  let fixed,last,observedView
  async function control() {
    const started=Date.now()
    const target=await get('identity'),permit=await get('permit')
    check(equal(target.observed,pins)&&target.test===true&&target.live===false&&
      target.paymentMode==='test'&&target.calendarRole==='writer'&&
      equal(target.metadata,['tables','columns','indexes','incoming','outgoing','triggers']),'IDENTITY')
    check(permit.mode===mode&&permit.plan===fingerprint&&permit.scope===hash(scope)&&
      permit.target===hash(pins)&&present(permit.id)&&digest(permit.configuration)&&
      permit.configuration===target.configuration,'PERMIT')
    const observed={...target.observed,test:target.test,live:target.live,paymentMode:target.paymentMode,
      calendarRole:target.calendarRole,metadataComplete:true}
    if(writing) {
      const r=await get('restore'),probe=await get('customer'),pause=await get('pause')
      check(r.stand===stand&&r.plan===fingerprint&&r.configuration===permit.configuration&&
        present(r.copy)&&r.copy!==pins.installation&&present(r.copyCalendar)&&
        ![pins.calendar,pins.rental].map(x=>x.toLowerCase()).includes(r.copyCalendar.toLowerCase())&&
        digest(r.database)&&r.database===r.readDatabase&&digest(r.calendar)&&
        r.calendar===r.readCalendar&&present(r.receipt)&&permit.restore===hash(r),'RESTORE')
      customer(probe.actual,scope.expected)
      check(probe.restore===hash(r)&&equal(customer(probe.projected,scope.expected),scope.expected),'PROJECTION')
      check(present(pause.lease)&&pause.ingress==='closed'&&pause.scheduler==='suspended'&&
        pause.replay==='quarantined'&&[pause.writers,pause.jobs,pause.callbacks,pause.deliveries,pause.inFlight].every(empty)&&
        ['payments','mail','reminders'].every(k=>digest(pause[k]?.ledger)&&pause[k].ledger===pause[k].receipts),'FENCE')
      const binding=hash([permit.id,r,pause.lease])
      fixed??=binding
      check(fixed===binding,'DRIFT')
      last={run:runId,identity:stand,database:r.database,calendar:r.calendar,restored:true,
        calendarTested:true,binding}
      Object.assign(observed,{writersPaused:true,jobsPaused:true,jobs:0,callbacks:0,
        remindersReconciled:true,replayBlocked:true,pendingDeliveries:0,inFlight:0})
    }
    check(Date.now()-started<=30000&&Number.isSafeInteger(permit.until)&&permit.until>Date.now(),'EXPIRED')
    return observed
  }
  return run({pins,scope,key,path,connect,control,recovery:async()=>{await control();return last},
    calendar:{
      async snapshot(calendar) {
        check(calendar===pins.calendar,'CALENDAR')
        const current=await view()
        observedView=hash(current)
        return {calendar,complete:true,...current}
      },
      async remove(calendar,id,options) {
        const current=await view()
        check(hash(current)===observedView,'LATE_DRIFT')
        const e=current.events.find(x=>x.id===id)
        check(writing&&calendar===pins.calendar&&e?.origin==='application'&&
          scope.refs.includes(e.extendedProperties.private.reservation)&&
          e.etag===options.ifMatch&&options.sendUpdates==='none','CONDITIONAL')
        await control()
        await remove(calendar,id,{ifMatch:e.etag,sendUpdates:'none'})
      }
    },
    async availability(c) {
      const database=hash(await inspect(c,pins.schema,true)),{events,gone}=await view()
      const calendar=hash({events,gone})
      const probe=await get('customer')
      check(probe.database===database&&probe.calendar===calendar,'CUSTOMER_STATE')
      return customer(probe.actual,scope.expected)
    }
  },mode,fingerprint)
}
