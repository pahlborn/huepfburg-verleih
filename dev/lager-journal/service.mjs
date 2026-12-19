import {previewAt} from './adapter.mjs'
import {check,date} from './inspection.mjs'
import {local,midnight} from '../lager/berlin.mjs'
import {continuousAvailability} from '../lager/engine.mjs'
import {pack} from '../lager/catalog.mjs'
import {currentBomVersion,withCurrentBom} from '../lager/current-bom.mjs'

const revision='R02'
// The report date controls the displayed stock, not the proof in every
// rental interval. Replay on actual change days, never in fixed 24h steps.
function periodPreview(journal,view,report,day) {
  const {from,to,asOf}=view
  check(Number.isSafeInteger(from) && Number.isSafeInteger(to) && to>from,
    'Das Ende muss nach dem Packbeginn liegen.')
  const start=local(from).slice(0,10)
  const cuts=journal.changeDates(start,local(to-1).slice(0,10)).map(midnight)
  if (start===asOf && !cuts.length) return previewAt(report,view)
  // Every interval must include the same requested and bound article IDs,
  // even when an article has not yet been registered on the report day.
  const bindings=(view.bindings ?? []).filter(b=>b.ref!==view.request.ref &&
    b.from<to && (b.to==null || b.to>from))
  const selection=view.request.selection
  const ids=new Set(pack(report.snapshot().catalog,selection).lines.map(line=>line.id))
  for (const binding of bindings) for (const {id} of binding.items) {
    if (!ids.has(id)) selection.extra.push({id,qty:0})
    ids.add(id)
  }
  const display=previewAt(report,{...view,bindings:[],from:day,to:day+1})
  const intervals=[from,...cuts].map((time,index)=>{
    const date=local(time).slice(0,10)
    const snapshot=()=>{
      const data=journal.snapshot(date)
      data.catalog=withCurrentBom(data.catalog)
      return data
    }
    return previewAt({snapshot},{...view,asOf:date,from:time,to:cuts[index]??to})
  })
  for (const row of display.rows) {
    const slices=intervals.map(interval=>interval.rows.find(r=>r.id===row.id))
    row.segments=slices.flatMap(r=>r.segments)
    row.bindings=bindings.flatMap(({ref,from,to,items})=>
        items.filter(item=>item.id===row.id).map(item=>({...item,ref,from,to})))
    const supplied=(view.losses ?? []).filter(l=>l.id===row.id)
    row.losses=[...supplied,...slices.flatMap(r=>r.losses.slice(supplied.length))]
    if (row.continuity || slices.some(r=>r.continuity)) {
      // Continuous assignment is a property of the whole rental.
      for (const segment of row.segments) {
        segment.eligible ??= null
        segment.issues=segment.issues.filter(x=>!['Durchgängige Inventarzuordnung ungeklärt',
          'Zu wenige durchgängig verfügbare Exemplare'].includes(x))
      }
      row.continuity=continuousAvailability(row.segments,row.need)
    }
    row.firstShortage=row.segments.find(s=>s.missing>0)?.from ?? null
    const {leadHours,checkHours}=view
    row.orderBy=row.firstShortage!=null && [leadHours,checkHours].every(h=>Number.isFinite(h)&&h>=0)
      ? row.firstShortage-(leadHours+checkHours)*3600000 : null
  }
  return display
}

function result(journal,input,status) {
  const {scenario={},query=''}=input
  const asOf=date(scenario.asOf ?? local(Date.now()).slice(0,10))
  const day=midnight(asOf)
  const stockVersion=journal.version()
  const data=journal.snapshot(asOf)
  const catalog=withCurrentBom(data.catalog)
  const snapshot=()=>structuredClone({...data,catalog})
  const request=structuredClone(scenario.request ?? {ref:'DEV',selection:{}})
  const selection=request.selection ??= {}
  if (['M','P','C'].includes(selection.model)) selection.version ??= currentBomVersion
  const {articles}=catalog
  const extra=articles.map(a=>({id:a.id,qty:0}))
  const from=scenario.from ?? day
  const window={...scenario,asOf,from,to:scenario.to ?? from+3600000,request}
  // Include inventory rows even in an empty request, without adding demand.
  const selected=new Set(pack(catalog,selection).lines.map(line=>line.id))
  const view=structuredClone(window)
  view.request.selection.extra=[...(selection.extra ?? []),...extra.filter(x=>!selected.has(x.id))]
  const preview=periodPreview(journal,view,{snapshot},day)
  const physical=previewAt({snapshot},{asOf,from:day,to:day+1,request:{ref:'DEV',selection:{extra}}})
  const summary={}
  const matches=[]
  const term=query.trim().toLocaleLowerCase('de')
  for (const {id,name,number,barcode,manufacturer,target=null,minimum=null} of articles) {
    const row=preview.rows.find(r=>r.id===id)
    const {stock:total,free:ready}=physical.rows.find(r=>r.id===id).segments[0]
    const free=row.segments.some(s=>s.free===null) ? null :
      row.continuity ? row.continuity.ids?.length ?? null : Math.min(...row.segments.map(s=>s.free))
    summary[id]={total,target,ready,minimum,free,warning:minimum!==null && ready!==null && ready<minimum}
    if ([id,name,number,barcode,manufacturer,...row.parts.flatMap(p=>[p.id,p.inventory])].some(x=>x?.toLocaleLowerCase('de').includes(term)))
      matches.push(id)
  }
  check(journal.version()===stockVersion,'Der Bestand wurde inzwischen geändert. Bitte neu laden.')
  return {ok:true,revision,status,stockVersion,...data,catalog,scenario:{...window,...data.scenario},preview,summary,matches}
}

export function execute(journal,input,actor='local') {
  const {action,events}=input
  if (action==='read') return result(journal,input,'read')
  check(action==='write' || action==='preview','Unbekannte Aktion.')
  const simulate=action==='preview'
  return journal.batch(actor,events,simulate,(created,originalVersion)=>{
    const data=result(journal,input,simulate?'preview':created?'saved':'duplicate')
    if(simulate) data.stockVersion=originalVersion
    return data
  },input.stockVersion)
}
