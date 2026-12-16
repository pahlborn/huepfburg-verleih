import {esc,local} from './shared.mjs'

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
const icon = (id,size=19) => `<svg width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`
const day = d=>d.slice(0,10).split('-').reverse().join('.')
const time = ms=>local(ms).slice(11)
const tone = s=>s.missing==null?'unknown':s.missing?'short':s.free?'free':'full'

export function header(){
  return `<header class="mast"><div class="wrap">
    <strong>${icon('layers',30)} Ahlborn <span>Vermietung</span></strong>
    <span class="sample">Beispieldaten</span>
    <span class="ephemeral">Änderungen gehen beim Neuladen verloren.</span>
    <button class="btn" data-action="reset" aria-label="Zurücksetzen">${icon('reset')} <span>Zurücksetzen</span></button>
  </div></header>`
}

function period({from,to,asOf}){
  const compact = globalThis.matchMedia?.('(max-width:767px)').matches
  const start = day(local(from)), end = day(local(to))
  return `<details class="dates" ${compact?'':'open'}><summary>${icon('date')} Zeitraum und Prüfstichtag
    <small>${start} · ${time(from)} bis ${start===end?'':end+' · '}${time(to)} Uhr<br>Prüfstichtag ${esc(day(asOf))}</small>
    </summary>
    <div><form id="period">
      <label>Von<input type="datetime-local" name="from" required value="${local(from)}"></label>
      <label>Bis (exklusiv)<input type="datetime-local" name="to" required value="${local(to)}"></label>
      <label>Prüfstichtag<input type="date" name="asOf" required value="${esc(asOf)}"></label>
      <button class="btn">Anzeigen</button>
    </form><div id="period-error" role="alert"></div></div>
  </details>`
}

function focusCard(mat,scenario,articles){
  const {segments,article} = mat
  const peak=segments.find(s=>s.missing>0) || segments.find(s=>s.free===0) || segments[0]
  const {from,to} = scenario
  const sameDay=day(local(from))===day(local(to))
  const stamp=ms=>(sameDay?'':day(local(ms))+' ')+time(ms)
  const when=stamp(peak.from)+'–'+stamp(peak.to)+' Uhr'
  const involved=peak.refs.map(ref=>{
    const model=articles.find(a=>a.id===ref)
    const quantity=scenario.bindings.find(b=>b.ref===ref)?.items.find(i=>i.id===article.id)?.qty
    return esc(model?.name || ref)+(quantity==null?'':' ('+quantity+')')
  }).join(' und ')
  const heading=peak.missing==null?'Bestand unbekannt':peak.missing>0?
    `${peak.missing} ${peak.missing===1?'Stück fehlt':'Stück fehlen'}`:peak.free===0?'0 frei · keine Fehlmenge':'Kein Engpass'
  const pieces=segments.map(s=>`<span class="${tone(s)}" style="flex:${s.to-s.from}"></span>`).join('')
  const keys={free:'Frei',full:'0 frei',short:'Fehlmenge',unknown:'Unbekannt'}
  return `<button class="overview panel ${tone(peak)}" data-action="detail" data-id="${esc(article.id)}">
    <span class="overview-text">
      <span class="headline">${icon(peak.missing!==0?'alert':'ok',21)} ${esc(article.name)} · ${heading}</span>
      <b>${peak.missing>0?'Erster Engpass · ':''}${when}</b>
      <span>${involved || 'Keine Belegung'}${peak.loss?' · '+peak.loss+(peak.issues.includes('Defekt')?' defekt':' ausgefallen'):''}</span>
    </span>
    <span class="graph">
      <span class="axis"><span>${stamp(from)}</span><span>${stamp(to)}</span></span>
      <span class="bars">${pieces}</span>
      <span class="legend">${Object.entries(keys).filter(([id])=>segments.some(s=>tone(s)===id)).map(([id,label])=>`<span><i class="${id}"></i>${label}</span>`).join('')}</span>
    </span>
    <span class="open-link">${peak.missing>0?'Engpass':'Belegung'} ansehen ${icon('arrow',17)}</span>
  </button>`
}

function articleRow({article:a,stock,free,missing,status,tone}){
  const symbol=({mat:'layers',vest:'vest',wind:'wind',water:'water',cable:'drum'})[a.id] || (a.kind==='Hüpfburg'?'castle':'box')
  const count=(label,n)=>`<span class="metric"><small>${label}</small>${n==null?'<em>Unbekannt</em>':n}</span>`
  return `<button class="stock-row" data-action="detail" data-id="${esc(a.id)}">
    <span class="product"><i class="art-icon ${symbol}">${icon(symbol,22)}</i>
      <span><strong>${esc(a.name)}</strong><small>${esc(a.number)} · ${a.mode==='bulk'?'Menge · '+esc(a.unit):'Einzelstücke'}</small></span>
    </span>
    ${count('Bestand',stock)}${count('Mindestens frei',free)}${count('Größte Fehlmenge',missing)}
    <span class="condition ${esc(tone)}">${esc(status)}</span>
    ${icon('arrow')}
  </button>`
}

export function listing({rows}){
  return `<div class="stock-columns" aria-hidden="true"><span>Artikel (${rows.length})</span><span>Bestand</span><span>Mindestens frei</span><span>Größte Fehlmenge</span><span>Status</span></div>
  <span class="sr-count" role="status">${rows.length} Artikel gefunden</span>
  ${rows.map(articleRow).join('') || '<p class="empty-result">Keine Treffer. Bitte Suchbegriff oder Filter ändern.</p>'}`
}

export function home({data,rows,mat,query,criterion}){
  const {scenario:s}=data
  const filters={all:'Alle Artikel',short:'Engpässe',check:'Prüfbedarf',single:'Einzelstücke',bulk:'Mengenartikel',unknown:'Bestand unbekannt'}
  return header()+`<main class="wrap home">
    <div class="home-top"><h1>Lagerverwaltung</h1><button class="btn primary" data-action="new">${icon('plus')} Artikel anlegen</button></div>
    ${period(s)}
    <div class="case-options">
      <div class="case-switch">${[['R1','Ohne Ausfall'],['R6','Mit Ausfall']].map(([id,label])=>`<button data-case="${id}" aria-pressed="${s.id===id}">${id} · ${label}</button>`).join('')}</div>
      <span>In R6 fällt am 10.06.2027 von 11 bis 14 Uhr eine Matte aus. Deine Eingaben bleiben erhalten.</span>
    </div>
    ${focusCard(mat,s,data.catalog.articles)}
    <section class="panel inventory">
      <div class="tools"><h2>Artikelübersicht</h2>
      <label>${icon('search')}<input type="search" id="query" aria-label="Artikel suchen" placeholder="Name oder Nummer" value="${esc(query)}"></label>
      <select id="criterion" aria-label="Artikel filtern">${Object.entries(filters).map(([v,label])=>`<option value="${v}" ${v===criterion?'selected':''}>${label}</option>`).join('')}</select>
      </div>
      <div id="listing">${listing({rows})}</div>
    </section>
  </main>`
}
