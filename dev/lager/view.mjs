import {catalog} from './catalog.mjs'
import {scenarios} from './data.mjs'
import {instant, local} from './berlin.mjs'
import {preview} from './engine.mjs'

const $ = id => document.getElementById(id)
const add = (root, tag, text='', cls='') => {
  const node=document.createElement(tag)
  node.textContent=text
  node.className=cls
  root.append(node)
  return node
}
const fmtDate = date => date ? date.split('-').reverse().join('.') : 'offen'
const stamp = t => fmtDate(local(t).slice(0,10))+' · '+local(t).slice(11)
const money = amount => amount == null ? 'offen' : (amount/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
const status = s => s.missing > 0 ? 'bad' : s.missing == null || s.issues.length ? 'warn' : ''
const state = {ready:'einsatzbereit',defect:'defekt',repair:'in Reparatur',retired:'ausgemustert',expected:'erwartet'}
const result = $('result')
const picker = $('case')
const current = () => scenarios.find(s=>s.id===picker.value)
const labels=['Zeitraum','Bestand','Geprüft¹','Ausfall²','Gebunden','Frei','Bedarf','Zuteilbar','Fehlt','Referenzen']
function inventory(card, row, date) {
  const a=row.article
  if (!a) return
  const details=add(card,'details')
  add(details,'summary','Artikel und Prüfungen · '+fmtDate(date))
  const interval=a.inspection
  const duty=interval===null ? 'keine Prüfpflicht' : interval ? interval.value+' '+interval.unit : 'Intervall offen'
  add(details,'p',[a.number,a.kind,a.mode==='single'?'Einzelverwaltung':'Mengenverwaltung',a.unit,duty,a.exchangeGroup].filter(Boolean).join(' · '))
  add(details,'p','Stammdaten · Einzelmiete '+money(a.rentCents)+' · Kaution '+money(a.depositCents)+'. Keine Preisberechnung in der Vorschau.')
  const list=add(details,'ul')
  for (const p of row.parts) {
    const days=p.days==null || a.inspection===null ? '' :
      p.days<0 ? p.days===-1 ? 'seit einem Tag' : 'seit '+(-p.days)+' Tagen' : p.days>0 ? p.days===1 ? 'noch ein Tag' : 'noch '+p.days+' Tage' : ''
    const item=add(list,'li')
    add(item,'strong',p.id+' · '+p.qty+' '+a.unit+' · '+(state[p.state] || 'Zustand offen'))
    add(item,'div','Einkauf '+fmtDate(p.bought)+' · Letzte Prüfung '+fmtDate(p.last)+' · '+({pass:'bestanden',fail:'Mangel'}[p.result] || 'ohne Ergebnis'))
    add(item,'div',[p.inspectionLabel,a.inspection!==null && p.due && 'fällig '+fmtDate(p.due),days].filter(Boolean).join(' · '))
  }
}
function article(row,s) {
  const card=add(result,'article')
  card.dataset.article=row.id
  const heading=add(card,'div','','heading')
  add(heading,'h3',(row.article?.name ?? row.id)+' · '+(row.article?.number ?? 'Stammdaten fehlen'))
  const peak=Math.max(...row.segments.map(x=>x.missing ?? 0))
  const unclear=row.segments.some(seg=>status(seg)==='warn')
  add(heading,'span',peak ? 'Größte Fehlmenge · '+peak : unclear ? 'Klärung nötig' : 'Kein Engpass',
    'badge '+(peak?'bad':unclear?'warn':''))
  if (row.continuity) {
    const {ids,refs,missing}=row.continuity
    const availability=ids===null ? 'Zuordnung ungeklärt' : ids.length ? ids.join(', ') : 'kein Exemplar'
    add(card,'p','Durchgehend verfügbar · '+availability+(refs.length?' · Beteiligte Vorgänge '+refs.join(', '):''),
      ids===null || missing>0 ? 'warning' : '')
    add(card,'small','„Frei“ gilt je Abschnitt. „Zuteilbar“ und „Fehlt“ gelten für die gesamte Anfrage.')
  }
  if(row.sources.length) add(card,'small',row.sources.join(' / '))
  if(row.own) add(card,'p',row.gross+' benötigt · '+row.own+' durch geprüften Eigenanteil gedeckt')
  if(row.firstShortage!=null) add(card,'p','Ersatz ab '+stamp(row.firstShortage)+' · '+
    (row.orderBy==null?'Bestellzeitpunkt offen':'Spätestens bestellen am '+stamp(row.orderBy)),'warning')
  const bar=add(card,'div','','bar')
  bar.setAttribute('aria-hidden','true')
  const axis=add(card,'div','','axis')
  add(axis,'span',stamp(s.from))
  add(axis,'span',stamp(s.to))
  const table=add(card,'table')
  table.setAttribute('aria-label','Zeitabschnitte · '+(row.article?.name ?? row.id))
  const head=add(add(table,'thead'),'tr')
  for (const label of labels) add(head,'th',label)
  const body=add(table,'tbody')
  const when=local(s.from).slice(0,10)===local(s.to).slice(0,10) ? t=>local(t).slice(11) : stamp
  for (const seg of row.segments) {
    const span=add(bar,'span','',status(seg))
    span.style.flexGrow=(seg.to-seg.from)/(s.to-s.from)
    const tr=add(body,'tr','',seg.missing>0?'short':'')
    const values=[when(seg.from)+' – '+when(seg.to),seg.stock,seg.checked,seg.loss,seg.bound,seg.free,
      seg.need,seg.assigned,seg.missing,seg.refs.join(', ') || '–']
    values.forEach((v,i)=>{add(tr,'td',v ?? 'offen').dataset.label=labels[i]})
  }
  for(const note of new Set(row.segments.flatMap(x=>x.issues))) add(card,'p',note,'warning')
  inventory(card,row,s.asOf)
}
function render() {
  result.replaceChildren()
  try {
    if (!$('day').value) throw Error('Bitte einen Prüfstichtag wählen.')
    const s={...current(),from:instant($('start').value),to:instant($('end').value),asOf:$('day').value}
    const {rows,issues,ownSafety}=preview(s,catalog)
    const summary=add(result,'div','','overview')
    add(summary,'h2',s.id+' · '+s.title)
    const initial=current()
    if(s.from===initial.from && s.to===initial.to) add(summary,'p',s.description)
    else add(summary,'p','Geändertes Zeitfenster · Die bestehenden Belegungen behalten ihre Zeiten.')
    const refs=[...new Set(rows.flatMap(r=>r.segments.filter(seg=>seg.missing>0).flatMap(seg=>seg.refs)))]
    const shortage=rows.filter(r=>r.firstShortage!=null).sort((a,b)=>a.firstShortage-b.firstShortage)
    if (shortage.length) add(summary,'p','Erster Engpass am '+stamp(shortage[0].firstShortage)+
      (refs.length?' · Betroffene Vorgänge '+refs.join(', '):''),'warning')
    if (s.legend) add(summary,'p',s.legend)
    else
      add(summary,'p','Anfrage '+s.request.ref+' · bisheriger eigener Bedarf wird ersetzt')
    for (const contribution of s.request.own || []) {
      const name=catalog.articles.find(a=>a.id===contribution.id)?.name ?? contribution.id
      add(summary,'p',name+' · Eigenanteil '+contribution.qty+(contribution.verified===true?' geprüft':' ungeprüft, nicht angerechnet'))
    }
    if (ownSafety) add(summary,'p','Eigenlösung auf Hartfläche · Prüfung offen. Die Grundausstattung bleibt separat berücksichtigt.','warning')
    for (const note of issues) add(summary,'p',note,'warning')
    if (!rows.length) add(summary,'p','Kein Bedarf in diesem Zeitraum.')
    for (const row of rows) article(row,s)
    add(result,'p','¹ Mit gültigem Nachweis oder ausdrücklich prüffrei. ² Nur zusätzlich blockierte Mengen einschließlich offener Prüfungen. Frei und gebunden gelten vor der Anfrage. Zuteilbar ist rein rechnerisch.','hint')
  } catch (e) {
    add(result,'p',e.message,'warning').role='alert'
  }
}
function reset() {
  const s=current()
  $('start').value=local(s.from)
  $('end').value=local(s.to)
  $('day').value=s.asOf
  render()
}
for (const s of scenarios) add(picker,'option',s.id+' · '+s.title).value=s.id
picker.value='R6'
picker.onchange=reset
for (const id of ['start','end','day']) $(id).onchange=render
document.querySelector('form').onreset=e=>{e.preventDefault();reset()}
document.querySelector('form').onsubmit=e=>{e.preventDefault();render()}
reset()
