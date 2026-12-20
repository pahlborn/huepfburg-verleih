import {materialLabel} from '../material-label.mjs'
import {stamp,itemName,dayOf,models} from './common.mjs'

// Dispatch owns the BOM validation. A malformed kit must never select legacy issue.
export function hasCycle(o){
  return o.status==='booked' && !!o.slot && !o.pendingPlan && !!(o.kit||o.r02||o.source==='online')
}
const sum=(lines,key)=>lines.reduce((n,l)=>n+l[key],0)
const locations=l=>[['Beim Kunden',l.issued-l.returned],['Rücknahme',l.returned-l.cleared],
  ['Lager',l.held-l.issued+l.cleared]].filter(([,n])=>n)
  .map(([name,n])=>l.held===1?name:n+' × '+name).join(' · ')

export function materialView(o,rights,now){
  if(!hasCycle(o))return null
  const {ref,version,slot,lines,packComplete}=o
  if(!o.kit||!models[o.model]||!lines.length||typeof packComplete!=='boolean'||
    lines.some(l=>!Number.isSafeInteger(l.held)||l.held<1||!l.part||l.positionId!==JSON.stringify([ref,l.part])||l.packed==null)||
    new Set(lines.map(l=>l.positionId)).size!==lines.length)return null
  const handover=rights.includes('handover'),inspect=rights.includes('inspect')
  const complete=lines.every(l=>l.packed)
  const issued=lines.some(l=>l.issued)
  const available=!o.bookingPending && !o.conflict && now<slot.end
  const actions=[],corrections=[]
  if(handover&&available&&complete&&!packComplete&&!issued)actions.push('finishPack')
  const open=lines.filter(l=>!l.issued)
  const returned=sum(lines,'returned'),total=sum(lines,'held')
  const resumeStep=returned===total?'storage':packComplete&&open.length?'handover':issued?'return':'pack'
  if(handover&&packComplete){
    if(!issued)corrections.push('finishPack')
    if(available&&now>=slot.start&&open.length&&open.every(l=>l.canIssue))actions.push('issue')
  }
  const items=lines.map(l=>{
    const actions=[],corrections=[]
    if(handover){
      if(!packComplete&&!issued){
        if(l.packed)corrections.push('pack')
        else if(available)actions.push('pack')
      }
      if(l.issued>l.returned)actions.push('return')
      if(l.issued&&!l.returned)corrections.push('issue')
      if(l.lastStep==='return'||(!l.lastStep&&l.returned&&!l.checked&&!l.failed))corrections.push('return')
    }
    if(inspect&&l.returned){
      const last=l.lastStep??(l.failed?'check':l.cleared?'release':l.checked?'check':null)
      if(last==='check'||last==='release')corrections.push(last)
      if(l.returned>l.checked&&!l.failed)actions.push('check')
      if(l.checked>l.cleared&&!l.failed)actions.push('release')
    }
    const limits={return:l.issued-l.returned,check:l.returned-l.checked,release:l.checked-l.cleared}
    return {id:l.positionId,issued:!!l.issued,name:itemName(l),inventory:l.inventory,packed:!!l.packed,actions,corrections,
      bulk:l.mode==='bulk',part:l.part,held:l.held,returned:l.returned,cleared:l.cleared,limits,at:l.materialAt,
      location:locations(l),
      condition:materialLabel(l.failed?'Beanstandet':l.cleared===l.held?'Freigegeben':
        l.returned&&l.returned<l.held?'Teilrücknahme':limits.check?'Zurückgegeben':limits.release?'Geprüft':
        l.issued?'Ausgegeben':packComplete?'Packliste abgeschlossen':l.packed?'Gepackt':'Eingeplant')}
  })
  const title=models[o.model]+' · '+(slot.delivery?'Lieferung mit Aufbau':'Selbstabholung')
  const summary=title+' · '+ref+' · Stand '+version+'\n'
  const list=returnedOnly=>items.flatMap((item,i)=>{
    const l=lines[i]
    if(returnedOnly&&!l.returned)return []
    const id=item.bulk?item.inventory+' · '+item.part:item.inventory||'Inventarnummer fehlt'
    return [[(returnedOnly?l.returned:l.held)+' × '+item.name,id,
      returnedOnly?'zurück am '+stamp(l.returnedAt):l.packed?'gepackt':'offen'].join(' · ')]
  }).join('\n')
  const appointment=(key,range)=>slot.plan?dayOf(slot[key]).split('-').reverse().join('.')+' · '+
    slot.plan[range]+(slot.plan[key]?' · '+slot.plan[key]:''):stamp(slot[key])+
    (slot.delivery?' bis '+stamp(slot[key]+7200000):'')
  const outbound=(slot.delivery?'Lieferung mit Aufbau':'Übergabe')+' '+appointment('start','pickup')
  const inbound=(slot.collection?'Rückholung mit Abbau':'Rücknahme')+' '+appointment('end','back')
  const previews={}
  if(packComplete)previews.pickup=summary+outbound+'\n'+list(false)
  if(returned)previews.return=summary+inbound+'\n'+list(true)+'\n'+(sum(lines,'issued')-returned)+
    ' noch beim Kunden.\nKeine Kautionsfreigabe durch die Rücknahme.'
  return {ref,version,title,items,actions,corrections,previews,resumeStep,delivery:slot.delivery,
    status:sum(lines,'cleared')===total?'Wieder eingelagert':lines.some(l=>l.failed)?'Beanstandung':
      returned===total?(sum(lines,'checked')===total?'Freigabe offen':'Kontrolle offen'):
      returned?'Teilrücknahme':issued?'Ausgegeben':packComplete?'Packen abgeschlossen':
      items.filter(l=>l.packed).length+' von '+items.length+' Positionen gepackt',
    message:o.bookingPending?'Buchung zuerst abgleichen. Packen und Ausgabe gesperrt.':o.conflict?'Konflikt · Verfügbarkeit klären.':outbound+' · '+inbound,
    payment:!o.bookingPending&&o.testPhase==='booked'?'Miete offen · Testkarte eingerichtet':'Separat prüfen',
    deposit:'Separat prüfen · keine automatische Freigabe'}
}

export function materialCommand({itemIds,inspection,...command}){
  if(itemIds.length)command.positionIds=itemIds
  return {...command,...inspection}
}
