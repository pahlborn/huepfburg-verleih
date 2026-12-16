import {DatabaseSync} from 'node:sqlite'
import {setTimeout as wait} from 'node:timers/promises'
import {openDispatch} from './service.mjs'
import {requireThat as check,overlap} from './capacity.mjs'

const revision='R02'
function decorate(o) {
  return {...o,source:o.source??'phone',alternatives:o.model==='M'?[]:['fan-2'],
    lines:o.lines.map(l=>({...l,positionId:JSON.stringify([o.ref,l.part])}))}
}

export function openDesk(path,{now=Date.now,actor='dev',rights=['read','plan','handover','inspect','stock']}={}) {
  rights=[...rights]
  const db=new DatabaseSync(path,{timeout:5000})
  let at
  const dispatch=openDispatch(db,{actor,rights,now:()=>at})
  db.exec('PRAGMA busy_timeout=0')
  let pending=Promise.resolve()
  function transaction(fn,preview=false) {
    const next=pending.then(async()=>{
      for(let i=0;;i++) {
        try {db.exec('BEGIN IMMEDIATE');break}
        catch(e) {
          if(e.errcode!==5 || i>=500) throw e
          await wait(10)
        }
      }
      try {
        at=now()
        const result=await fn()
        db.exec(preview?'ROLLBACK':'COMMIT')
        return result
      } catch(e) {db.exec('ROLLBACK');throw e}
    })
    pending=next.catch(()=>{})
    return next
  }

  async function handle(c) {
    check(rights.includes('read'),'Keine Berechtigung.','DENIED')
    const {action,from,to}=c
    if(action==='calendar') {
      check(Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&from<to,'Zeitraum prüfen.')
      const orders=dispatch.run({action:'list'}).filter(o=>overlap(o.slot.pack,o.slot.ready,from,to) ||
        (o.slot.ready<=from && o.lines.some(l=>l.issued>l.cleared))).map(decorate)
      const blocks=db.prepare('SELECT body FROM dis_blocks ORDER BY ref').all()
        .map(row=>JSON.parse(row.body)).filter(b=>overlap(b.from,b.to,from,to))
      return {orders,blocks}
    }
    if(action==='reserve') c.r02=true
    const result=dispatch.run(c)
    if(action==='block'||action==='unblock') return {block:result}
    if(action==='history') return {history:result}
    if(action==='list') return {orders:result.map(decorate)}
    return {order:decorate(result)}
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
  return {run,close:()=>db.close()}
}
