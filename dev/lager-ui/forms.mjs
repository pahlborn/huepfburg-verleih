import {midnight} from '../lager/berlin.mjs'
import {esc} from './shared.mjs'

const titles = {
  new:'Artikel anlegen', edit:'Artikel bearbeiten', move:'Bewegung erfassen',
  location:'Lagerplätze ändern', state:'Zustand ändern', inspection:'Prüfung erfassen'
}
const states = {ready:'Funktionsfähig',defect:'Defekt',repair:'In Reparatur',retired:'Ausgemustert'}
const results = {pass:'Bestanden',fail:'Nicht bestanden'}
const movements = {in:'Zugang',out:'Abgang',correction:'Korrektur'}
// Session-local IDs remain stable when an article number is edited.
let sequence=0
const uid = () => 'Demo-' + (++sequence)
const safe = v => esc(String(v ?? ''))
const dateDE = d => d?.split('-').reverse().join('.')
const field = (name,title,value='',type='text',attrs='') =>
  `<label>${safe(title)}<input name="${name}" type="${type}" value="${safe(value)}" ${attrs}></label>`
const quantity = (name,title,value) => field(name,title,value,'number','min="1" step="1"')
const select = (name,title,options,value) => `<label>${title}<select name="${name}">${Object.entries(options)
  .map(([id,label])=>`<option value="${safe(id)}" ${id===value?'selected':''}>${safe(label)}</option>`).join('')}</select></label>`
const tick = (name,title,value) => `<label class="lf-check"><input name="${name}" type="checkbox" ${value?'checked':''}>${safe(title)}</label>`
const group = (title,html) => `<fieldset><legend>${title}</legend>${html}</fieldset>`
const grid = html => `<div class="lf-grid">${html}</div>`
const placeFields = (suffix='',p={}) => field('site'+suffix,'Lagerort',p.site)+field('place'+suffix,'Lagerplatz',p.place)
const assignments = (catalog,article) => {
  const options=[]
  for(const [type,items] of [['set',catalog.offers],['model',catalog.models]]) {
    for(const obj of items) {
      if(options.some(x=>x.type===type && x.id===obj.id)) continue
      const name=obj.name||catalog.articles.find(x=>x.id===obj.id)?.name
      if(!name) continue
      const old=article?.assignments?.find(x=>x.type===type && x.id===obj.id)
      options.push({type,id:obj.id,name,old})
    }
  }
  return options
}

export function openForm(kind,data,articleId,onConfirm) {
  const {catalog,scenario}=data
  const article=kind==='new'?null:catalog.articles.find(a=>a.id===articleId)
  const parts=scenario.stock[articleId]||[]
  const single=article?.mode==='single'
  const partName=p=>p.inventoryNumber || 'Teilmenge '+(parts.indexOf(p)+1)
  const options=assignments(catalog,article)
  const current=article||{}
  const today=scenario.asOf
  const dialog=document.createElement('dialog')
  dialog.className='lform'
  dialog.setAttribute('aria-labelledby','lf-title')
  const pick=select('part',single?'Exemplar':'Teilmenge',Object.fromEntries(parts.map(p=>[p.id,partName(p)+' · '+p.qty+' '+current.unit])))
  const noParts=!parts.length && ['location','state','inspection'].includes(kind)
  function fields(){
    if(noParts) return '<p>Für diesen Artikel ist keine Position erfasst. Wähle einen Artikel mit Bestand.</p>'
    if(kind==='new'||kind==='edit'){
      const number=field('number','Artikelnummer',current.number)
      const mode=article?`<p>Bestandsführung · ${single?'Einzelstücke':'Menge'}</p>`:select('mode','Bestandsführung',{bulk:'Menge',single:'Einzelstücke'})
      const fee=(key,label)=>field(key,label,current[key]==null?'':(current[key]/100).toFixed(2).replace('.',','),
        'text','inputmode="decimal"')
      const policy=current.inspection===null?'free':current.inspection?.value?'time':'unknown'
      return field('name','Bezeichnung',current.name)+number+field('kind','Artikelart',current.kind||'Zubehör')+
        field('unit','Mengeneinheit',current.unit||'Stück')+mode+
        group('Preise · optional',grid(fee('rentCents','Mietpreis in €')+fee('depositCents','Kaution in €')))+
        group('Regelmäßige Prüfung',grid(select('policy','Prüfpflicht',{unknown:'Ungeklärt',free:'Keine regelmäßige Prüfung',time:'Zeitintervall'},policy)+
          `<div data-interval>${quantity('months','Intervall in Monaten',current.inspection?.value)}</div>`))+
        (article?'':group('Anfangsbestand',tick('initial','Erste Position erfassen')+
          `<div data-initial>${grid(quantity('qty','Menge',1)+field('bought','Einkaufsdatum',today,'date')+
          field('inventory','Inventarnummer')+placeFields())}<p>Die Position erhält den Zustand „Funktionsfähig“. Die Prüfung erfasst du separat.</p></div>`))+
        group('Sets und Burgen',`<p>Zuordnungen gelten im Entwurf. Bestehende Stücklisten bleiben unverändert.</p>`+
          options.map(({type,name,old},i)=>`<div class="lf-entry">
            ${tick('assign'+i,(type==='set'?'Set':'Modell')+' · '+name,old)}
            <div data-assignment="${i}">${grid(quantity('units'+i,'Menge',old?.qty??1)+
            field('purpose'+i,'Verwendungszweck',old?.purpose)+tick('compatible'+i,'Nur kompatibel',old?.compatibleOnly))}</div></div>`).join(''))
    }
    if(kind==='move') return `<p>Der Eintrag erscheint nur im Verlauf. Die angezeigten Mengen bleiben gleich.</p>`+
      select('movement','Bewegungsart',parts.length?movements:{in:'Zugang'})+field('date','Datum',today,'date')+
      pick+field('inventory','Neue Inventarnummer')+field('qty','Menge',1,'number','step="1"')+field('reason','Grund')+
      '<p data-hint></p>'
    if(kind==='state') return pick+select('state','Technischer Zustand',states)+
      '<p>Die Änderung betrifft die gesamte Position. Bisherige Prüfungen bleiben im Verlauf erhalten.</p>'
    if(kind==='location') return pick+'<div class="lf-all" data-places></div><button type="button" data-more>Platz hinzufügen</button>'
    return (single?pick:'<p>Diese Prüfung gilt für den gesamten Mengenbestand. Defekte Teilmengen bleiben gesperrt.</p>')+
      field('date','Prüfdatum',today,'date')+select('result','Ergebnis',results)+field('due','Nächste Fälligkeit','','date')+
      '<p>Der Zustand bleibt unverändert. Die Fälligkeit gibst du im Beispiel selbst an.</p>'
  }
  dialog.innerHTML=`<form novalidate autocomplete="off">
    <div class="lf-heading"><div class="lf-step">Beispieldaten · <span>Eingabe</span></div>
    <h2 id="lf-title">${titles[kind]}</h2>${article?`<p>${safe(article.number)} · ${safe(article.name)}</p>`:''}</div>
    <div class="lf-body"><div role="alert" tabindex="-1" id="lf-error"></div>
    <div data-entry>${grid(fields())}</div><div data-preview hidden></div></div>
    <div class="lf-controls"><button type="button" data-close>Abbrechen</button>
    <button type="button" data-back hidden>Zurück zur Eingabe</button>${noParts?'':'<button type="submit">Änderungen prüfen</button>'}</div></form>`
  document.body.append(dialog)
  const find=s=>dialog.querySelector(s)
  const form=find('form'), input=n=>form.elements.namedItem(n), val=n=>input(n).value.trim()
  const position=()=>parts.find(p=>p.id===val('part'))
  const error=find('[role=alert]')
  const showField=(n,yes)=>{input(n).closest('label').hidden=!yes}
  let placeId=0
  function addPlace(loc){
    const i=++placeId
    find('[data-places]').insertAdjacentHTML('beforeend',`<div class="lf-entry" data-place="${i}">${grid(placeFields(i,loc)+
      quantity('qty'+i,'Menge',loc?.qty??position().qty)+'<button type="button" data-minus>Platz entfernen</button>')}</div>`)
    const row=find('[data-place="'+i+'"]')
    row.querySelector('button').onclick=()=>{resetError();row.remove();find('[data-more]').focus()}
    return input('site'+i)
  }
  function sync(changed){
    if(input('policy')){
      find('[data-interval]').hidden=val('policy')!=='time'
      for(const row of dialog.querySelectorAll('[data-assignment]')) row.hidden=!input('assign'+row.dataset.assignment).checked
      if(!article){
        const one=val('mode')==='single'
        find('[data-initial]').hidden=!input('initial').checked
        showField('inventory',one)
        showField('qty',!one)
      }
    }
    if(kind==='move'){
      const adding=val('movement')==='in'
      showField('part',!adding)
      showField('inventory',single&&adding)
      find('[data-hint]').textContent=val('movement')==='correction'?'Für eine Verringerung ein Minuszeichen setzen.':'Gib eine positive Menge ein.'
    }
    if(!noParts && (!changed||changed==='part')){
      if(kind==='state') input('state').value=position().state
      if(kind==='location'){
        find('[data-places]').replaceChildren()
        const places=data.locations.filter(l=>l.articleId===articleId&&l.part===position().id)
        if(places.length) places.forEach(addPlace)
        else addPlace()
        find('[data-more]').hidden=single
        find('[data-more]').onclick=()=>addPlace().focus()
      }
    }
  }
  sync()
  form.onchange=e=>sync(e.target.name)
  const fail=(n,message)=>{
    error.textContent=message
    const target=input(n)||error
    if(target!==error) target.closest('label').after(error)
    target.setAttribute('aria-invalid','true')
    if(target!==error) target.setAttribute('aria-describedby',error.id)
    target.focus()
    error.scrollIntoView({block:'center'})
    throw error
  }
  function required(n) {
    return val(n)||fail(n,'Bitte ausfüllen – '+input(n).closest('label').textContent.trim()+'.')
  }
  function count(n='qty',signed=false){
    const v=Number(required(n))
    if(!Number.isSafeInteger(v)||v===0||(!signed&&v<0)) fail(n,signed?'Gib eine ganze Zahl ungleich null ein.':'Gib eine ganze Zahl größer als null ein.')
    return v
  }
  function inventory(){
    const number=required('inventory')
    if([...Object.values(scenario.stock).flat(),...data.movements,...(data.drafts??[])].some(p=>p?.inventoryNumber?.toLowerCase()===number.toLowerCase()))
      fail('inventory','Diese Inventarnummer ist vergeben. Bitte wähle eine andere.')
    return number
  }
  function calendar(n){
    const value=required(n)
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(n,'Bitte ein vollständiges Datum eingeben.')
    try { midnight(value) } catch { fail(n,'Bitte prüfe die Jahreszahl. Das Datum lässt sich in Berliner Ortszeit nicht darstellen.') }
    return value
  }
  function draft(){
    const next=structuredClone(data)
    const summary=[]
    const show=(label,value)=>summary.push([label,value])
    const id=article?.id??uid()
    const stock=next.scenario.stock
    const part=input('part')?position():null
    if(kind==='new'||kind==='edit'){
      const a=article?next.catalog.articles.find(x=>x.id===id):{id,mode:val('mode')}
      a.name=required('name')
      a.number=required('number')
      if(catalog.articles.some(x=>x.id!==id&&x.number.toLowerCase()===a.number.toLowerCase()))
        fail('number','Diese Artikelnummer ist bereits vergeben. Bitte eine andere wählen.')
      a.kind=required('kind')
      a.unit=required('unit')
      show('Artikel',a.name+' · '+a.number)
      show('Art und Einheit',a.kind+' · '+a.unit+' · '+(a.mode==='single'?'Einzelstücke':'Menge'))
      for(const [key,label] of [['rentCents','Mietpreis'],['depositCents','Kaution']]){
        const price=val(key)
        const cents=Math.round(Number(price.replace(',','.'))*100)
        if(price&&(!/^\d+([.,]\d{1,2})?$/.test(price)||!Number.isSafeInteger(cents)))
          fail(key,'Bitte einen Betrag wie 12,50 eingeben.')
        a[key]=price?cents:null
        show(label,price?price+' €':'Keine Angabe')
      }
      if(val('policy')==='unknown') delete a.inspection
      else a.inspection=val('policy')==='time'?{value:count('months'),unit:'Monate'}:null
      show('Prüfung',a.inspection?(a.inspection.value===1?'Monatlich':'Alle '+a.inspection.value+' Monate'):input('policy').selectedOptions[0].textContent)
      if(!article){
        next.catalog.articles.push(a)
        stock[id]=[]
        if(input('initial').checked){
          const p={id:uid(),qty:a.mode==='single'?1:count(),bought:calendar('bought'),state:'ready'}
          if(a.mode==='single'){
            p.inventoryNumber=inventory()
            show('Inventarnummer',p.inventoryNumber)
          }
          const site=required('site'),place=required('place')
          stock[id].push(p)
          const base={articleId:id,part:p.id,qty:p.qty}
          next.locations.push({...base,site,place})
          next.movements.push({...base,id:uid(),date:p.bought,reason:'Erstbestand',kind:'in'})
          show('Erstbestand',p.qty+' '+a.unit+' · '+dateDE(p.bought)+' · Funktionsfähig')
          show('Lagerplatz',site+' · '+place)
        } else show('Erstbestand','0 '+a.unit)
      }
      a.assignments=[]
      for(const [i,{id,type,name}] of options.entries()){
        if(!input('assign'+i).checked) continue
        const qty=count('units'+i),purpose=required('purpose'+i),compatibleOnly=input('compatible'+i).checked
        a.assignments.push({type,id,name,qty,purpose,compatibleOnly})
        show(type==='set'?'Set':'Modell',name+' · '+qty+' × '+purpose+(compatibleOnly?' · Nur kompatibel':''))
      }
      if(!a.assignments.length) show('Zuordnungen','Keine')
    } else if(kind==='move'){
      const movement=val('movement'),date=calendar('date')
      const adding=movement==='in'
      const inventoryNumber=single&&adding?inventory():undefined
      const qty=count('qty',movement==='correction')*(movement==='out'?-1:1)
      if(single&&movement==='correction'&&qty>0)
        fail('qty','Diese Inventarnummer gehört schon zu einem Einzelstück. Wähle für ein weiteres Stück „Zugang“ und vergib eine neue Inventarnummer.')
      if(single&&Math.abs(qty)!==1) fail('qty','Bitte genau ein Exemplar erfassen.')
      if(!adding&&qty < -part.qty) fail('qty','Die Position enthält nur '+part.qty+' '+article.unit+'.')
      if(!adding&&date<part.bought) fail('date','Das Datum liegt vor dem Einkauf der Position.')
      const reason=val('reason')||fail('reason','Bitte den Grund für die Bewegung angeben.')
      next.drafts??=[]
      next.drafts.push({articleId:id,id:uid(),part:adding?null:part.id,date,qty,reason,kind:movement,inventoryNumber})
      show(movements[movement],(qty>0?'+':'')+qty+' '+article.unit)
      show('Position',adding?(inventoryNumber||'Neue Teilmenge'):partName(part))
      show('Datum',dateDE(date))
      show('Grund',reason)
      show('Auswirkung','Nur im Verlauf. Die angezeigten Mengen bleiben gleich.')
    } else if(kind==='location'){
      const rows=[...dialog.querySelectorAll('[data-place]')]
      if(!rows.length) fail('','Bitte mindestens einen Lagerplatz hinzufügen.')
      const places=rows.map(({dataset:{place:i}})=>({
        articleId:id,part:part.id,site:required('site'+i),place:required('place'+i),qty:count('qty'+i)
      }))
      if(places.reduce((sum,p)=>sum+p.qty,0)!==part.qty)
        fail('qty'+rows[0].dataset.place,single?'Bitte genau 1 Stück am Lagerplatz eintragen.':'Bitte alle '+part.qty+' '+article.unit+' auf die Lagerplätze verteilen.')
      next.locations=next.locations.filter(l=>l.articleId!==id||l.part!==part.id).concat(places)
      show('Position',partName(part))
      for(const p of places) show(p.qty+' '+article.unit,p.site+' · '+p.place)
    } else if(kind==='state'){
      const state=required('state')
      stock[id].find(x=>x.id===part.id).state=state
      show('Position',partName(part)+' · '+part.qty+' '+article.unit)
      show('Zustand',states[part.state]+' → '+states[state])
      show('Prüfverlauf','Unverändert')
    } else {
      const date=calendar('date'),result=required('result'),due=calendar('due')
      const affected=stock[id].filter(p=>!single||p.id===part.id)
      if(affected.some(p=>date<p.bought)) fail('date','Das Prüfdatum liegt vor dem Einkauf.')
      if(affected.some(p=>date<p.last)) fail('date','Das Prüfdatum liegt vor der letzten erfassten Prüfung.')
      if(due<=date) fail('due','Die nächste Prüfung muss nach dem Prüfdatum liegen.')
      next.inspections.push({articleId:id,part:part?.id??null,date,result,due})
      for(const p of affected) Object.assign(p,{last:date,result,due})
      show('Position',single?partName(part):'Gesamter Mengenbestand')
      show('Prüfdatum',dateDE(date))
      show('Ergebnis',results[result])
      show('Nächste Fälligkeit',dateDE(due))
      show('Zustand','Unverändert')
    }
    return {next,id,summary}
  }
  let pending=null
  const preview=find('[data-preview]')
  function toggle(value){
    pending=value
    preview.hidden=!value
    find('[data-entry]').hidden=!!value
    find('[data-back]').hidden=!value
    find('[type=submit]').textContent=value?'Im Beispiel übernehmen':'Änderungen prüfen'
    find('.lf-step span').textContent=value?'Vorschau':'Eingabe'
    if(value){
      preview.innerHTML='<dl class="lf-summary">'+value.summary.map(([key,v])=>
        '<div><dt>'+safe(key)+'</dt><dd>'+safe(v)+'</dd></div>').join('')+
        '</dl><p>Die Änderungen gelten nur für diese Beispieldaten. Beim Zurücksetzen gehen sie verloren.</p>'
    }
    find('.lf-body').scrollTop=0
    const target=value?preview:find('#lf-title')
    target.tabIndex=-1
    target.focus()
  }
  const resetError=()=>{
    error.textContent=''
    find('.lf-body').prepend(error)
    for(const node of dialog.querySelectorAll('[aria-invalid]')){
      node.removeAttribute('aria-invalid')
      node.removeAttribute('aria-describedby')
    }
  }
  form.oninput=resetError
  const opener=document.activeElement
  dialog.onclose=()=>{
    dialog.remove()
    if(opener?.isConnected) opener.focus()
  }
  find('[data-close]').onclick=()=>dialog.close()
  find('[data-back]').onclick=()=>toggle(null)
  const success={new:'Artikel angelegt',edit:'Artikel geändert',move:'Bewegung im Verlauf ergänzt',
    inspection:'Prüfung erfasst',location:'Lagerplätze geändert',state:'Zustand geändert'}
  form.onsubmit=e=>{
    e.preventDefault()
    if(noParts||!dialog.open) return
    if(pending){
      dialog.close()
      onConfirm(pending.next,pending.id,success[kind]+' · Beispieldaten')
      return
    }
    resetError()
    try { toggle(draft()) } catch(err) { if(err!==error) throw err }
  }
  dialog.showModal()
}
