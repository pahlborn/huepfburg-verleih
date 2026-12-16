import {stateLabel} from '../shared.mjs'
export const label=p=>p.checkStatus==='Heute fällig'?'Am Stichtag fällig':p.checkStatus
const needsCheck=p=>p.state!=='retired'&&!['Geprüft','Prüffrei'].includes(p.checkStatus)

// Select the displayed values from D01. Stock, eligibility and warnings come from A.
export function rowsOf(data){
  return data.catalog.articles.map(article=>{
    const {id}=article
    const parts=data.scenario.stock[id]??[]
    const summary=data.summary[id]
    const row=data.preview.rows.find(r=>r.id===id)
    if(!row||!summary||!row.segments.length) throw Error('Artikelansicht unvollständig.')
    const {segments}=row
    const first=segments.find(s=>s.missing>0)
    const greatest=segments.toSorted((a,b)=>b.missing-a.missing)[0]
    const flags=[...new Set(parts.flatMap(p=>[
      ...(p.state!=='ready'?[stateLabel(p.state)]:[]),...(needsCheck(p)?[label(p)]:[])
    ]))]
    const [status,tone]=summary.total==null?['Unbekannt','neutral']:first?['Engpass','bad']:
      flags.length?[flags.join(' · '),'warn']:summary.total===0?['Kein Bestand','neutral']:
      summary.free==null?['Ungeklärt','neutral']:summary.free===0?
        [segments.some(s=>s.loss>0&&s.free===0)?'Nicht einsatzbereit':'Voll belegt','warn']:['Verfügbar','good']
    return {...row,article,parts,first,summary,missing:greatest.missing,status,tone}
  })
}
export function selectRows(rows,query,criterion){
  const search=query.trim().toLocaleLowerCase('de')
  return rows.filter(({article:a,parts,first,summary})=>
    [a.name,a.number,a.kind,...parts.map(p=>p.inventory)].join(' ').toLocaleLowerCase('de').includes(search)&&
    (criterion==='all'||criterion===a.mode||criterion==='short'&&first||
      criterion==='check'&&parts.some(needsCheck)||criterion==='unknown'&&summary.total==null||
      criterion==='warning'&&summary.warning))
}
export function spotlight(rows){
  return rows.filter(r=>r.first).sort((a,b)=>a.first.from-b.first.from)[0]??
    rows.find(r=>r.segments.some(s=>s.bound>0))
}
