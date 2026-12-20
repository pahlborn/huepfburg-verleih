import {local,midnight} from '../lager/berlin.mjs'
import {pack} from '../lager/catalog.mjs'
import {withCurrentBom,currentBomVersion} from '../lager/current-bom.mjs'
import {checkWeekend} from './time.mjs'

export function requireThat(ok,message,code='INVALID') {
  if (!ok) throw Object.assign(Error(message),{code})
}
export const text=v=>typeof v==='string' && v.trim()===v && v.length>0
export const day=t=>local(t).slice(0,10)
export const positive=n=>Number.isSafeInteger(n) && n>0
export const interval=o=>o.slot?{from:o.slot.pack,to:o.slot.ready}:o.hold
// After the planned interval only actual custody can extend the claim.
export const outstandingQty=line=>line.packed&&!line.issued?line.held:line.issued-line.cleared
export const active=o=>o.status!=='cancelled'
export const overlap=(a,b,c,d)=>a<d && c<b

// Frozen assignments are per journal position. Evaluate all boundaries, never
// sum non-overlapping reservations or swap individuals halfway through a hire.
export function capacity(journal,orders,order,now) {
  const {from,to}=interval(order)
  const others=orders.filter(o=>o.ref!==order.ref && active(o))
  const outstanding=new Map()
  for (const o of others) for (const l of o.lines)
    outstanding.set(l.part,(outstanding.get(l.part)??0)+l.issued-l.cleared)
  const cuts=new Set([from])
  const first=journal.snapshot(day(from),false)
  const current=journal.snapshot(day(now),false)
  const dated=[first,...journal.changeDates(day(from),day(to-1)).map(d=>journal.snapshot(d,false))]
  for (const snapshot of dated) {
    cuts.add(Math.max(from,midnight(snapshot.scenario.asOf)))
    for (const parts of Object.values(snapshot.scenario.stock))
      for (const p of parts) if (p.due) cuts.add(midnight(p.due))
  }
  for (const o of others) {
    cuts.add(interval(o).from)
    cuts.add(interval(o).to)
  }
  const slices=[...cuts].filter(t=>t>=from && t<to).sort((a,b)=>a-b)
    .map(t=>({t,stock:journal.snapshot(day(t),false).scenario.stock}))
  function free(id,part) {
    const role=Object.keys(first.catalog.roles).find(key=>first.catalog.roles[key]===id)
    if(!role || ![order.model,'mat','wind','vest','bag','fan','noise'].includes(role)) return 0
    if(dated.some(s=>s.catalog.roles[role]!==id)) return 0
    if(role==='bag'||role==='fan') {
      const assignment=catalog=>catalog.equipment.find(g=>g.model===order.model&&g.part===part&&g.purpose===role)
      const slot=assignment(first.catalog)?.slot_id
      if(!slot || dated.some(s=>assignment(s.catalog)?.slot_id!==slot)) return 0
    }
    // No anticipated purchase or unresolved defect may cover a reservation.
    function qty(stock) {
      const p=stock[id]?.find(p=>p.id===part)
      return p?.state==='ready' && ['Geprüft','Prüffrei'].includes(p.checkStatus)?p.qty:0
    }
    let minimum=qty(current.scenario.stock)
    for (const {t,stock} of slices) {
      let remaining=qty(stock)
      // A split may affect several outstanding hires of the same lot.
      // Keep descendants unavailable while their parent cannot cover them.
      let origin=stock[id]?.find(p=>p.id===part)?.origin
      while (origin) {
        const parent=stock[id]?.find(p=>p.id===origin)
        if ((outstanding.get(origin)??0)>(parent?.qty??0)) return 0
        origin=parent?.origin
      }
      for (const o of others) {
        const line=o.lines.find(l=>l.part===part)
        if (!line) continue
        const span=interval(o)
        if (span.from<=t && t<span.to) remaining-=line.held
        else if (t>=span.to && now>=span.to)
          remaining-=outstandingQty(line)
      }
      minimum=Math.min(minimum,remaining)
    }
    return Math.max(0,minimum)
  }
  function options(id) {
    return (first.scenario.stock[id]??[]).map(p=>({part:p.id,free:free(id,p.id)}))
  }
  function checkTime(proof) {
    for (const other of others) {
      if (order.slot && other.slot && other.model===order.model) {
        const pair=[order,other].sort((a,b)=>a.ref.localeCompare(b.ref))
        const key=JSON.stringify(pair.map(o=>[o.ref,o.slot.pack,o.slot.start,o.slot.party,o.slot.end,o.slot.ready,o.slot.delivery,o.slot.collection??false]))
        const evidence=order.weekends[key]??other.weekends[key]??proof
        checkWeekend(order.slot,other.slot,evidence)
        if(evidence) order.weekends[key]=evidence
      }
    }
  }
  return {free,options,checkTime,parts:Object.values(first.scenario.stock).flat(),catalog:withCurrentBom(first.catalog),expected:current.scenario.expected}
}

export function assign(o,cap,config,planFan) {
  const lines=[]
  function allocate(id,qty,requiredPart) {
    let left=qty
    const prior=new Set(o.lines.map(l=>l.part))
    const preferred=cap.options(id).sort((a,b)=>Number(prior.has(b.part))-Number(prior.has(a.part)))
    for (const {part,free} of preferred) {
      if (!free || (requiredPart && part!==requiredPart)) continue
      const held=Math.min(free,left)
      if (held) lines.push({id,part,held,unit:'Stück',issued:0,returned:0,checked:0,cleared:0})
      left-=held
      if (!left) break
    }
    requireThat(!left,'Nicht genügend freigegebener Bestand für '+id+'.','CONFLICT')
  }
  const selection={model:o.model,version:currentBomVersion,offers:o.mats==null?[]:['S1']}
  if (o.noise) selection.offers.push('noise')
  const required=[o.model,...o.mats==null?[]:['mat','vest','wind'],...o.noise?['noise']:[]]
  for(const key of required) requireThat(cap.catalog.roles[key],'Zuordnung fehlt für '+key+'.','CONFLICT')
  const bill=pack(cap.catalog,selection)
  requireThat(!bill.issues.length,bill.issues.join(' '))
  o.bom=selection
  for (const {id,qty} of bill.lines) {
    if (id===cap.catalog.roles.mat) {
      requireThat(Number.isSafeInteger(o.mats) && o.mats>=0 && o.mats<=qty,'Mietmenge für Matten prüfen.')
      o.need=qty
      allocate(id,o.mats)
    } else allocate(id,qty)
  }
  if (o.kit) {
    const {bag,fan}=cap.catalog.roles
    requireThat(bag && config.bag,'Zuordnung der Tasche fehlt.','CONFLICT')
    requireThat(fan && config.fan,'Zuordnung des Gebläses fehlt.','CONFLICT')
    allocate(bag,1,config.bag)
    if (planFan && !o.fan && cap.free(fan,config.fan)) o.fan=config.fan
    if (o.fan) allocate(fan,1,o.fan)
    else requireThat(o.allowMissingFan,'Ein Gebläse fehlt. Teilvormerkung ausdrücklich bestätigen.','CONFLICT')
  }
  o.lines=lines
}

export function shortage(o) {
  return (o.need??0)-(o.mats??0)-(o.own?.verified?o.own.qty:0)
}
