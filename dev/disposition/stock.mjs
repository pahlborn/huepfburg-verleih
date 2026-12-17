// HB-DEV-016 · DEV stock projections on the same connection as dispatch.
import {openJournal} from '../lager-journal/journal.mjs'
import {execute} from '../lager-journal/service.mjs'
import {active,interval,day,requireThat as check} from './capacity.mjs'

function commitments(db,at) {
  const bindings=[]
  for (const {body} of db.prepare('SELECT body FROM dis_orders ORDER BY ref').all()) {
    const order=JSON.parse(body)
    if (!active(order)) continue
    const {ref,lines}=order
    const {from:pack,to:ready}=interval(order)
    const items=lines.map(({id,part,held})=>({id,part,qty:held}))
    bindings.push({ref,from:pack,to:ready,items})
    // At the readiness boundary only actually issued, unreleased units
    // continue blocking later requests. Never add them twice.
    if (at>=ready) {
      const open=lines.filter(l=>l.issued>l.cleared)
        .map(({id,part,issued,cleared})=>({id,part,qty:issued-cleared}))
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
    return execute(journal,{...input,scenario},actor)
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
