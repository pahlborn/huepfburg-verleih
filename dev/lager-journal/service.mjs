import {previewAt} from './adapter.mjs'
import {check,date} from './inspection.mjs'
import {local,midnight} from '../lager/berlin.mjs'
import {pack} from '../lager/catalog.mjs'
import {currentBomVersion,withCurrentBom} from '../lager/current-bom.mjs'

const revision='R02'
function result(journal,input,status) {
  const {scenario={},query=''}=input
  const asOf=date(scenario.asOf ?? local(Date.now()).slice(0,10))
  const day=midnight(asOf)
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
  const preview=previewAt({snapshot},view)
  const physical=previewAt({snapshot},{asOf,from:day,to:day+1,request:{ref:'DEV',selection:{extra}}})
  const summary={}
  const matches=[]
  const term=query.trim().toLocaleLowerCase('de')
  for (const {id,name,number,target=null,minimum=null} of articles) {
    const row=preview.rows.find(r=>r.id===id)
    const {stock:total,free:ready}=physical.rows.find(r=>r.id===id).segments[0]
    const free=!row.known || row.segments.some(s=>s.free===null) ? null :
      row.continuity ? row.continuity.ids?.length ?? null : Math.min(...row.segments.map(s=>s.free))
    summary[id]={total,target,ready,minimum,free,warning:minimum!==null && ready!==null && ready<minimum}
    if ([id,name,number,...row.parts.flatMap(p=>[p.id,p.inventory])].some(x=>x?.toLocaleLowerCase('de').includes(term)))
      matches.push(id)
  }
  return {ok:true,revision,status,...data,catalog,scenario:{...window,...data.scenario},preview,summary,matches}
}

export function execute(journal,input) {
  const {action,events}=input
  if (action==='read') return result(journal,input,'read')
  check(action==='write' || action==='preview','Unbekannte Aktion.')
  const simulate=action==='preview'
  return journal.batch('local',events,simulate,created=>
    result(journal,input,simulate?'preview':created?'saved':'duplicate'))
}
