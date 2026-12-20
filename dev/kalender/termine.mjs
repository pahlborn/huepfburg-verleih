import {request} from './http.mjs'
import {esc,models,stamp,dayOf,shift} from './common.mjs'
import {instant,local} from '../lager/berlin.mjs'
import {siteConfig} from '../../lib/site-config.ts'

const field=(key,label,value,required=true)=>`<label>${label}<input ${required?'required':''} type="datetime-local" name="${key}" value="${esc(value)}"></label>`
const actions=(label,preview=false)=>`<div class="actions">
  <button type="button" data-cancel>Abbrechen</button>
  ${preview?'<button type="button" data-preview>Vorschau</button>':''}
  <button class="primary" type="submit">${label}</button></div>`
const newRef=prefix=>prefix+'-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()
function bind(api,title,body,read){
  const dialog=api.show(title,`<form class="stack">${body}</form>`)
  const form=dialog.querySelector('form')
  form.querySelector('[data-cancel]').onclick=()=>api.back()
  form.onsubmit=e=>{
    e.preventDefault()
    try{api.save(read(form.elements))}
    catch(error){api.error(error.message)}
  }
  return form
}

// Calendar day differences, never inferred availability or elapsed rental hours.
function offset(from,to){
  return (Date.parse(to+'T00:00Z')-Date.parse(from+'T00:00Z'))/86400000
}
const times=[
  ['pack','Packbeginn','08:00'],['start','Übergabe','09:00'],
  ['party','Beginn der Feier','10:00'],['end','Rücknahme','19:00'],['ready','Wieder einsatzbereit','21:00']
]
const period=(at,range)=>stamp(at)+(range?' bis '+stamp(at+7200000):'')
const weekendFields=`
  <label class="option-row"><input name="weekend" type="checkbox">Wochenendanschluss einzeln geprüft und Personal verfügbar</label>
  <div hidden data-by><label>Geprüft von<input name="by" maxlength="80"></label></div>`

const showDate=d=>d.split('-').reverse().join('.')
const startDate=wish=>wish.timeSlot==='vortag'?shift(wish.date,-1):wish.date
export function wishInfo(wish){
  const {date,endDate,delivery,timeSlot,start,end,party}=wish
  const requested=siteConfig.timeSlots.find(x=>x.value===timeSlot)?.label
  function when(day,time,window){
    if(!time)return showDate(day)+' · Uhrzeit offen'
    if(!window)return showDate(day)+' · '+time
    try{return period(instant(day+'T'+time),true)}
    catch{return showDate(day)+' · '+time+' · Zeitumstellung klären'}
  }
  return `<p class="notice"><b>Kundenwunsch</b><br>
    ${delivery?'Lieferung':'Selbstabholung'} · ${esc(when(startDate(wish),start,delivery))}
    ${requested?'<br>Wunschzeit · '+esc(requested):''}<br>
    Feierbeginn · ${esc(when(date,party,false))}<br>
    ${delivery?'Abholung beim Kunden':'Rückgabe am Lager'} · ${esc(when(endDate,end,delivery))}</p>`
}

// An online wish is not an agreed time. Only an existing plan pre-fills the inputs.
export function schedule(order,api,assessment){
  if(!api.rights.includes('plan'))return api.error('Du hast nur Lesezugriff.')
  const {wish,slot,ref,model,version}=order
  const {date,delivery}=wish
  const outward=delivery?'Lieferung':'Selbstabholung'
  const inward=delivery?'Abholung beim Kunden':'Rückgabe am Lager'
  const optional=!assessment&&!wish.party
  const entry=(id,label)=>field(id,label,slot?.[id]!=null?local(slot[id]):'',id!=='party'||!optional)
  function command(f){
    const plan={delivery,collection:delivery}
    for(const [key] of times)plan[key]=key==='party'&&optional&&!f[key].value?null:instant(f[key].value)
    const reason=f.reason.value.trim()
    if(!reason)throw Error('Bitte die Absprache zum Termin eintragen.')
    const cmd={ref,version,slot:plan,reason,...(assessment?assessment.command(f):{action:'plan'})}
    if(f.agreed.checked)cmd.agreed=true
    if(f.weekend.checked)cmd.weekend={checked:true,personAvailable:true,by:f.by.value.trim()}
    return cmd
  }
  const form=bind(api,assessment?'Eignung prüfen':slot?'Zeitplan ändern':'Termin abstimmen',`
    <p><b>${esc(models[model])}</b> · ${esc(ref)}</p>
    ${wishInfo(wish)}
    ${assessment?.fields??''}
    <h3>Zeitplan · Berliner Ortszeit</h3>
    <p class="muted">${delivery?'Trage für beide Fahrten den Beginn des zweistündigen Zeitfensters ein.':'Trage für beide Übergaben die genauen Uhrzeiten ein.'}
      Plane die Zeit für Rücktransport, Reinigung, Trocknung und Kontrolle ein.</p>
    <div data-offers class="actions"></div>
    ${optional?'<p>Feierbeginn offen lassen, wenn keine Uhrzeit vereinbart ist.</p>':''}
    <div class="fields">
      ${entry('pack','Packbeginn')}
      ${entry('start',outward+(delivery?' ab':''))}
      ${entry('party','Beginn der Feier am '+esc(showDate(date)))}
      ${entry('end',inward+(delivery?' ab':''))}
      ${entry('ready','Wieder einsatzbereit')}
    </div>
    <div data-window class="notice" aria-live="polite"></div>
    <label>${assessment?'Eignungsnachweis und Absprache zum Termin':'Absprache zum Termin'}<input required name="reason" maxlength="200"></label>
    <p class="alert" data-changed></p>
    <label class="option-row"><input name="agreed" type="checkbox">${assessment?.agreement??'Der Kunde hat der Abweichung von der Wunschzeit zugestimmt.'}</label>
    ${weekendFields}
    ${assessment?.confirmation??(order.status==='booked'?'<p>Die Buchung ist bereits verbindlich. Du speicherst die vereinbarten Zeiten.</p>':'<p class="muted">Die Buchung bestätigst du nach dem Speichern separat.</p>')}
    <p role="status" data-result></p>
    ${actions(assessment?'Erneut prüfen und befristet vormerken':'Zeitplan speichern',true)}`,f=>{
      clearPreview()
      return command(f)
    })
  const f=form.elements
  if(assessment)form.querySelector('[type=submit]').setAttribute('data-convert','')
  let revision=0
  const result=form.querySelector('[data-result]')
  function clearPreview(){
    revision++
    result.textContent=''
    const feedback=form.closest('dialog').querySelector('#feedback')
    if(feedback)feedback.textContent=''
  }
  function refresh(event){
    clearPreview()
    if(assessment&&event?.target!==f.verified)f.verified.checked=false
    // Bei Ersatz für Set 2 gilt die Absprache nur für die gewählte Lösung am geprüften Ort.
    if(assessment?.agreement&&['site','alternative'].includes(event?.target.name))f.agreed.checked=false
    if(event?.target.type==='datetime-local'){
      // Consent and weekend checks belong to the exact plan that was reviewed.
      f.agreed.checked=false
      f.weekend.checked=false
    }
    form.querySelector('[data-by]').hidden=!f.weekend.checked
    f.by.required=f.weekend.checked
    const changed=[['start',outward],['party','Feierbeginn'],['end',inward]]
      .filter(([key])=>wish[key]&&f[key].value&&f[key].value.slice(11)!==wish[key])
    f.agreed.required=changed.length>0||!!assessment?.agreement
    form.querySelector('[data-changed]').textContent=changed.length?
      'Abweichung vom Kundenwunsch · '+changed.map(([,label])=>label).join(', ')+'. Bitte vorher abstimmen.':''
    const summary=form.querySelector('[data-window]')
    try{
      const windows=[]
      if(f.start.value)windows.push(outward+' · '+period(instant(f.start.value),delivery))
      if(f.end.value)windows.push(inward+' · '+period(instant(f.end.value),delivery))
      if(f.pack.value&&f.ready.value)windows.push('Belegung · '+stamp(instant(f.pack.value))+' bis '+stamp(instant(f.ready.value)))
      summary.textContent=windows.join('\n')
      summary.style.whiteSpace='pre-line'
    }catch(error){summary.textContent=error.message}
  }
  form.oninput=refresh
  refresh()
  if(document.querySelector('[data-times]')){
    const offers=form.querySelector('[data-offers]')
    request('/api/zeiten').then(r=>r.json()).then(({times})=>{
      for(const [key,day,label,options] of [
        ['start',startDate(wish),outward,delivery?times.delivery:times.pickup],
        ['end',wish.endDate,inward,delivery?times.collection:times.back]
      ]){
        if(!options.length)continue
        const select=document.createElement('select')
        select.add(new Option('Vermieterfenster übernehmen …',''))
        for(const t of options)select.add(new Option(period(instant(day+'T'+t),delivery),day+'T'+t))
        const wrapper=document.createElement('label')
        wrapper.append(label,select)
        offers.append(wrapper)
        select.onchange=()=>{
          if(!select.value)return
          f[key].value=select.value
          select.value=''
          f[key].dispatchEvent(new Event('input',{bubbles:true}))
        }
      }
    }).catch(()=>{offers.textContent='Vermieterfenster nicht verfügbar. Zeiten bitte manuell abstimmen.'})
  }
  form.querySelector('[data-preview]').onclick=async()=>{
    if(!form.reportValidity())return
    clearPreview()
    const index=revision
    result.textContent='Zeitplan wird geprüft …'
    try{
      const preview=await api.preview(command(f))
      if(index===revision&&form.isConnected)
        result.textContent=preview.conflict?'Konflikt. Zeitplan nicht gespeichert.':'Zeitplan geprüft. Noch nicht gespeichert.'
    }catch(error){
      if(index===revision&&form.isConnected){result.textContent='';api.error(error.message)}
    }
  }
}

export function booking(model,day,api,order=null){
  if(!api.rights.includes('plan'))return api.error('Du hast nur Lesezugriff.')
  const ref=order?.ref??newRef('TEL')
  const original=order?.slot
  const initial=original?(original.party===null?original.partyDate:dayOf(original.party)):day
  const command=f=>{
    const slot={delivery:f.delivery.checked,collection:f.collection.checked}
    for(const [key] of times)slot[key]=instant(f[key].value)
    const cmd=order?{action:'move',ref,slot,logisticsChecked:f.logistics.checked}:
      {action:'reserve',ref,model:f.model.value,slot}
    if(f.weekend.checked)cmd.weekend={checked:true,personAvailable:true,by:f.by.value.trim()}
    return cmd
  }
  const form=bind(api,original?'Umbuchen':'Telefonanfrage',`
    ${original?`<p><b>${esc(models[model])} · ${esc(ref)}</b><br>Bisheriger Feierbeginn · ${(original.party===null?'offen':esc(stamp(original.party)))}</p>`:
      '<p class="muted">Nur die Burg vormerken. Das Zubehör kann offenbleiben.</p>'}
    <div class="fields">
      ${original?'':`<label>Burg<select name="model">${Object.entries(models).map(([id,name])=>
        `<option value="${esc(id)}" ${model===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`}
      <label>${original?'Neuer Termin':'Termin'}<input name="day" required type="date" value="${esc(initial)}"></label>
      <label class="option-row"><input name="delivery" type="checkbox" ${original?.delivery?'checked':''}>Lieferung</label>
      <label class="option-row"><input name="collection" type="checkbox" ${original?.collection?'checked':''}>Abholung beim Kunden</label>
    </div>
    <p data-window class="notice"></p>
    <details><summary>Zeiten anpassen · Berlin</summary>
      <div class="fields">${times.map(([key,label,time])=>field(key,label,original?(original[key]===null?'':local(original[key])):initial+'T'+time)).join('')}</div>
    </details>
    ${weekendFields}
    ${original?'<label class="option-row"><input type="checkbox" name="logistics" required>Personal und Transport für den neuen Termin geprüft</label>':
      '<p role="status" class="notice" data-result></p>'}
    ${actions(original?'Umbuchung bestätigen':'Vormerken',!original)}`,command)
  const f=form.elements
  let base=initial,revision=0
  const result=form.querySelector('[data-result]')
  function refresh(){
    revision++
    if(result)result.textContent=''
    form.querySelector('[data-by]').hidden=!f.weekend.checked
    f.by.required=f.weekend.checked
    const summary=form.querySelector('[data-window]')
    try{
      const {slot:s}=command(f)
      summary.textContent=[
        (s.delivery?'Lieferung':'Selbstabholung')+' · '+period(s.start,s.delivery),
        (s.collection?'Abholung beim Kunden':'Rückgabe')+' · '+period(s.end,s.collection),
        'Belegung · '+stamp(s.pack)+' bis '+stamp(s.ready)
      ].join('\n')
      summary.style.whiteSpace='pre-line'
    }catch(error){summary.textContent=error.message}
  }
  f.day.onchange=()=>{
    if(!f.day.value)return
    const diff=offset(base,f.day.value)
    for(const [key] of times){
      const value=f[key].value
      if(value)f[key].value=shift(value.slice(0,10),diff)+value.slice(10)
    }
    base=f.day.value
    refresh()
  }
  f.party.onchange=()=>{
    if(f.party.value)base=f.day.value=f.party.value.slice(0,10)
    refresh()
  }
  form.oninput=refresh
  form.addEventListener('invalid',e=>{if(e.target.closest('details'))e.target.closest('details').open=true},true)
  refresh()
  if(!original)form.querySelector('[data-preview]').onclick=async()=>{
    if(!form.reportValidity())return
    const index=++revision
    result.textContent='Termin wird geprüft …'
    try{
      const preview=await api.preview(command(f))
      if(index===revision&&form.isConnected)
        result.textContent=preview.conflict?'Konflikt. Keine Vormerkung gespeichert.':'Termin geprüft. Noch keine Vormerkung gespeichert.'
    }catch(error){
      if(index===revision&&form.isConnected){result.textContent='';api.error(error.message)}
    }
  }
}

export function block(day,api,existing=null){
  const names={full:'Vollsperre',handover:'Übergabesperre'}
  const summary=existing?`<p>${esc(stamp(existing.from))} bis ${esc(stamp(existing.to))}<br>${esc(existing.reason)}</p>`:''
  if(!api.rights.includes('plan'))return api.show(existing?names[existing.type]:'Sperre',summary+'<p>Nur lesen</p>')
  const ref=existing?.ref??newRef('SP')
  return bind(api,existing?names[existing.type]:'Sperre eintragen',`
    ${existing?summary:`<label>Art der Sperre<select name="kind"><option value="full">Vollsperre</option><option value="handover">Übergabesperre</option></select></label>
      <p class="muted">Die Vollsperre verhindert neue Mieten im Zeitraum. Die Übergabesperre betrifft nur Übergaben. Bestehende Buchungen bleiben erhalten.</p>
      <div class="fields">${field('from','Beginn · Berlin',day+'T00:00')}${field('to','Ende · Berlin',shift(day,1)+'T00:00')}</div>`}
    <label>${existing?'Grund für die Aufhebung':'Grund'}<input name="reason" required maxlength="200"></label>
    ${actions(existing?'Sperre aufheben':'Sperre speichern')}`,
    f=>existing?{action:'unblock',ref,blockKey:existing.key,reason:f.reason.value.trim()}:
      {action:'block',ref,type:f.kind.value,from:instant(f.from.value),to:instant(f.to.value),reason:f.reason.value.trim()})
}
