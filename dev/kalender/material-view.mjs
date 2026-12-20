import {materialLabel} from '../material-label.mjs'
import {stamp,itemName,dayOf} from './common.mjs'

// #72 owns the transitions. This projection only selects controls for the supplied snapshot.
export function hasCycle(o){
  return o.status==='booked' && o.model==='M' && o.kit && !!o.slot &&
    typeof o.packComplete==='boolean' && o.lines.length===3 &&
    o.lines.every(l=>l.held===1&&l.part&&l.positionId===JSON.stringify([o.ref,l.part])&&l.packed!=null) &&
    new Set(o.lines.map(l=>l.positionId)).size===3
}
export function materialView(o,rights,now){
  if(!hasCycle(o))return null
  const {ref,version,slot,lines,packComplete}=o
  const handover=rights.includes('handover'),inspect=rights.includes('inspect')
  const complete=lines.every(l=>l.packed)
  const issued=lines.some(l=>l.issued)
  const available=!o.bookingPending && !o.conflict && now<slot.end && !o.pendingPlan
  const actions=[],corrections=[]
  if(handover&&available&&complete&&!packComplete&&!issued)actions.push('finishPack')
  const open=lines.filter(l=>!l.issued)
  const returned=lines.filter(l=>l.returned).length
  const resumeStep=returned===lines.length?'storage':returned?'return':
    packComplete&&open.length?'handover':issued?'return':'pack'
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
      if(l.issued&&!l.returned){
        actions.push('return')
        corrections.push('issue')
      }
      if(l.returned&&!l.checked&&!l.failed)corrections.push('return')
    }
    if(inspect&&l.returned){
      if(l.cleared)corrections.push('release')
      else if(l.checked||l.failed){
        corrections.push('check')
        if(!l.failed)actions.push('release')
      }else actions.push('check')
    }
    return {id:l.positionId,issued:!!l.issued,name:itemName(l),inventory:l.inventory,packed:!!l.packed,actions,corrections,
      location:l.issued&&!l.returned?'Beim Kunden':l.returned&&!l.cleared?'Rücknahme':'Lager',
      condition:materialLabel(l.failed?'Beanstandet':l.cleared?'Freigegeben':l.checked?'Geprüft':
        l.returned?'Zurückgegeben':l.issued?'Ausgegeben':packComplete?'Packliste abgeschlossen':l.packed?'Gepackt':'Eingeplant')}
  })
  const title='Mini-Zirkus · '+(slot.delivery?'Lieferung':'Selbstabholung')
  const summary=title+' · '+ref+' · Stand '+version+'\n'
  const list=describe=>items.map((item,index)=>[item.name,item.inventory||'Inventarnummer fehlt',
    describe(lines[index])].join(' · ')).join('\n')
  const appointment=(key,range)=>slot.plan?dayOf(slot[key]).split('-').reverse().join('.')+' · '+
    slot.plan[range]+(slot.plan[key]?' · '+slot.plan[key]:''):stamp(slot[key])
  const previews={pickup:summary+'Übergabe '+appointment('start','pickup')+'\n'+list(l=>l.packed?'gepackt':'offen')}
  if(lines.some(l=>l.returned))previews.return=summary+list(l=>l.returned?
    'zurück'+(l.returnedAt?' am '+stamp(l.returnedAt):''):l.issued?'noch beim Kunden':'nicht ausgegeben')+
    '\nKeine Kautionsfreigabe durch die Rücknahme.'
  return {ref,version,title,items,actions,corrections,previews,resumeStep,
    status:lines.every(l=>l.cleared)?'Wieder eingelagert':returned===lines.length?
      (lines.some(l=>l.failed)?'Beanstandung':lines.every(l=>l.checked)?'Freigabe offen':'Kontrolle offen'):
      returned?'Teilrücknahme':
      issued?'Ausgegeben':packComplete?'Packen abgeschlossen':items.filter(l=>l.packed).length+' von 3 gepackt',
    message:o.bookingPending?'Buchung zuerst abgleichen. Packen und Ausgabe gesperrt.':o.conflict?'Konflikt · Verfügbarkeit klären.':'Übergabe '+appointment('start','pickup')+' · Rücknahme '+appointment('end','back'),
    payment:!o.bookingPending&&o.testPhase==='booked'?'Miete offen · Testkarte eingerichtet':'Separat prüfen',
    deposit:'Separat prüfen · keine automatische Freigabe'}
}

export function materialCommand({itemIds,inspection,...command}){
  if(itemIds.length)command.positionIds=itemIds
  return {...command,...inspection}
}
