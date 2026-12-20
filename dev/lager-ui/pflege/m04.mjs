import {esc,date} from '../shared.mjs'
import {icon,ruleText} from './ansicht.mjs'
import {roles,draft,supported} from './erfassung.mjs'
import {exchange,Rejected} from './dienst.mjs'

const options=(items,key)=>Object.entries(items).map(([v,label])=>
  `<option value="${esc(v)}" ${key===v?'selected':''}>${esc(label)}</option>`).join('')
const field=(key,label,value='',attrs='')=>`<label>${label}<input name="${key}" value="${esc(value)}" ${attrs}></label>`
const euro=n=>n==null?'':(n/100).toFixed(2).replace('.',',')
const digits='inputmode="numeric"'
const decimal='inputmode="decimal"'
import {materialView} from './material.mjs'

export function mountM04(root,{data,articleId,partId,scenario,select,back,legacy,done,message}){
  const articles=data.catalog.articles
  const a=articles.find(x=>x.id===articleId)
  const parts=data.scenario.stock[articleId]??[]
  const p=parts.find(x=>x.id===partId)??parts[0]
  const places=data.locations.filter(l=>l.articleId===articleId&&l.part===p?.id)
  const moves=data.movements.filter(m=>m.articleId===articleId).reverse()
  const labels=articles.flatMap(x=>{
    const list=data.scenario.stock[x.id]??[]
    return (list.length?list:[null]).map(part=>({x,part,label:[x.number,x.name,part?.inventory].filter(Boolean).join(' · ')}))
  })
  const $=s=>root.querySelector(s)
  const piece=`${field('inventory','Inventarnummer (Pflichtfeld)',p?.inventory,'maxlength="60"')}
          <fieldset hidden><legend>Passende Burgen</legend>
            <label><input name="fit" type="checkbox" ${p?.equipment?.includes('M-'+a?.bookingRole)?'checked':''}> Mini-Zirkus</label></fieldset>`
  root.innerHTML=`<div class="m04">
    <header><div class="shell bar"><strong>${icon('layers',32)} Bestand</strong>
      <button type="button" class="selected" data-back>Artikel</button>
      <button type="button" data-old>Bisherige Maske</button></div></header>
    <main class="shell">
      <div class="top"><h1 tabindex="-1">Artikelerfassung</h1>
        <div class="lookup"><input type="search" placeholder="Artikel suchen …" aria-label="Artikel suchen" autocomplete="off" aria-controls="m-results" aria-expanded="false" role="combobox" aria-autocomplete="list" aria-haspopup="listbox">
          <div id="m-results" role="listbox" aria-label="Artikelauswahl" hidden></div></div>
        <button type="button" class="blue" data-new>${icon('plus')} Neuer Artikel</button></div>
      <div role="status">${esc(message)}</div>
      <form class="${a?'':'creating'}" autocomplete="off" novalidate>
        <section><h2>${icon('box',23)} Artikeldaten</h2>
          <div class="identity"><div class="hero">${icon(a?.bookingRole==='M'?'castle':'box',55)}</div>
            <div class="stack">${field('name','Bezeichnung',a?.name,'maxlength="90" required')}
              ${field('number','Artikelnummer',a?.number,'maxlength="40" required')}</div></div>
          <div class="grid">
            <label>Einheit${a?`<input value="${esc(a.unit)}" readonly>`:'<select name="unit"><option>Stück</option></select>'}</label>
            ${field('kind','Kategorie (optional)',a?.kind,'maxlength="60"')}
            ${places.length>1?'<p>Mehrere Lagerplätze · in der bisherigen Maske bearbeiten</p>':
              field('site','Lagerort (optional)',places[0]?.site)+field('place','Lagerplatz (optional)',places[0]?.place)}
            ${field('barcode','Barcode (optional)',a?.barcode,'maxlength="60"')}
            <label>Verwendung<select name="bookingRole" ${a?.bookingRole?'disabled':''}>
              ${options({'':'Bitte wählen',...roles},a?.bookingRole)}</select></label>
          </div>
          <button type="button" data-existing hidden></button>
          ${a?'':field('qty','Anfangsbestand (0 oder 1)',0,digits)}
          ${!a||p?piece:''}
          <details><summary>Weitere Angaben</summary><div class="stack">
            <div class="grid">${field('target','Sollbestand',a?.target,digits)}${field('minimum','Mindestbestand',a?.minimum,digits)}
              ${field('rentCents','Mietpreis in €',euro(a?.rentCents),decimal)}${field('depositCents','Kaution in €',euro(a?.depositCents),decimal)}</div>
            ${a?`<p>Prüfpflicht · ${esc(ruleText(a.inspection))} · Änderungen in der bisherigen Maske</p>`:
              `<label>Prüfpflicht<select name="inspection"><option value="">Ungeklärt</option><option value="months">Prüfintervall</option></select></label>
              ${field('months','Intervall in Monaten','',digits)}`}
            ${field('manufacturer','Hersteller (optional)',a?.manufacturer,'maxlength="70"')}
            <label>Artikelnotiz (optional)<textarea name="note" maxlength="500">${esc(a?.note)}</textarea></label>
            ${a?'':field('reference','Beleg zum Anfangsbestand','','maxlength="160"')+field('movementNote','Bewegungsnotiz','','maxlength="500"')}
          </div></details>
          <p>Stand ${date(data.scenario.asOf)} · Keine Prüffreigabe durch die Erfassung.</p>
          <div role="alert" tabindex="-1"></div>
          <div class="end"><button type="button" data-cancel>Abbrechen</button><button type="submit" class="blue">Speichern</button></div>
        </section>
        ${a?`<aside><section><h2>${icon('layers',23)} Aktueller Bestand</h2>
          <strong class="amount">${esc(data.summary[a.id].total??'Unbekannt')} ${esc(a.unit)}</strong>
          ${parts.map((x,i)=>`<button type="button" data-part="${i}" aria-pressed="${p===x}">${esc(x.inventory)} · ${esc(x.checkStatus)}</button>`).join('')}
          ${p?`<p>${esc((p.equipment??[]).map(k=>k.split('-')[0]==='M'?'Mini-Zirkus':k).join(' · '))}</p>`:
            `<div class="arrival stack">
              <h3>Einbuchen</h3>
              <div class="grid">${field('qty','Menge (0 oder 1)',0,digits)}${field('reason','Grund','Erstbestand')}</div>
              ${piece}
              ${field('reference','Beleg (optional)','','maxlength="160"')}
              ${field('movementNote','Bewegungsnotiz (optional)','','maxlength="500"')}
              <output aria-live="polite"></output>
              <button type="button" class="receive">Einbuchen</button>
            </div>`}
          <button type="button" data-old>Weitere Bewegungen in der bisherigen Maske</button></section>
          ${p?materialView(data,a.id,p.id):''}
          <section><h2>${icon('date')} Letzte Bewegungen</h2>
          ${moves.map(m=>`<div><b>${date(m.date)} · ${m.qty>0?'+':''}${m.qty} ${esc(a.unit)}</b>
            <p>${[m.reason,m.reference,m.note].filter(Boolean).map(esc).join(' · ')}</p></div>`).join('')||'<p>Noch keine Bewegung</p>'}</section></aside>`:''}
      </form>
    </main></div>`
  const form=$('form'),search=$('[type=search]'),results=$('#m-results'),error=$('[role=alert]')
  const input=k=>form.elements.namedItem(k)
  let dirty=false,busy=false,pending
  const warn=e=>{
    if(dirty||busy||pending){e.preventDefault();e.returnValue=true}
  }
  window.addEventListener('beforeunload',warn)
  const release=()=>window.removeEventListener('beforeunload',warn)
  const leave=fn=>()=>{
    if(busy||pending)return
    if(!dirty||confirm('Ungespeicherte Eingaben verwerfen?')){release();fn()}
  }
  function choose(x,part){
    if(x&&!supported(x)&&(x.mode!=='single'||x.bookingRole)) legacy(x.id)
    else select(x?.id,part?.id)
  }
  function showMatches(){
    const term=search.value.trim().toLocaleLowerCase('de')
    results.replaceChildren()
    for(const {x,part,label} of labels){
      if(![label,x.barcode,x.manufacturer].some(s=>s?.toLocaleLowerCase('de').includes(term)))continue
      const b=document.createElement('button')
      b.type='button'
      b.setAttribute('role','option')
      b.setAttribute('aria-selected',String(x===a&&part===p))
      b.textContent=label
      b.onclick=leave(()=>choose(x,part))
      results.append(b)
    }
    if(!results.childElementCount) results.textContent='Keine Treffer'
    results.hidden=false
    search.setAttribute('aria-expanded','true')
  }
  function hideMatches(){
    results.hidden=true
    search.setAttribute('aria-expanded','false')
  }
  search.oninput=search.onfocus=showMatches
  search.onkeydown=e=>{
    if(e.key==='ArrowDown'||e.key==='Enter'){
      e.preventDefault()
      if(results.hidden)showMatches()
      results.firstElementChild?.focus()
    }
  }
  $('.lookup').addEventListener('focusout',e=>{
    // A pointer click on an option may blur the input without focusing the button.
    if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))hideMatches()
  })
  $('.lookup').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();search.focus();hideMatches()}
    if(e.target===search)return
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      if(e.key==='ArrowDown') e.target.nextElementSibling?.focus()
      else (e.target.previousElementSibling??search).focus()
    }}
  $('[data-back]').onclick=$('[data-cancel]').onclick=leave(back)
  $('[data-new]').onclick=leave(()=>select())
  for(const b of root.querySelectorAll('[data-old]')) b.onclick=leave(()=>legacy(articleId))
  for(const b of root.querySelectorAll('[data-part]')) b.onclick=leave(()=>choose(a,parts[b.dataset.part]))
  if($('.receive'))$('.receive').onclick=()=>{
    input('qty').value='1'
    sync()
    form.requestSubmit()
  }
  function sync(){
    if(!p){
      const adding=input('qty').value==='1'
      input('inventory').parentElement.hidden=!adding
      input('inventory').required=adding
      if($('output'))$('output').textContent=adding?'Bestand danach · 1 '+a.unit:'Noch kein Zugang'
    }
    const role=input('bookingRole').value
    $('fieldset').hidden=!(role==='bag'||role==='fan')||(!p&&input('qty').value!=='1')
    if(!a)input('months').parentElement.hidden=input('inspection').value!=='months'
    const match=articles.find(x=>x!==a&&(x.number===input('number').value.trim()||role&&x.bookingRole===role))
    const b=$('[data-existing]')
    b.hidden=!match
    if(match){
      b.textContent='Vorhandenen Artikel öffnen · '+match.number+' · '+match.name
      b.onclick=leave(()=>choose(match))
    }
  }
  form.oninput=()=>{dirty=true;sync()}
  form.onsubmit=async e=>{
    e.preventDefault()
    if(busy)return
    error.textContent=''
    busy=true
    const submit=$('[type=submit]')
    try {
      pending??={action:'write',...draft(data,a,p,new FormData(form)),scenario}
      submit.disabled=true
      form.inert=true
      const updated=await exchange(pending)
      release()
      done(updated,pending.events[0].articleId,p?.id)
    } catch(err){
      form.inert=false
      if(pending&&!(err instanceof Rejected)){
        for(const el of form.elements) if(el!==submit&&!el.disabled){el.dataset.locked='';el.disabled=true}
        submit.textContent='Denselben Vorgang erneut senden'
        error.textContent='Speicherung unbestätigt. Bitte unverändert erneut senden.'
      }else{
        pending=null
        for(const el of form.querySelectorAll('[data-locked]')){
          el.disabled=false
          delete el.dataset.locked
        }
        submit.textContent='Speichern'
        error.textContent=err.message
      }
      const target=err.field&&input(err.field)
      if(target?.closest('details'))target.closest('details').open=true
      if(target) target.focus()
      else error.focus()
    } finally {busy=false;submit.disabled=false}
  }
  sync()
  $('h1').focus({preventScroll:true})
  scrollTo(0,0)
}
