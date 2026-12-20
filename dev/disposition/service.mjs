import {midnight} from '../lager/berlin.mjs'
import {orders as loadOrders,storeOrder} from './reservations.mjs'
import {links} from '../lager-journal/links.mjs'
import {DatabaseSync} from 'node:sqlite'
import {isDeepStrictEqual} from 'node:util'
import {openJournal} from '../lager-journal/journal.mjs'
import {capacity,assign,shortage,active,positive,text,interval,requireThat as check,day,overlap} from './capacity.mjs'
import {appointment,provisional,handoverWarning} from './plan.mjs'
import {newClock,tick,checkMove,validateSlot} from './time.mjs'
import {handover,presentLine,usesPackList,lastBatch,materialStep} from './handover.mjs'

const grants=new Map(Object.entries({
  pack:'handover',finishPack:'handover',correct:'handover',reserve:'plan',plan:'plan',edit:'plan',confirm:'plan',move:'plan',delay:'plan',cancel:'plan',reject:'plan',tick:'plan',
  propose:'plan',replace:'plan',own:'plan',verify:'inspect',issue:'handover',return:'handover',
  check:'inspect',release:'inspect',block:'plan',unblock:'plan'
}))
const encode=JSON.stringify
function blocked({slot,hold,wish},blocks,warn=true) {
  if(!slot) return blocks.some(b=>b.type==='full' && overlap(hold.from,hold.to,b.from,b.to)) ||
    (warn && handoverWarning(wish,blocks))
  const {start,end,delivery,collection}=slot
  if(slot.plan)return blocks.some(b=>b.type==='full'?overlap(slot.pack,slot.ready,b.from,b.to):
    overlap(start,slot.pickupTo,b.from,b.to)||overlap(slot.backFrom,end,b.from,b.to)||
    slot.plan.start===slot.plan.pickup.slice(6)&&overlap(slot.pickupTo,slot.pickupTo+1,b.from,b.to)||
    slot.plan.end===slot.plan.back.slice(6)&&overlap(end,end+1,b.from,b.to))
  return blocks.some(b=>b.type==='full'?overlap(start,end+(collection?7200000:1),b.from,b.to):
    overlap(start,start+(delivery?7200000:1),b.from,b.to) || overlap(end,end+(collection?7200000:1),b.from,b.to))
}

export function openDispatch(path,{actor='dev',rights=['read','plan','handover','inspect','stock'],
  now=Date.now}={}) {
  check(text(actor) && Array.isArray(rights),'Rolle prüfen.')
  const permissions=new Set(rights)
  const db=path?.dialect==='innodb' || path instanceof DatabaseSync?path:new DatabaseSync(path)
  const journal=openJournal(db,{[actor]:['dispatch']})
  if(db.dialect!=='innodb') db.exec(`CREATE TABLE IF NOT EXISTS dis_orders(ref TEXT PRIMARY KEY,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS dis_keys(id TEXT PRIMARY KEY,actor TEXT,request TEXT,response TEXT);
    CREATE TABLE IF NOT EXISTS dis_log(seq INTEGER PRIMARY KEY,ref TEXT,at INTEGER,actor TEXT,request TEXT,before TEXT,after TEXT);
    CREATE TABLE IF NOT EXISTS dis_blocks(ref TEXT PRIMARY KEY,body TEXT NOT NULL);
`)
  function equipmentFor(model,catalog) {
    const devices=catalog.equipment.filter(g=>g.model===model)
    return {...Object.fromEntries(devices.map(g=>[g.slot_id,g.part])),
      alternatives:devices.filter(g=>g.slot_id==='spare').map(g=>g.part)}
  }

  // Only test actual fan commitments, splitting at dated catalogue changes.
  // A spare still needs explicit approval and is never an automatic substitute.
  function sharedFans(orders,from,to,at,models){
    const claims=new Map()
    for(const o of orders){
      if(!active(o)||!o.fan)continue
      const span=interval(o)
      const start=Math.max(from,span.from),end=Math.min(to,span.to)
      if(start>=end)continue
      const cuts=[start,...journal.changeDates(day(start),day(end-1)).map(midnight),end]
      for(let i=1;i<cuts.length;i++){
        const hold={from:cuts[i-1],to:cuts[i]}
        const catalog=links(db,day(hold.from))
        for(const model of models){
          if(model===o.model||equipmentFor(model,catalog).fan!==o.fan)continue
          const cap=capacity(journal,orders,{model,hold},at)
          if(cap.free(catalog.roles.fan,o.fan)>0)continue
          if(!claims.has(o.ref))claims.set(o.ref,[])
          claims.get(o.ref).push({...hold,model})
        }
      }
    }
    return claims
  }
  function process(c,at,paid,windowed) {
    const originalRequest=encode(c)
    const {action,ref,key}=c
    if(action==='correct') check(['pack','finishPack','issue','return','check','release'].includes(c.step),'Korrekturschritt prüfen.')
    const grant=grants.get(action==='correct'?c.step:action)
    check(permissions.has('read') && (!grant || permissions.has(grant)),'Keine Berechtigung.','DENIED')
    check(action==='list' || text(ref),'Referenz fehlt.')
    if (grant) {
      check(text(key),'Vorgangsschlüssel fehlt.')
      const past=db.prepare('SELECT * FROM dis_keys WHERE id=?').get(key)
      if (past) {
        check(past.actor===actor && isDeepStrictEqual(JSON.parse(past.request),c),
          'Schlüssel bereits mit anderen Angaben verwendet.','KEY')
        return JSON.parse(past.response)
      }
    }
    const rows=table=>db.prepare('SELECT body FROM '+table+' ORDER BY ref').all().map(row=>JSON.parse(row.body))
    const orders=loadOrders(db),blocks=rows('dis_blocks')
    const {components}=links(db,day(at))
    const getCap=o=>capacity(journal,orders,o,at)
    function view(o,warn=true) {
      const cap=getCap(o)
      const {roles}=cap.catalog
      const {alternatives}=equipmentFor(o.model,cap.catalog)
      const relevant=active(o) && (at<interval(o).to || o.lines.some(l=>l.issued>l.cleared))
      const conflict=relevant && (blocked(o,blocks,warn) || o.lines.some(l=>cap.free(l.id,l.part)<l.held))
      const canIssue=permissions.has('handover') && o.status==='booked' && !o.pendingPlan && !conflict &&
        at>=o.slot.start && at<o.slot.end && !blocks.some(b=>b.from<=at && at<b.to)
      const mat=o.mats==null?null:{
        need:o.need,held:o.mats,missing:shortage(o),
        free:Math.max(0,cap.options(roles.mat).reduce((sum,p)=>sum+p.free,0)-(active(o)?o.mats:0)),
        expected:cap.expected.filter(e=>e.articleId===roles.mat && e.qty>0)
          .map(e=>({...e,late:e.expectedAt<day(at)}))}
      const names=Object.fromEntries(cap.parts.map(p=>[p.id,p.inventory??p.id]))
      const describe=l=>{
        const a=cap.catalog.articles.find(x=>x.id===l.id)
        return {...presentLine(l,canIssue && (!usesPackList(o)||o.packComplete)),packed:!!l.packed,failed:!!l.failed,
          ...l.returned>0 && l.packed && a?.mode==='bulk' && {lastStep:lastBatch(db,o,l)?.step},
          name:a?.name,mode:a?.mode,inventory:a?.mode==='bulk'?a.number:names[l.part]??a?.number}
      }
      return {...o,packComplete:!!o.packComplete,alternativeNames:Object.fromEntries(alternatives.map(p=>[p,names[p]??p])),alternatives,conflict,mat,dueAt:o.status==='held'?o.clock.dueAt:null,
        missingFan:o.kit && !o.fan?1:0,lines:o.lines.map(describe)}
    }
    if (action==='list') return orders.map(o=>view(o))
    if (action==='history') return db.prepare('SELECT * FROM dis_log WHERE ref=? ORDER BY seq').all(ref)
      .map(r=>({...r,request:JSON.parse(r.request),before:JSON.parse(r.before),after:JSON.parse(r.after)}))
    const previous=orders.find(o=>o.ref===ref)
    if (action==='read') {
      check(previous,'Vorgang nicht gefunden.','NOT_FOUND')
      return view(previous)
    }
    check(grant,'Aktion unbekannt.')
    function record(before,after,result) {
      db.prepare('INSERT INTO dis_log(ref,at,actor,request,before,after) VALUES (?,?,?,?,?,?)')
        .run(ref,at,actor,originalRequest,encode(before??null),encode(after))
      if(result===undefined) result=view(after)
      db.prepare('INSERT INTO dis_keys VALUES (?,?,?,?)').run(key,actor,originalRequest,encode(result))
      return result
    }
    const restriction=blocks.find(b=>b.ref===ref)
    if (action==='block' || action==='unblock') {
      check(!previous && text(c.reason),'Eindeutige Sperrenkennung und Grund erforderlich.')
      if (action==='unblock') {
        check(restriction && restriction.key===c.blockKey,'Sperre erneut prüfen.')
        db.prepare('DELETE FROM dis_blocks WHERE ref=?').run(ref)
        return record(restriction,null,{ref,removed:true})
      }
      check(!restriction && ['full','handover'].includes(c.type) && Number.isSafeInteger(c.from) &&
        Number.isSafeInteger(c.to) && c.from<c.to,'Sperrzeit prüfen.')
      db.prepare('INSERT INTO dis_blocks VALUES (?,?)').run(ref,encode(c))
      return record(null,c,{...c,conflicts:orders.filter(o=>active(o)&&blocked(o,[c])).map(o=>o.ref)})
    }
    const create=action==='reserve'
    check(create?!previous && !restriction && c.version===undefined:previous && previous.version===c.version,
      'Stand geändert. Bitte neu lesen und Auswahl prüfen.','VERSION')
    const o=create?{ref,version:0,status:'held',model:c.model,slot:c.slot,original:c.slot,
      clock:c.workerClock?structuredClone(c.workerClock):newClock(c.slot,at),weekends:{},accessories:'open',kit:false,lines:[],notices:[]}:structuredClone(previous)
    if(create && c.r02) {
      o.source=c.source??'phone'
      if((o.source==='online' || o.source==='inquiry') && c.wish) {
        o.wish=c.wish
        o.delivery=c.wish.delivery
        o.pendingPlan=!o.slot
        if(o.pendingPlan) o.hold=provisional(o.wish)
      }
      o.originalClock=structuredClone(o.clock)
    }
    check(components.some(r=>r.model===o.model) && active(o),'Modell oder Status prüfen.')
    check(at>=(o.updatedAt??at),'Zeit liegt vor der letzten Änderung.')
    const paidPlan=action==='plan' && o.pendingPlan && o.status==='booked'
    if(paid) check(action==='confirm' && o.source==='online' && o.status==='held','Zahlungsstatus prüfen.','CONFLICT')
    if(o.pendingPlan) check(paid || create || ['plan','cancel','reject','tick'].includes(action),
      'Bitte erst den Termin abstimmen und planen.','CONFLICT')
    const catalog=links(db,day(interval(o)?.from??at))
    const {roles}=catalog
    const config=equipmentFor(o.model,catalog)
    if(action==='issue' && !usesPackList(o)) check(!orders.some(other=>other.ref!==ref && active(other) &&
      other.lines.some(x=>x.packed && x.cleared<x.held && o.lines.some(l=>l.part===x.part))),
      'Material ist in einem anderen Vorgang gebunden.','CONFLICT')
    if(['cancel','move'].includes(action)) check(!o.lines.some(l=>l.packed),'Zuerst Packen korrigieren.','CONFLICT')
    if(c.fullSet) c.mats=components.find(r=>r.model===o.model && r.purpose==='mat')?.qty
    if (o.status==='held' && !['cancel','reject','confirm'].includes(action)) o.notices.push(...tick(o.clock,at))
    if (['plan','edit','confirm','own','verify','propose','replace','tick'].includes(action))
      check(paidPlan || o.status==='held','Nur für eine offene Vormerkung möglich.')
    if (create || action==='edit') {
      check(at<(o.slot?.end??o.hold.to),'Mietzeit bereits abgelaufen.')
      check(create || c.slot===undefined && c.model===undefined,'Zum Terminwechsel bitte die Umbuchung verwenden.')
      if (!create || c.mats!=null) check(text(c.reason),'Bitte einen Grund angeben.')
      if (create && c.r02===true) o.r02=true
      if (c.noise!==undefined) {
        check(typeof c.noise==='boolean','Schallschutz prüfen.')
        o.noise=c.noise
      }
      if (c.surface!==undefined) {
        check((['rasen','hartflaeche','sonstiges'].includes(c.surface) ||
          o.source==='inquiry' && ['halle','unklar'].includes(c.surface)) &&
          (!o.surface || o.surface===c.surface),'Untergrund erneut prüfen.')
        o.surface=c.surface
        if (o.surface!=='rasen') o.safety={surface:o.surface,verified:false}
      }
      if (create && c.timeSlot) o.timeSlot=c.timeSlot
      if (c.mats!==undefined) {
        check(Number.isSafeInteger(c.mats),'Mietmenge prüfen.')
        if (c.mats!==o.mats) {
          delete o.own
          if (o.safety) o.safety={surface:o.surface,verified:false}
        }
        o.mats=c.mats
        o.accessories='S1'
      }
      if (c.kit===true) {
        o.kit=true
        o.allowMissingFan=c.allowMissingFan===true
        if(o.mats==null) o.accessories='kit'
      }
      assign(o,getCap(o),config,c.kit===true)
      if (create && o.source==='inquiry') {
        check(c.verified===true && text(c.inquiryRef) && text(c.site) && text(c.reason) && text(c.alternative),
          'Eignungsnachweis zur Anfrage fehlt.')
        o.inquiryRef=c.inquiryRef
        o.safety={surface:o.surface,verified:true,site:c.site,model:o.model,by:actor,
          reason:c.reason,alternative:c.alternative,at}
      }
      if (o.fan) delete o.proposal
    } else if (action==='plan') {
      check(o.source==='online' && o.wish && c.slot && text(c.reason),
        'Onlineanfrage, Termin und Grund prüfen.')
      const slot=appointment(o.wish,c.slot,c.agreed)
      if(windowed)Object.assign(slot,{plan:c.slot.plan,pickupTo:c.slot.pickupTo,backFrom:c.slot.backFrom})
      check(slot.start>=at,'Übergabe liegt bereits in der Vergangenheit.')
      o.pendingPlan=false
      delete o.hold
      o.slot=slot
      o.original=structuredClone(slot)
      o.clock.prepareAt=slot.pack
    } else if (action==='own') {
      check(positive(c.qty) && c.qty+o.mats<=o.need && text(c.site),'Eigenanteil und Standort prüfen.')
      o.own={qty:c.qty,site:c.site,model:o.model,verified:false}
    } else if (action==='verify' && c.safety===true) {
      check(o.safety && text(c.site) && c.model===o.model && text(c.reason),
        'Eigenabsicherung für Burg und Standort nachweisen.')
      o.safety={surface:o.surface,verified:true,site:c.site,model:o.model,by:actor,reason:c.reason}
    } else if (action==='verify') {
      check(o.own && c.site===o.own.site && c.model===o.model && text(c.reason),'Eignung für Burg und Standort nachweisen.')
      Object.assign(o.own,{verified:true,by:actor,reason:c.reason})
    } else if (action==='propose' || action==='replace') {
      check(o.kit && !o.fan && text(c.part) && config.alternatives.includes(c.part),'Kein passender Ersatz.')
      if(action==='propose') {
        check(getCap(o).free(roles.fan,c.part)>0,'Ersatz ist nicht verfügbar.','CONFLICT')
        o.proposal=c.part
      }
      else {
        check(o.proposal===c.part,'Bitte den vorgeschlagenen Ersatz bestätigen.')
        o.fan=c.part
        delete o.proposal
        o.lines.push({id:roles.fan,part:c.part,unit:'Stück',held:1,issued:0,returned:0,checked:0,cleared:0})
      }
    } else if (action==='confirm') {
      check(o.pendingPlan ? paid && at<o.hold.to : at<=o.slot.start,'Übergabe liegt bereits in der Vergangenheit.','CONFLICT')
      check(!o.r02 || o.kit,'Tasche und Gebläse noch nicht eingeplant.','CONFLICT')
      check(!o.safety || o.safety.verified,'Eignung der Eigenabsicherung noch offen.','CONFLICT')
      check(o.accessories!=='open' && !shortage(o) && (!o.kit || o.fan) && at<interval(o).to,
        'Zubehör, Fehlmenge oder Eignung noch offen.','CONFLICT')
      o.status='booked'
    } else if (action==='move') {
      check(o.status==='booked' && !o.moved && !o.lines.some(l=>l.issued),'Reguläre Umbuchung nicht möglich.')
      checkMove(o.original,c.slot,at)
      check(c.logisticsChecked===true,'Personal und Transport am Ersatztermin prüfen.')
      o.slot=c.slot
      o.moved=true
      o.clock.prepareAt=c.slot.pack
    } else if (action==='delay') {
      check(o.status==='booked' && text(c.reason) && Number.isSafeInteger(c.ready) &&
        c.ready>o.slot.ready && c.ready>at,'Neue Wiederverwendbarkeit und Grund prüfen.')
      // Record disruption even when the new end conflicts with a later hire.
      o.slot.ready=c.ready
      validateSlot(o.slot)
    } else if (action==='cancel' || action==='reject') {
      if(action==='reject') {
        check(o.status==='held','Nur offene Anfragen ablehnen.')
        o.rejected=true
      }
      check(text(c.reason) && !o.lines.some(l=>l.issued),'Storno erfordert Grund und einen Vorgang ohne Ausgabe.')
      o.status='cancelled'
    } else if(['pack','finishPack','correct'].includes(action) ||
      (action!=='tick' && usesPackList(o) && (action==='issue'||c.positionIds!==undefined||o.lines.some(l=>l.packed)))) {
      materialStep(db,journal,o,c,at,actor,orders,view(o),catalog)
    } else if (action!=='tick') handover(o,c,at,journal,actor,view(o).lines.some(l=>l.canIssue))
    if (['reserve','plan','edit','confirm','move','replace'].includes(action)) {
      if(o.slot) validateSlot(o.slot)
      getCap(o).checkTime(c.weekend)
      check(!view(o,false).conflict,'Termin oder Position inzwischen gesperrt oder belegt.','CONFLICT')
    }
    o.version++
    o.updatedAt=at
    storeOrder(db,o)
    return record(previous,o)
  }
  function execute(input,simulate,paid=false,windowed=false) {
    const c=JSON.parse(encode(input))
    check(c && typeof c==='object' && !Array.isArray(c),'Vorgang prüfen.')
    const nested=db.isTransaction
    db.exec(nested?'SAVEPOINT dispatch_change':'BEGIN IMMEDIATE')
    try {
      const at=now()
      check(Number.isSafeInteger(at) && Number.isFinite(new Date(at).valueOf()),'Uhrzeit prüfen.')
      const result=process(c,at,paid,windowed)
      if(nested) db.exec((simulate?'ROLLBACK TO dispatch_change; ':'')+'RELEASE dispatch_change')
      else db.exec(simulate?'ROLLBACK':'COMMIT')
      return JSON.parse(encode(result))
    } catch (error) {
      db.exec(nested?'ROLLBACK TO dispatch_change; RELEASE dispatch_change':'ROLLBACK')
      error.code??='INVALID'
      throw error
    }
  }
  return {sharedFans,planWindows:c=>execute(c,false,false,true),confirmPaid:c=>execute(c,false,true),run:c=>execute(c,false),preview:c=>execute(c,true),close:()=>db.close()}
}
