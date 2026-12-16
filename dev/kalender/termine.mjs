import {esc,models,stamp,dayOf,shift} from './common.mjs'
import {instant,local} from '../lager/berlin.mjs'

const field=(key,label,value)=>`<label>${label}<input required type="datetime-local" name="${key}" value="${esc(value)}"></label>`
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
export function booking(model,day,api,order=null){
  if(!api.rights.includes('plan'))return api.error('Du hast nur Lesezugriff.')
  const ref=order?.ref??newRef('TEL')
  const original=order?.slot
  const initial=original?dayOf(original.party):day
  const command=f=>{
    const slot={delivery:f.delivery.checked,collection:f.collection.checked}
    for(const [key] of times)slot[key]=instant(f[key].value)
    const cmd=order?{action:'move',ref,slot,logisticsChecked:f.logistics.checked}:
      {action:'reserve',ref,model:f.model.value,slot}
    if(f.weekend.checked)cmd.weekend={checked:true,personAvailable:true,by:f.by.value.trim()}
    return cmd
  }
  const form=bind(api,original?'Umbuchen':'Telefonanfrage',`
    ${original?`<p><b>${esc(models[model])} · ${esc(ref)}</b><br>Bisheriger Feierbeginn · ${esc(stamp(original.party))}</p>`:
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
      <div class="fields">${times.map(([key,label,time])=>field(key,label,original?local(original[key]):initial+'T'+time)).join('')}</div>
    </details>
    <label class="option-row"><input name="weekend" type="checkbox">Wochenendanschluss einzeln geprüft und Personal verfügbar</label>
    <div hidden data-by><label>Geprüft von<input name="by" maxlength="80"></label></div>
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
      const period=(at,range)=>stamp(at)+(range?' bis '+stamp(at+7200000):'')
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
