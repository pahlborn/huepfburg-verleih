import {catalog} from '../lager/catalog.mjs'
import {scenarios} from '../lager/data.mjs'
import {local,midnight} from '../lager/berlin.mjs'
import {preview} from '../lager/engine.mjs'
import {checkLabel, stateLabel} from './shared.mjs'

const source = id => structuredClone(scenarios.find(s=>s.id===id))
const lot = (id,qty,state='ready',due='2027-12-01',inventoryNumber) =>
  ({id,qty,bought:'2027-01-15',state,last:'2027-06-01',result:'pass',due,inventoryNumber})
const modelLink = (id,name,qty,purpose,compatibleOnly=false) => ({type:'model',id,name,qty,purpose,compatibleOnly})

export function fixture(id='R6') {
  const scenario=source(id)
  const data={catalog:structuredClone(catalog),scenario,locations:[],movements:[],inspections:[]}
  data.catalog.articles = data.catalog.articles.filter(a=>!['X','g1','g2'].includes(a.id))
  data.catalog.models=data.catalog.models.filter(m=>m.id!=='X')
  const article=id=>data.catalog.articles.find(a=>a.id===id)
  const models=['M','P','C']
  article('mat').assignments=[
    {type:'set',id:'S1',name:'Safety-Set 1',qty:1,purpose:'Einstieg je Modell',compatibleOnly:true},
    ...models.map((k,i)=>modelLink(k,article(k).name,[5,6,6][i],'Einstieg'))
  ]
  article('vest').assignments=models.map(k=>modelLink(k,article(k).name,2,'Aufsicht'))
  article('cable').assignments=models.map(k=>modelLink(k,article(k).name,1,'Stromversorgung',true))
  // Fiktive Stammdaten der Pflegeansicht. Die versionierten Stücklisten bleiben unberührt.
  for(const a of data.catalog.articles) {
    if (a.inspection===undefined && !['water','noise','mat'].includes(a.id)) a.inspection={value:6,unit:'Monate'}
  }
  Object.assign(scenario.stock, {
    M:[lot('mini-a',1,'ready',undefined,'M-01'),lot('mini-b',1,'defect',undefined,'M-02')],
    P:[lot('party',1,'ready',undefined,'P-01')],
    C:[lot('clown',1,'ready',undefined,'C-01')],
    wind:[{...lot('wind-1',1,'ready','2027-06-10','W-01'),bought:'2026-11-15',last:'2026-12-10'}],
    vest:[{id:'westen',qty:12,bought:'2027-01-15',state:'ready'}],
    cable:[{...lot('kabel',3,'ready','2027-06-09'),bought:'2026-11-15',last:'2026-12-09'}],noise:[]
  })
  for(const [articleId,parts] of Object.entries(scenario.stock)){
    for(const p of parts){
      const base={articleId,part:p.id}
      if(articleId==='mat') data.locations.push({...base,site:'Garage',place:'Regal 2 / Fach 3',qty:6},
        {...base,site:'Anhänger',place:'Fach 1',qty:5})
      else data.locations.push({...base,site:'Garage',place:'Regal 1',qty:p.qty})
      data.movements.push({...base,id:articleId==='mat'?'WE-01':'start-'+p.id,kind:'in',date:p.bought,qty:p.qty,reason:articleId==='mat'?'Zugang zum Beispielbestand':'Erstbestand'})
      if(p.last) data.inspections.push({...base,part:article(articleId).mode==='bulk'?null:p.id,
        date:p.last,result:p.result,due:p.due})
    }
  }
  return data
}

export function changeCase(data,id){
  const {bindings,losses,request,title,description}=source(id)
  Object.assign(data.scenario,{id,bindings,losses,request,title,description})
}

// Ask the original preview for the full catalogue, including rows without demand.
// Keep existing requests and never compute availability from journal entries.
function stockAt(stock,inspections,day){
  const copy=structuredClone(stock)
  for(const [id,parts] of Object.entries(copy)){
    for(const part of parts){
      const history=inspections.filter(i=>i.articleId===id && (i.part==null||i.part===part.id))
      if(!history.length) continue
      // Insertion order breaks ties for a repeated inspection on the same day.
      const record=history.findLast(i=>i.date<=day)
      Object.assign(part,{last:record?.date,result:record?.result,due:record?.due})
    }
  }
  return copy
}

const needsCheck=p=>p.state!=='retired'&&!p.checked

export function overview({scenario,catalog,inspections}){
  const {request}=scenario
  const extra=[...(request.selection.extra??[]), ...catalog.articles.map(({id})=>({id,qty:0}))]
  const {asOf,from,to,stock}=scenario
  const read=(day,start,end)=>preview({...scenario,from:start,to:end,
    stock:stockAt(stock,inspections,day),
    request:{...request,selection:{...request.selection,extra}}},catalog).rows
  // The reference engine accepts one inspection per position. Keep the report
  // date separate from the rental interval and pass each revision to preview.
  const rows=read(asOf,from,to)
  const changes=[...new Set(inspections.map(i=>midnight(i.date)))]
    .filter(t=>t>from&&t<to).sort((a,b)=>a-b)
  const intervals=[from,...changes].map((t,index)=>
    read(local(t).slice(0,10),t,changes[index]??to))
  for(const row of rows){
    row.segments=intervals.flatMap(batch=>batch.find(r=>r.id===row.id).segments)
    row.firstShortage=row.segments.find(s=>s.missing>0)?.from??null
  }
  return rows.map(row=>{
    const pick=(key,fn)=>row.segments.some(s=>s[key]==null)?null:fn(...row.segments.map(s=>s[key]))
    const stock=row.segments[0].stock,free=pick('free',Math.min),missing=pick('missing',Math.max)
    const flags=[...new Set(row.parts.flatMap(p=>[
      ...(p.state!=='ready'?[row.parts.some(q=>q.state!==p.state)?stateLabel(p.state)+' ('+p.qty+')':stateLabel(p.state)]:[]), ...(needsCheck(p)?[checkLabel(p)]:[])
    ]))]
    const [status,tone]=stock===null?['Unbekannt','neutral']:missing>0?['Engpass','bad']:
      flags.length?[flags.join(' · '),'warn']:stock===0?['Kein Bestand','neutral']:
      free===0?[row.segments.some(s=>s.free===0&&s.loss>0)?'Nicht einsatzbereit':'Voll belegt','warn']:['Verfügbar','good']
    return {...row,stock,free,missing,status,tone}
  })
}
export function matches(row,query,criterion){
  const {article:a,parts}=row
  const index=[a.name,a.number,a.kind,...parts.map(p=>p.inventoryNumber)].join(' ').toLowerCase()
  return index.includes(query.trim().toLowerCase()) && (
    criterion==='all'||criterion===a.mode||criterion==='short'&&row.missing>0||
    criterion==='check'&&parts.some(needsCheck)||criterion==='unknown'&&row.stock===null)
}
