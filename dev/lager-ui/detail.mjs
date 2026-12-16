import {header} from './home.mjs'
import {esc,local,date,stateLabel,checkLabel} from './shared.mjs'

const money = v=>v==null?'Offen':(v/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
const count = n=>n??'Unbekannt'
const action = (id,label,primary=false)=>`<button class="btn ${primary?'primary':''}" data-action="${id}">${label}</button>`
const card = (title,actions,body)=>`<section class="panel"><div class="d-head"><h2>${title}</h2>${actions}</div>${body}</section>`
const list = (items,fn,empty='Keine Einträge')=>items.length?`<ul>${items.map((x,i)=>'<li>'+fn(x,i)+'</li>').join('')}</ul>`:`<p>${empty}</p>`
const fields = pairs=>'<dl>'+pairs.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')+'</dl>'

export function detail(data,row,notice=''){
  const {article:a,parts,segments}=row
  const {asOf,from,to}=data.scenario
  const related=items=>items.filter(x=>x.articleId===a.id)
  const name=id=>data.catalog.articles.find(x=>x.id===id)?.name
  const stamp=t=>date(local(t).slice(0,10))+' · '+local(t).slice(11)
  const position=id=>{
    const i=parts.findIndex(p=>p.id===id)
    return i<0?'Neue Position':esc(parts[i].inventoryNumber||'Teilmenge '+(i+1))
  }
  const issueText=issue=>{
    const part=parts.find(p=>issue.startsWith(p.id+' · '))
    return part?position(part.id)+' · '+esc(issue.slice(part.id.length+3).replace('Heute fällig','Am Einsatztag fällig')):esc(issue)
  }
  const timed=list(segments,s=>{
    const involved=s.refs.map(ref=>{
      const binding=row.bindings.find(b=>b.ref===ref)
      return esc(name(ref)??ref)+' ('+binding.qty+')'
    })
    return `<div class="slot ${s.missing>0?'gap':''}"><b>${local(from).slice(0,10)===local(to).slice(0,10)?local(s.from).slice(11):stamp(s.from)}–${local(from).slice(0,10)===local(to).slice(0,10)?local(s.to).slice(11):stamp(s.to)} Uhr</b>
      <span>${involved.join(' + ')||'Keine Belegung'}${s.loss?' · Ausfall '+s.loss:''}${s.issues.length?' · '+s.issues.map(issueText).join(', '):''}</span>
      <strong>Frei ${count(s.free)} · Fehlmenge ${count(s.missing)}</strong></div>`
  })
  const interval=a.inspection===null?'Keine Prüfpflicht':a.inspection?
    (a.inspection.value===1?'Monatlich':'Alle '+a.inspection.value+' Monate'):'Ungeklärt'
  const basics=fields([['Artikelnummer',a.number],['Artikelart',a.kind],['Bestandsführung',a.mode==='single'?'Einzelstücke':'Mengenartikel'],
    ['Einheit',a.unit],['Mietpreis',money(a.rentCents)],['Kaution',money(a.depositCents)],['Prüfintervall',interval]])
  const links=list(a.assignments??[],x=>`<b>${x.type==='model'?'Modell':'Set'} · ${esc(x.type==='model'?name(x.id)??x.name:x.name)}</b><br>${x.qty} × ${esc(x.purpose)}${x.compatibleOnly?' · Nur kompatibel':''}`,'Keine Zuordnung')
  const locations=list(parts,p=>`<b>${position(p.id)} · ${p.qty} ${esc(a.unit)}</b> · Einkauf ${date(p.bought)}
    <div>Technischer Zustand · ${stateLabel(p.state)}</div>
    <div>Prüfstatus am ${date(asOf)} · ${p.state==='retired'?'Kein aktueller Prüfbedarf':
      checkLabel(p)+(p.due?' · Fälligkeit '+date(p.due):'')}</div>
    ${related(data.locations).filter(l=>l.part===p.id).map(l=>`<div>${l.qty} × ${esc(l.site)} · ${esc(l.place)}</div>`).join('')}`,
    row.known?'Kein Bestand':'Bestand unbekannt')
  const journal=list(related([...data.movements,...(data.drafts??[])]).reverse(),m=>`<b>${{in:'Zugang',out:'Abgang',correction:'Korrektur'}[m.kind]} · ${m.qty>0?'+':''}${m.qty} ${esc(a.unit)}</b>
    <div>${date(m.date)} · ${esc(m.inventoryNumber)||position(m.part)}</div>${esc(m.reason)}`)
  const checks=list(related(data.inspections).reverse(),i=>`<b>${date(i.date)} · ${i.result==='pass'?'Bestanden':'Nicht bestanden'}</b>
    <div>${i.part==null?'Gesamter Mengenbestand':position(i.part)} · Fälligkeit laut Prüfung ${date(i.due)}</div>`)
  return header()+`<main class="wrap article-view">
    ${action('back','← Zurück zur Übersicht')}
    ${notice?`<p class="success" role="status">${esc(notice)}</p>`:''}
    <div class="d-head"><h1 tabindex="-1">${esc(a.name)}</h1>${action('edit','Artikel bearbeiten',true)}</div>
    <p>${esc(a.number)} · ${row.stock==null?'Bestand unbekannt':'Bestand '+row.stock+' '+esc(a.unit)+' · '+esc(row.status)}</p>
    ${card('Verfügbarkeit im Mietzeitraum','',`<p>${stamp(from)} bis ${stamp(to)} Uhr (Berlin)</p>${timed}`)}
    <div class="pair">
      ${card('Stammdaten','',basics)}
      ${card('Zuordnungen','',links)}
    </div>
    ${card('Lagerplätze und Zustand',parts.length?action('location','Lagerplätze ändern')+action('state','Zustand ändern'):'',locations)}
    <div class="pair">
      ${card('Bewegungen',action('move','Bewegung erfassen'),'<p>Neue Bewegungen erscheinen nur im Verlauf. Die Mengen bleiben unverändert.</p>'+journal)}
      ${card('Prüfungen',parts.length?action('inspection','Prüfung erfassen'):'',checks)}
    </div>
  </main>`
}
