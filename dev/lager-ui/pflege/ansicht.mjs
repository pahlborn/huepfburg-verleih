import {materialView} from './material.mjs'
import {supported,roles} from './erfassung.mjs'
import {esc,local} from '../shared.mjs'

const paths = {
  layers:'M2 7 12 2l10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5',
  reset:'M3 11a9 9 0 1 1 2.5 7M3 4v7h7',
  plus:'M5 12h14M12 5v14', arrow:'m9 6 6 6-6 6',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 5 5',
  date:'M3 6h18v15H3z M7 3v5M17 3v5M3 11h18',
  alert:'M10.3 4a2 2 0 0 1 3.4 0L22 18q1 3-2 3H4q-3 0-2-3z M12 10v4m0 3v.2',
  ok:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12l3 3 7-7',
  castle:'M2 21V4h3v3h2V4h2v7h6V4h2v3h2V4h3v17h-8v-4a2 2 0 0 0-4 0v4zM5 14v2m14-2v2',
  vest:'M9 3H5v4l-3 4v10h20V11l-3-4V3h-4l-3 8zM12 11v10M3 14h18M3 17h18',
  drum:'M21 11a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 11a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM8 19l-3 3m11-3 3 3',
  wind:'M2 12h16a3 3 0 1 0-3-3M4 8h5a2.5 2.5 0 1 0-2.5-2.5M5 16h9a3 3 0 1 1-3 3',
  water:'M12 2Q5 10 5 14a7 7 0 1 0 14 0q0-4-7-12zM9 14q0 3 3 3',
  box:'M3 7 12 2l9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 5l9 5v4',
}
export const icon = (id,size=19) => `<svg width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`
const day = d=>d.slice(0,10).split('-').reverse().join('.')
const time = ms=>local(ms).slice(11)
const tone = s=>s.missing==null?'unknown':s.missing?'short':s.free?'free':'full'

function period({from,to,asOf}){
  const compact = globalThis.matchMedia?.('(max-width:767px)').matches
  const start = day(local(from)), end = day(local(to))
  return `<details class="dates" ${compact?'':'open'}><summary>${icon('date')} Zeitraum und Bestandsstichtag
    <small>${start} · ${time(from)} bis ${start===end?'':end+' · '}${time(to)} Uhr<br>Bestandsstichtag ${esc(day(asOf))}</small>
    </summary>
    <div><form id="period">
      <label>Von<input type="datetime-local" name="from" required value="${local(from)}"></label>
      <label>Bis (exklusiv)<input type="datetime-local" name="to" required value="${local(to)}"></label>
      <label>Bestandsstichtag<input type="date" name="asOf" required value="${esc(asOf)}"></label>
      <button class="btn">Anzeigen</button>
    </form><div id="period-error" role="alert"></div></div>
  </details>`
}

// The preview already separates articles and creates segments at every boundary.
// Group its active lots for display only. Keep the service's free/shortage values.
function involvement(row,segment,articles){
  const amounts=new Map()
  for(const {ref,from,to,qty} of row.bindings){
    if(from<=segment.from && (to==null || segment.from<to))
      amounts.set(ref,(amounts.get(ref)??0)+qty)
  }
  return segment.refs.map(ref=>{
    const name=articles.find(a=>a.id===ref)?.name??ref
    return esc(name)+(amounts.has(ref)?' ('+amounts.get(ref)+')':'')
  })
}

function focusCard(mat,scenario,articles){
  const {segments,article} = mat
  const peak=segments.find(s=>s.missing>0) || segments.find(s=>s.free===0) || segments[0]
  const {from,to} = scenario
  const sameDay=day(local(from))===day(local(to))
  const stamp=ms=>(sameDay?'':day(local(ms))+' ')+time(ms)
  const when=stamp(peak.from)+'–'+stamp(peak.to)+' Uhr'
  const involved=involvement(mat,peak,articles).join(' und ')
  const heading=peak.missing==null?'Bestand unbekannt':peak.missing>0?
    `${peak.missing} ${peak.missing===1?'Stück fehlt':'Stück fehlen'}`:peak.free===0?'0 frei · keine Fehlmenge':'Kein Engpass'
  const pieces=segments.map(s=>`<span class="${tone(s)}" style="flex:${s.to-s.from}"></span>`).join('')
  const keys={free:'Frei',full:'0 frei',short:'Fehlmenge',unknown:'Unbekannt'}
  return `<button class="overview panel ${tone(peak)}" data-action="detail" data-id="${esc(article.id)}">
    <span class="overview-text">
      <span class="headline">${icon(peak.missing!==0?'alert':'ok',21)} ${esc(article.name)} · ${heading}</span>
      <b>${peak.missing>0?'Erster Engpass · ':''}${when}</b>
      <span>${involved || (peak.need?'Bedarf '+peak.need:'Keine Belegung')}${peak.loss?' · '+peak.loss+(peak.issues.includes('Defekt')?' defekt':' ausgefallen'):''}</span>
    </span>
    <span class="graph">
      <span class="axis"><span>${stamp(from)}</span><span>${stamp(to)}</span></span>
      <span class="bars">${pieces}</span>
      <span class="legend">${Object.entries(keys).filter(([id])=>segments.some(s=>tone(s)===id)).map(([id,label])=>`<span><i class="${id}"></i>${label}</span>`).join('')}</span>
    </span>
    <span class="open-link">${peak.missing>0?'Engpass':'Belegung'} ansehen ${icon('arrow',17)}</span>
  </button>`
}

function articleRow({article:a,summary,missing,status,tone}){
  const symbol=({mat:'layers',vest:'vest',wind:'wind',water:'water',cable:'drum'})[a.id] || (a.kind==='Hüpfburg'?'castle':'box')
  const count=(label,n)=>`<span class="metric"><small>${label}</small>${n==null?'<em>Unbekannt</em>':n}</span>`
  return `<button class="stock-row" data-action="detail" data-id="${esc(a.id)}">
    <span class="product"><i class="art-icon ${symbol}">${icon(symbol,22)}</i>
      <span><strong>${esc(a.name)}</strong><small>${esc(a.number)} · ${a.mode==='bulk'?'Menge · '+esc(a.unit):'Einzelstücke'}</small></span>
    </span>
    ${count('Gesamtbestand',summary.total)}${count('Mindestens frei',summary.free)}${count('Größte Fehlmenge',missing)}
    <span class="condition ${esc(tone)}">${esc(status)}</span>
    ${icon('arrow')}${warning(summary)}
  </button>`
}

import {texte as t} from './texte.mjs'
import {label,spotlight,selectRows,zeroReason} from './model.mjs'
import {date,stateLabel} from '../shared.mjs'
import {titles} from './formulare.mjs'

const btn=(action,title,primary=false)=>`<button class="btn${primary?' primary':''}" data-action="${action}">${title}</button>`
const formButton=(kind,primary=false)=>btn(kind,titles[kind],primary)
const warning=s=>s.warning?`<span class="minimum-note">${esc(t.warning(s.ready,s.minimum))}</span>`:''
export const options=(items,key)=>items.map(([id,text])=>`<option value="${esc(id)}" ${id===key?'selected':''}>${esc(text)}</option>`).join('')
const value=n=>n??t.unknown

export function header(label){
  return `<header class="mast pflege-header"><div class="wrap">
    <strong>${icon('layers',30)} Ahlborn <span>Vermietung</span></strong>
    <span class="sample">${esc(label)}</span>
    ${btn('help',t.help)}${btn('reload','Neu laden')}
  </div></header>`
}

export function listing({rows,query,criterion}){
  const found=selectRows(rows,query,criterion)
  if(!found.length) return `<div class="pflege-empty"><p role="status">${t.noResults}</p>${btn('clear','Alle Artikel zeigen')}</div>`
  return `<div class="stock-columns" aria-hidden="true"><span>Artikel (${found.length})</span><span>${t.stock}</span><span>${t.free}</span><span>${t.shortage}</span><span>Status</span></div>
    <span class="sr-count" role="status">${found.length} Artikel gefunden</span>
    ${found.map(articleRow).join('')}`
}

export function overview(view,controls=''){
  const {data,rows,query,criterion}=view
  const filters=[['all','Alle Artikel'],['short','Engpässe'],['warning','Unter Mindestbestand'],['check','Prüfbedarf'],
    ['single','Einzelstücke'],['bulk','Mengenartikel'],['unknown','Bestand unbekannt']]
  const focus=spotlight(rows)
  const needs=rows.filter(r=>r.need!=null&&r.need!==0).map(r=>esc(r.article.name)+' · '+(r.need??'ungeklärt'))
  const issues=data.preview.issues.map(esc)
  const {roles,equipment}=data.catalog
  const gaps=[]
  if(roles){
    for(const [key,name] of Object.entries({M:'Mini-Zirkus',P:'Partyburg',C:'Clown Standard'})){
      if(!roles[key]) gaps.push(name)
      else for(const [slot,label] of [['bag','Tasche'],['fan','Gebläse']])
        if(!equipment.some(x=>x.model===key&&x.slot_id===slot)) gaps.push(name+' · '+label)
    }
    for(const [key,name] of Object.entries({mat:'Matten',vest:'Warnwesten',wind:'Windmesser',noise:'Schallschutz'}))
      if(!roles[key]) gaps.push(name)
  }
  return `<div class="home-top"><h1>Lagerverwaltung</h1>${btn('new','Bisherige Maske')}${rows.length?btn('capture-new',titles.new,true):''}</div>
    ${period(data.scenario)}
    ${rows.length&&gaps.length?`<details class="pflege-note" data-gaps><summary>Offene Zuordnungen für Buchungen (${gaps.length})</summary><p>${gaps.join(' · ')}</p></details>`:''}
    ${rows.length?`${controls}
    ${needs.length||issues.length?`<div class="pflege-note" role="status"><b>Bedarf</b> · ${needs.join(' / ')} ${issues.join(' · ')}</div>`:''}
    ${focus?focusCard(focus,data.scenario,data.catalog.articles):''}
    <section class="panel inventory">
      <div class="tools pflege-tools"><h2>Artikelübersicht</h2>
      <label>${icon('search')}<input type="search" id="query" aria-label="Artikel suchen" placeholder="Name oder Nummer" value="${esc(query)}"></label>
      <select id="criterion" aria-label="Artikel filtern">${options(filters,criterion)}</select></div>
      <div id="listing">${listing(view)}</div>
    </section>`:`<section class="panel inventory pflege-empty"><h2>${t.empty}</h2><p>${t.emptyHint}</p>${btn('capture-new',titles.new,true)}</section>`}`
}

const group=(title,actions,body)=>`<section class="panel"><div class="d-head"><h2>${title}</h2><div class="pflege-actions">${actions}</div></div>${body}</section>`
const list=(items,render,empty='Keine Einträge')=>items.length?
  `<ul class="pflege-events">${items.map((item,i)=>'<li>'+render(item,i)+'</li>').join('')}</ul>`:`<p>${empty}</p>`
const fields=(pairs,cls='')=>`<dl class="${cls}">${pairs.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`
const money=n=>n==null?'Offen':(n/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
export const ruleText=r=>{
  if(!r) return r===null?'Prüffrei':'Ungeklärt'
  return [r.months&&r.months+' Mon.',r.days&&r.days+(r.days===1?' Tag':' Tage'),r.uses&&r.uses+(r.count==='day'?(r.uses===1?' Miettag':' Miettage'):(r.uses===1?' Vermietung':' Vermietungen')),
    r.fixed?'Fester Turnus':null].filter(Boolean).join(' · ')
}

export function metrics(s){
  return fields([[t.stock,value(s.total)],[t.target,s.target??'Offen'],[t.ready,value(s.ready)],
    [t.minimum,s.minimum??'Keine Schwelle'],[t.free,value(s.free)]],'stock-values')+warning(s)
}

export function detail(data,row){
  const {article:a,parts,segments,summary}=row
  const {asOf,from,to,expected=[]}=data.scenario
  const related=items=>items.filter(x=>x.articleId===a.id)
  const single=a.mode==='single'
  const stamp=ms=>date(local(ms).slice(0,10))+' · '+local(ms).slice(11)
  const moment=ms=>local(from).slice(0,10)===local(to).slice(0,10)?time(ms):stamp(ms)
  const position=id=>{
    const i=parts.findIndex(p=>p.id===id)
    return i<0?'Frühere Position':esc(parts[i].inventory||'Teilmenge '+(i+1))
  }
  const reason=summary.free===0?zeroReason(row):null
  const explanation=reason===t.noContinuity||reason===t.noStock?'<p>'+esc(reason)+'</p>':''
  const timed=explanation+list(segments,s=>{
    const involved=involvement(row,s,data.catalog.articles)
    const issues=s.issues.map(issue=>{
      const part=parts.find(p=>issue.startsWith(p.id+' · '))
      return part?position(part.id)+' · '+esc(issue.slice(part.id.length+3).replace('Heute fällig','Am Einsatztag fällig')):esc(issue)
    })
    return `<div class="slot ${s.missing>0?'gap':''}"><b>${moment(s.from)}–${moment(s.to)} Uhr</b>
      <span>${involved.join(' + ')||'Keine Belegung'}${s.need!==0?' · Bedarf '+(s.need??'ungeklärt'):''}${s.loss?' · Ausfall '+s.loss:''}${issues.length?' · '+issues.join(', '):''}</span>
      <strong>Frei ${value(s.free)} · Fehlmenge ${value(s.missing)}</strong></div>`
  })
  const basics=fields([['Artikelnummer',a.number],['Artikelart',a.kind],['Bestandsführung',single?'Einzelstücke':'Mengenartikel'],
    ['Einheit',a.unit],['Mietpreis',money(a.rentCents)],['Kaution',money(a.depositCents)],['Prüfregel',ruleText(a.inspection)],
    ['Verwendung',roles[a.bookingRole]??a.bookingRole??'–'],['Barcode',a.barcode??'–'],
    ['Hersteller',a.manufacturer??'–'],['Artikelnotiz',a.note??'–']])
  const locations=list(parts,p=>`<b>${position(p.id)} · ${p.qty} ${esc(a.unit)}</b> · Einkauf ${date(p.bought)}
    ${p.equipment?.length?'<div>Passung · '+p.equipment.map(k=>esc(k.startsWith('M-')?'Mini-Zirkus':k)).join(' · ')+'</div>':''}
    <div>Technischer Zustand · ${stateLabel(p.state)}</div>
    <div>Prüfstatus am ${date(asOf)} · ${p.state==='retired'?'Kein aktueller Prüfbedarf':esc(label(p))+(p.due?' · Fälligkeit '+date(p.due):'')}</div>
    ${a.inspection?.uses?`<div>Nutzung · ${p.uses??0} von ${a.inspection.uses} ${a.inspection.count==='day'?(a.inspection.uses===1?'Miettag':'Miettagen'):(a.inspection.uses===1?'Vermietung':'Vermietungen')}</div>`:''}
    ${related(data.locations).filter(l=>l.part===p.id).map(l=>`<div>${l.qty} × ${esc(l.site)} · ${esc(l.place)}</div>`).join('')}`,
    row.known?'Kein Bestand':'Bestand unbekannt')
  const journal=list(related(data.movements).reverse(),m=>`<b>${{in:'Zugang',out:'Abgang',correction:'Korrektur'}[m.kind]} · ${m.qty>0?'+':''}${m.qty} ${esc(a.unit)}</b>
    <div>${date(m.date)} · ${position(m.part)}</div><span>${[m.reason,m.reference,m.note].filter(Boolean).map(esc).join(" · ")}</span>`)
  const checks=list(related(data.inspections).reverse(),i=>`<b>${date(i.date)} · ${i.result==='pass'?'Bestanden':'Nicht bestanden'}</b>
    <div>${i.part==null?'Sammelprüfung':position(i.part)}${i.due?' · Fälligkeit laut Prüfung '+date(i.due):''}</div>`)
  const actions=parts.length?formButton('location')+formButton('state')+(single?formButton('inventory'):
    parts.some(p=>p.qty>1)?formButton('split'):''):row.known?'':formButton('zero')
  return `${btn('back','← Zurück zur Übersicht')}
    <div class="d-head"><h1 tabindex="-1">${esc(a.name)}</h1>${supported(a)?btn('capture-edit',titles.edit,true)+btn('edit','Bisherige Maske'):formButton('edit')}</div>
    <p>${esc(a.number)} · ${esc(a.unit)} · Stand ${date(asOf)}</p>
    ${group('Bestand',formButton('move',true),metrics(summary))}
    ${group('Verfügbarkeit im Mietzeitraum','',`<p>${stamp(from)} bis ${stamp(to)} Uhr (Berlin)</p>${timed}`)}
    ${group('Lagerplätze und Zustand',actions,locations)}
    ${parts.filter(p=>data.material?.some(m=>m.id===a.id&&m.part===p.id&&(m.history.length||m.ref||m.balances?.length)))
      .map(p=>'<h3>'+position(p.id)+'</h3>'+materialView(data,a.id,p.id)).join('')}
    <div class="pair">${group('Bewegungen','',journal)}
      ${group('Prüfungen',parts.length?formButton('inspection')+(a.inspection?.uses?formButton('use'):''):'',checks)}</div>
    <div class="pair">${group('Stammdaten','',basics)}
      ${group('Angekündigte Zugänge',formButton('expected'),list(related(expected).filter(x=>x.qty),e=>date(e.expectedAt)+' · '+e.qty+' '+esc(a.unit)))}</div>`
}
