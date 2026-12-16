import {day,positive,requireThat as check,text} from './capacity.mjs'

const rest={
  issue:l=>l.held-l.issued,
  return:l=>l.issued-l.returned,
  check:l=>l.returned-l.checked,
  release:l=>l.checked-l.cleared
}

export function handover(o,c,now,journal,actor,available) {
  check(o.status==='booked','Bitte zuerst die Buchung bestätigen.')
  if (c.action==='issue') {
    check(now>=o.slot.start && now<o.slot.end,'Ausgabe außerhalb der vereinbarten Zeit.')
    check(available,'Material gesperrt oder nicht durchgehend verfügbar.','CONFLICT')
  }
  if (c.action==='check') check(text(c.reason),'Bitte Reinigung, Trocknung und Kontrolle dokumentieren.')
  const limit=rest[c.action]
  const items=c.all===true ? o.lines.filter(limit).map(l=>({part:l.part,qty:limit(l)})) : c.items
  check(Array.isArray(items) && items.length && !(c.all===true && c.items!==undefined),
    'Bitte alle offenen Positionen oder einzelne Mengen wählen.')
  const selected=new Set()
  const stock=journal.snapshot(day(now))
  for (const {part,qty} of items) {
    const l=o.lines.find(l=>l.part===part)
    check(l && !selected.has(part) && positive(qty) && qty<=limit(l),'Bitte jede Position nur einmal wählen und höchstens die offene Menge eintragen.')
    selected.add(part)
    if (c.action==='issue') {
      l.issued+=qty
      l.issuedAt=now
    } else if (c.action==='return') {
      check(now>=l.issuedAt,'Die Rückgabe liegt vor der Ausgabe.')
      l.returned+=qty
      l.returnedAt=now
      const a=stock.catalog.articles.find(a=>a.id===l.id)
      if (a?.mode==='single' && a.inspection?.uses) {
        journal.write(actor,{id:JSON.stringify(['dis',c.key,part]),kind:'hireUse',articleId:l.id,
          part,start:day(l.issuedAt),end:day(now),date:day(now),issued:true})
      }
    } else {
      const p=stock.scenario.stock[l.id]?.find(p=>p.id===part)
      check(now>=l.returnedAt && p?.state==='ready' && ['Geprüft','Prüffrei'].includes(p.checkStatus),
        'Zustand und erforderliche Freigabeprüfung klären.')
      if (c.action==='check') l.checked+=qty
      else l.cleared+=qty
    }
  }
}

export function presentLine(l,canIssue) {
  const outside=rest.return(l)
  return {...l,outside,toIssue:rest.issue(l),toReturn:outside,toCheck:rest.check(l),toRelease:rest.release(l),
    canIssue:canIssue && rest.issue(l)>0}
}
