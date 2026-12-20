import {orders as loadOrders,reservationDetail} from './reservations.mjs'
import {links} from '../lager-journal/links.mjs'
import {confirmPaid,bindOrder,releaseOrder} from './binding.mjs'
import {inquiries,inquiryView} from './inquiries.mjs'
import {createHash} from 'node:crypto'
import {ledger} from './ledger.mjs'
import * as channel from './channel.mjs'
import {midnight} from '../lager/berlin.mjs'
import {onlineCommand,models} from './booking.mjs'
import {stock} from './stock.mjs'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as wait} from 'node:timers/promises'
import {openDispatch} from './service.mjs'
import {requireThat as check,overlap,interval,active,day,outstandingQty} from './capacity.mjs'

const {submit,entryClock,lastBookable}=channel
const revision='R02'
function decorate(o) {
  return {...o,source:o.source??'phone',alternatives:o.alternatives??[],
    lines:o.lines.map(l=>({...l,positionId:JSON.stringify([o.ref,l.part])}))}
}

// The website reserves the model and its fixed bag and fan. Optional extras
// do not block the base rental. A shared primary fan can affect another model.
function overdue(order,now,{roles,equipment}){
  if(!active(order)||!order.slot||now<order.slot.ready)return null
  const lines=order.lines.filter(l=>outstandingQty(l)>0)
  if(!lines.length)return null
  const blocked=[...models.values()].filter(model=>lines.some(l=>
    l.id===roles[model]||equipment.some(e=>e.model===model&&e.slot_id!=='spare'&&e.part===l.part)))
  return {blocked}
}

export function openDesk(path,{now=Date.now,actor='dev',rights=['read','plan','handover','inspect','stock']}={}) {
  rights=[...rights]
  const db=path?.dialect==='innodb'?path:new DatabaseSync(path,{timeout:5000})
  let at
  const dispatch=openDispatch(db,{actor,rights,now:()=>at})
  const project=ledger(db)
  if(db.dialect!=='innodb') db.exec('PRAGMA busy_timeout=0')
  // A concurrent reader can hold a shared lock through COMMIT. Retry the
  // boundary only, never re-run the Worker or the inventory operation.
  async function boundary(sql) {
    for(let i=0;;i++) {
      try {db.exec(sql);return}
      catch(e) {
        if((e.errcode&255)!==5) throw e
        check(i<500,'Speicher belegt. Bitte denselben Vorgang erneut versuchen.','BUSY')
        await wait(10)
      }
    }
  }
  let pending=Promise.resolve()
  function transaction(fn,preview=false) {
    const next=pending.then(async()=>{
      await boundary('BEGIN IMMEDIATE')
      try {
        at=now()
        const result=await fn()
        if(preview) db.exec('ROLLBACK')
        else await boundary('COMMIT')
        return result
      } catch(e) {
        if(db.isTransaction) db.exec('ROLLBACK')
        throw e
      }
    })
    pending=next.catch(()=>{})
    return next
  }

  function present(o) {
    const order=decorate(o)
    if(!db.persistent && order.source==='online' && rights.includes('plan')){
      const row=db.prepare('SELECT body FROM booking_objects WHERE object_key=?').get('dev/mandate/'+order.ref)
      if(row)order.testPhase=JSON.parse(row.body).phase
    }
    if(order.source==='inquiry' && !rights.includes('plan') && order.safety)
      order.safety={surface:order.surface,verified:order.safety.verified}
    return order
  }

  async function handle(c) {
    check(rights.includes('read'),'Keine Berechtigung.','DENIED')
    const {action,from,to}=c
    if(['pack','finishPack','issue'].includes(action))
      check(rights.includes('handover'),'Keine Berechtigung.','DENIED')
    if(!db.persistent && channel.localBooking){
      const local=channel.localBooking(db,dispatch,project,c,rights,actor,at)
      if(local)return local.order?{order:present(local.order)}:local
    }
    if(action==='read' && c.view==='reservation') {
      check(rights.includes('plan') && rights.includes('stock'),'Keine Berechtigung.','DENIED')
      const order=decorate(dispatch.run({action:'read',ref:c.ref}))
      return {version:order.version,reservation:reservationDetail(db,order)}
    }
    if(action==='read' && !db.persistent && channel.bookingPending){
      const order=present(dispatch.run(c))
      if(order.source==='online' && order.status==='booked' && order.packComplete!=null && channel.bookingPending(db,order))
        order.bookingPending=true
      return {order}
    }
    if(action==='availability') {
      const model=models.get(c.slug)
      check(model,'Burg prüfen.')
      // Day rental. The final request still checks exact times and all material.
      const last=lastBookable(at),spans=[],winter=[],days=[]
      const catalog=links(db,day(at))
      const orders=loadOrders(db)
      const end=midnight(new Date(Date.parse(last)+86400000).toISOString().slice(0,10))
      const fans=dispatch.sharedFans(orders,midnight(day(at)),end,at,[model])
      for(const o of orders) {
        if(fans.has(o.ref))spans.push(...fans.get(o.ref))
        if(!active(o))continue
        const {from,to}=interval(o)
        const extended=overdue(o,at,catalog)?.blocked.includes(model)
        if(o.model===model)spans.push({from,to:extended?Infinity:to})
        else if(extended)spans.push({from:to,to:Infinity})
      }
      for(const {body} of db.prepare('SELECT body FROM dis_blocks ORDER BY ref').all()) {
        const b=JSON.parse(body)
        if(b.type==='full') spans.push({from:b.from,to:b.to,winter:b.reason==='Hüpfburg-Winterferien'})
      }
      for(let date=day(at),from=midnight(date);date<=last;) {
        const next=new Date(Date.parse(date)+86400000).toISOString().slice(0,10)
        const to=midnight(next)
        const busy=spans.filter(s=>overlap(from,to,s.from,s.to))
        if(busy.length) days.push(date)
        if(busy.some(s=>s.winter)) winter.push(date)
        date=next
        from=to
      }
      return {days,winter}
    }
    if(action==='calendar') {
      check(Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&from<to,'Zeitraum prüfen.')
      // Separate outstanding appointments from the week without reading the list twice.
      const orders=[],outsidePending=[]
      const catalog=links(db,day(at))
      const list=dispatch.run({action:'list'})
      const fans=dispatch.sharedFans(list,from,to,at,[...models.values()])
      for(const o of list) {
        const span=interval(o)
        const claim=overdue(o,at,catalog)
        if(overlap(span.from,span.to,from,to)||claim&&span.to<=from)
          orders.push({...present(o),...claim&&{overdue:claim}})
        else if(o.pendingPlan && !o.slot && active(o)) outsidePending.push(present(o))
      }
      const blocks=db.prepare('SELECT body FROM dis_blocks ORDER BY ref').all()
        .map(row=>JSON.parse(row.body)).filter(b=>overlap(b.from,b.to,from,to))
      return {orders,blocks,outsidePending,...fans.size&&{sharedFans:Object.fromEntries(fans)}}
    }
    if(['inquiry','inquiries','declineInquiry','convertInquiry'].includes(action)) {
      const result=inquiries(db,dispatch,project,c,rights,actor,at)
      if(result.order) result.order=decorate(result.order)
      return result
    }
    if(action==='online') {
      check(rights.includes('plan'),'Keine Berechtigung.','DENIED')
      const {slot,payload}=c
      check(typeof payload?.key==='string','Eingang prüfen.')
      const digest=createHash('sha256').update(JSON.stringify([slot,payload],(_,v)=>
        v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v)).digest('hex')
      const saved=db.prepare('SELECT * FROM web_receipts WHERE id=?').get(payload.key)
      let receipt
      if(saved) {
        check(saved.digest===digest,'Abweichende Wiederholung.','KEY')
        receipt=JSON.parse(saved.body)
      } else {
        if(payload.wish?.start!==undefined) check(typeof payload.wish.start==="string" && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(payload.wish.start),"Wunschzeit prüfen.")
        const result=await submit(db,payload,worker=>{
          const command=onlineCommand(worker,slot,payload.wish)
          const held=dispatch.run({...command,r02:true,source:'online',workerClock:entryClock(worker,at,slot)})
          if(worker.paymentMethod==='direct') check(!held.conflict,'Übergabe vor Direktzahlung klären.','CONFLICT')
        },at)
        receipt=result.receipt
        if(receipt.inquiry) {
          check(slot==null,'Anfrage ohne festen Zeitplan absenden.')
          return {inquiry:inquiryView(result.inquiry),receipt}
        }
        db.prepare('INSERT INTO web_receipts VALUES (?,?,?)').run(payload.key,digest,JSON.stringify(receipt))
      }
      const order=decorate(dispatch.run({action:'read',ref:receipt.reference}))
      check(order.source==='online','Zuordnung prüfen.','CONFLICT')
      if(!saved) project(order,action)
      return {order,receipt}
    }
    if(action==='reserve'||action==='edit') {
      check(!['offers','extras','lines','workerClock','bom','wish','hold','pendingPlan'].some(k=>Object.hasOwn(c,k)),
        'Material über die vorgesehenen Felder planen.')
      check(c.source===undefined||['phone','owner'].includes(c.source),'Herkunft prüfen.')
      if(action==='reserve') c.r02=true
    }
    const replay=typeof c.key==='string' && db.prepare('SELECT 1 FROM dis_keys WHERE id=?').get(c.key)
    const result=dispatch.run(c)
    if(action==='block'||action==='unblock') return {block:result}
    if(action==='history') {
      if(!rights.includes('plan') && result.some(e=>e.after?.source==='inquiry'))
        return {history:result.map(({at,request,after})=>({at,request:{action:request.action},
          after:{version:after?.version,status:after?.status}}))}
      return {history:result}
    }
    if(action==='list') return {orders:result.map(present)}
    // Authorization narrows the response, never the persisted projection.
    if(action!=='read' && !replay) project(decorate(result),action)
    return {order:present(result)}
  }

  async function run(input) {
    try {
      check(input && typeof input==='object' && !Array.isArray(input),'Befehl fehlt.')
      const {preview=false,...c}=structuredClone(input)
      check(typeof preview==='boolean','Vorschau prüfen.')
      return await transaction(async()=>({ok:true,revision,now:at,rights:[...rights],preview,...await handle(c)}),preview)
    } catch(e) {
      return {ok:false,revision,code:e.code??'INVALID',message:e.message}
    }
  }
  return {...db.persistent && {
    paid:input=>transaction(()=>confirmPaid(db,dispatch,project,input)),
    bind:input=>transaction(()=>bindOrder(db,dispatch,project,input,at)),
    release:input=>transaction(()=>releaseOrder(db,dispatch,project,input))},
    run,stock:input=>transaction(()=>stock(db,input,rights,at,db.persistent?actor:'local')),close:()=>db.close()}
}
