import {preview} from '../lager/engine.mjs'
import {local} from '../lager/berlin.mjs'
import {check} from './inspection.mjs'

// Snapshot values are authoritative. A caller supplies only the time window,
// request and simulated existing commitments, never stock or inspection results.
export function exportAt(journal,scenario) {
  const snapshot=journal.snapshot(scenario.asOf)
  check(local(scenario.from).slice(0,10)>=scenario.asOf,'Der Packbeginn liegt vor dem Bestandsstichtag.')
  for (const a of snapshot.catalog.articles) {
    const rule=a.inspection
    if (rule) Object.assign(rule,{
      value:rule.months ?? rule.days ?? rule.uses,
      unit:rule.months?'Monate':rule.days?'Tage':rule.count==='day'?'Miettage':'Vermietungen'
    })
  }
  const projected={...structuredClone(scenario),...snapshot.scenario}
  projected.losses ??= []
  for (const [id,parts] of Object.entries(projected.stock)) {
    for (const p of parts) {
      if (p.needsCheck || p.checkStatus==='Nutzungsgrenze erreicht') {
        projected.losses.push({id,part:p.id,qty:p.qty,from:scenario.from,to:scenario.to,reason:p.checkStatus})
      }
    }
  }
  return {...snapshot,scenario:projected}
}

// D01's engine only understands calendar deadlines. A usage-only policy has
// no calendar restriction. The temporary engine copy skips only its date
// gate. All missing, failed or exhausted proofs block the respective unit.
// Never publish a made-up date or replace the actual policy in the result.
export function previewAt(journal,scenario) {
  const data=exportAt(journal,scenario)
  const input=structuredClone(data)
  const usageOnly=new Map()
  for (const a of input.catalog.articles) {
    const rule=a.inspection
    if (!rule?.uses || rule.months || rule.days) continue
    usageOnly.set(a.id,rule)
    a.inspection=null
    for (const p of input.scenario.stock[a.id] ?? []) {
      if (p.checkStatus!=='Geprüft' && !p.needsCheck && p.checkStatus!=='Nutzungsgrenze erreicht')
        input.scenario.losses.push({id:a.id,part:p.id,qty:p.qty,from:scenario.from,to:scenario.to,reason:p.checkStatus})
    }
  }
  const result=preview(input.scenario,input.catalog)
  for (const row of result.rows) {
    if (usageOnly.has(row.id)) row.article.inspection=usageOnly.get(row.id)
    for (const p of row.parts) {
      if (usageOnly.has(row.id) || p.needsCheck || p.checkStatus==='Nutzungsgrenze erreicht') {
        p.inspectionLabel=p.checkStatus
        p.checked=['Geprüft','Prüffrei'].includes(p.checkStatus)
      }
    }
    for (const seg of row.segments) {
      if (seg.checked===null) continue
      const invalid=row.parts.filter(p=>p.state!=='retired' && p.bought<=local(seg.from).slice(0,10) &&
        (usageOnly.has(row.id) ? !p.checked && p.result!=='fail' :
          (p.needsCheck || p.checkStatus==='Nutzungsgrenze erreicht') &&
          (row.article.inspection===null && p.result!=='fail' ||
            p.result==='pass' && p.due>local(seg.from).slice(0,10))))
      seg.checked-=invalid.reduce((n,p)=>n+p.qty,0)
    }
  }
  return result
}
