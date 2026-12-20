// HB-DEV-016 · DEV stock projections on the same connection as dispatch.
import {position} from './handover.mjs'
import {orders} from './reservations.mjs'
import {openJournal} from '../lager-journal/journal.mjs'
import {execute} from '../lager-journal/service.mjs'
import {active,interval,day,requireThat as check} from './capacity.mjs'

function commitments(db,at) {
  const bindings=[]
  for (const order of orders(db)) {
    if (!active(order)) continue
    const {ref,lines}=order
    const {from:pack,to:ready}=interval(order)
    const items=lines.map(({id,part,held})=>({id,part,qty:held}))
    bindings.push({ref,from:pack,to:ready,items})
    // At the readiness boundary only actually issued, unreleased units
    // continue blocking later requests. Never add them twice.
    if (at>=ready) {
      const open=lines.filter(l=>l.issued>l.cleared || l.packed&&!l.issued)
        .map(({id,part,issued,cleared,held})=>({id,part,qty:issued?issued-cleared:held}))
      if (open.length) bindings.push({ref,from:ready,to:null,items:open})
    }
  }
  return bindings
}

export function stock(db,input,rights,at,actor='local') {
  check(db.isTransaction,'Lagerzugriff erfordert eine gemeinsame Transaktion.')
  check(rights.includes('read'),'Keine Leseberechtigung.','FORBIDDEN')
  const grants=[]
  if (rights.includes('stock')) grants.push('catalog','stock')
  if (rights.includes('inspect')) grants.push('inspection')
  const {asOf=day(at),from,to,request,leadHours,checkHours}=input.scenario??{}
  // The legacy preview excludes a request's own ref. A warehouse query
  // is never a replacement booking, even when opened from its details.
  const scenario={asOf,from,to,leadHours,checkHours,request:{ref:null,selection:request?.selection??{}},
    bindings:commitments(db,at)}
  const {timeout}=db.dialect==='innodb'?{}:db.prepare('PRAGMA busy_timeout').get()
  try {
    const journal=openJournal(db,{[actor]:grants})
    const data=execute(journal,{...input,scenario},actor)
    data.material=materialView(db,data)
    return data
  } catch (error) {
    if (error.message.startsWith('Keine Schreibberechtigung'))
      check(false,'Sie dürfen diese Änderung nicht speichern.','FORBIDDEN')
    if (error.message.startsWith('Meldungs-ID')) error.code='CONFLICT'
    if (error.code?.startsWith('ERR_SQLITE')) {
      if (error.message.startsWith('Offene Ausgabe')) error.code='CONFLICT'
      else check(false,'Bitte den gespeicherten Stand prüfen.','STORAGE')
    }
    error.code??='INVALID'
    throw error
  } finally {
    if(db.dialect!=='innodb') db.exec('PRAGMA busy_timeout='+timeout)
  }
}

// Current custody is relational. Audit rows supply chronology only.
function materialView(db,data) {
  const pieces=new Map()
  for(const a of data.catalog.articles) {
    for(const p of data.scenario.stock[a.id]??[]) if(p.qty)
      pieces.set(p.id,{part:p.id,id:a.id,ref:null,positionId:null,location:'Lager',
        state:'Im Lager',at:null,actor:null,history:[],
        ...(a.mode==='bulk' && {balances:[],total:p.qty})})
  }
  const rank=new Map()
  for(const o of orders(db)) {
    if(!active(o)) continue
    for(const l of o.lines) {
      const row=pieces.get(l.part)
      if(!row) continue
      if(row.balances) {
        row.balances.push({ref:o.ref,positionId:position(o,l),held:l.held,packed:!!l.packed,
          outside:l.issued-l.returned,inspection:l.returned-l.checked,release:l.checked-l.cleared,
          cleared:l.cleared,failed:!!l.failed,at:l.materialAt??null})
        continue
      }
      const state=l.cleared?'Freigegeben':l.failed?'Beanstandet':l.checked?'Geprüft':
        l.returned?'Zurückgegeben':l.issued?'Ausgegeben':o.packComplete?'Packliste abgeschlossen':
        l.packed?'Gepackt':'Eingeplant'
      const score=l.cleared?1:l.packed||l.issued?3:2
      const at=l.materialAt??l.returnedAt??l.issuedAt??null
      const prior=rank.get(l.part)??0
      if(prior>score || prior===score && row.at>=at) continue
      rank.set(l.part,score)
      Object.assign(row,{ref:o.ref,positionId:position(o,l),at,actor:l.materialActor??null,state,
        location:l.cleared||!l.issued?'Lager':l.returned?'Rücknahme':'Beim Kunden'})
    }
  }
  for(const r of db.prepare('SELECT ref,at,actor,request,`before` AS prior,`after` AS saved FROM dis_log ORDER BY seq').all()) {
    const c=JSON.parse(r.request)
    if(!['pack','finishPack','issue','return','check','release','correct'].includes(c.action)) continue
    const saved=JSON.parse(r.saved)
    const previous=JSON.parse(r.prior)
    const counter={issue:'issued',return:'returned',check:'checked',release:'cleared'}[c.action]
    for(const l of saved?.lines??[]) {
      const row=pieces.get(l.part)
      if(!row || row.id!==l.id) continue
      // An older "all" request applied only the outstanding quantities.
      const old=previous?.lines?.find(x=>x.part===l.part)
      if(counter) {
        if(old?.[counter]===l[counter] && !!old?.failed===!!l.failed) continue
      } else if(!c.positionIds?.includes(position(saved,l)) &&
        c.action!=='finishPack' && c.step!=='finishPack') continue
      const field=counter??({issue:'issued',return:'returned',check:'checked',release:'cleared'})[c.step]
      const qty=field?Math.abs(l[field]-old[field])||l.returned-l.checked:l.held
      row.history.push({ref:r.ref,version:saved.version,positionId:position(saved,l),qty,
        action:c.action,at:r.at,actor:r.actor,reason:c.reason,step:c.step,passed:c.passed})
    }
  }
  for(const row of pieces.values()) {
    if(!row.balances)continue
    const sum=key=>row.balances.reduce((n,x)=>n+x[key],0)
    const outside=sum('outside'),back=sum('inspection')+sum('release')
    row.location=[['Lager',row.total-outside-back],['Beim Kunden',outside],['Rücknahme',back]]
      .filter(([,n])=>n).map(([label,n])=>n+' × '+label).join(' · ')
    row.state=row.balances.some(x=>x.failed)?'Beanstandet':sum('inspection')?'Zurückgegeben':
      back?'Geprüft':outside?'Ausgegeben':row.balances.some(x=>x.packed&&!x.cleared)?'Gepackt':
      sum('cleared')?'Freigegeben':row.balances.length?'Eingeplant':'Im Lager'
    const latest=row.history.at(-1)
    if(latest) Object.assign(row,{at:latest.at,actor:latest.actor})
  }
  return [...pieces.values()]
}
