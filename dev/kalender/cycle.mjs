import {esc,stamp} from './common.mjs'

// Read model and allowed actions come from the server. This module owns no stock or workflow state.
const steps=[['reservation','Reservierung'],['pack','Packliste'],['handover','Übergabe'],['return','Rücknahme'],['storage','Wiedereinlagerung']]
const labels={pack:'Packen bestätigen',finishPack:'Packabschluss bestätigen',issue:'Ausgabe bestätigen',return:'Rücknahme bestätigen',check:'Prüfung bestätigen',release:'Freigabe bestätigen'}
const actionsFor={pack:['pack'],handover:[],return:['return'],storage:['check','release']}
const text=value=>value==null||value===''?'Nicht angegeben':esc(value)
const permitted=(entry,action)=>Array.isArray(entry?.actions)&&entry.actions.includes(action)
const correctable=(entry,step)=>Array.isArray(entry?.corrections)&&entry.corrections.includes(step)
const correctionNames={pack:'Packen',finishPack:'Packabschluss',issue:'Ausgabe',return:'Rücknahme',check:'Prüfung',release:'Freigabe'}
const correctionSteps={pack:['pack','finishPack'],handover:['issue'],return:['return'],storage:['check','release']}
const correctionForm=(step,index='')=>`<div class="cycle-correction"><strong>${correctionNames[step]} korrigieren</strong>
  <label>Grund<input data-cycle-correction-reason="${step}" data-cycle-index="${index}" maxlength="240"></label>
  <label class="cycle-confirm"><input type="checkbox" data-cycle-confirm="${step}" data-cycle-index="${index}"> Korrektur ausdrücklich bestätigen</label>
  <button type="button" data-cycle-action="correct" data-cycle-correction="${step}" ${index!==''?`data-cycle-index="${index}"`:''}>Korrektur ausführen</button></div>`

/** Render the supplied snapshot. Never infer permissions or persisted progress. */
export function cycleView(cycle,step=cycle?.resumeStep??'pack') {
  const active=steps.some(([id])=>id===step)?step:'pack'
  const items=Array.isArray(cycle?.items)?cycle.items:[]
  const open=items.filter(item=>!item.issued).length
  const allowed=actionsFor[active]||[]
  const preview=active==='pack'?cycle?.previews?.pickup:active==='return'?cycle?.previews?.return:null
  const previewName=active==='pack'?(cycle.delivery?'Liefervorschau':'Abholvorschau'):'Rücknahmevorschau'
  const caption=(id,label)=>cycle.delivery?({handover:'Lieferung',return:'Rückholung'}[id]??label):label
  const issueText=cycle.delivery?'Lieferung und Aufbau bestätigen':open===1?'Offenes Stück ausgeben':
    'Alle offenen Positionen ausgeben'
  const quantity=(item,index,action)=>{
    const limit=item.limits?.[action]
    if(!item.bulk||!limit)return ''
    return `<label class="cycle-inspection">Menge · höchstens ${limit}
      <input type="number" min="1" max="${limit}" step="1" required value="${limit}" inputmode="numeric"
        aria-label="Menge für ${labels[action]} · ${text(item.name)}" data-cycle-qty="${action}" data-cycle-index="${index}"></label>`
  }
  return `<div class="m03 cycle" data-cycle-step="${active}">
    <nav class="m03-steps" aria-label="Vermietungsablauf">${steps.map(([id,label])=>`<button type="button" data-cycle-step-button="${id}" ${id===active?'aria-current="step"':''}>${caption(id,label)}</button>`).join('')}</nav>
    <article class="m03-card">
      <div class="m03-title"><h3 tabindex="-1">${text(cycle?.title||'Materialkreislauf')} · ${caption(active,steps.find(([id])=>id===active)[1])}</h3><span class="m03-chip">${text(cycle?.status)}</span></div>
      <p class="m03-ref">Referenz ${text(cycle?.ref)} · Stand ${text(cycle?.version)}</p>
      ${cycle?.message?`<p class="notice">${esc(cycle.message)}</p>`:''}
      ${active==='reservation'?`<p>Die Buchungsdaten und der Termin werden im Reservierungsdialog angezeigt.</p><button type="button" data-edit-reservation>Reservierungsdetails öffnen</button>`:''}
      <div class="cycle-finance"><span>Miete/Zahlung: ${text(cycle?.payment)}</span><span>Kaution: ${text(cycle?.deposit)}</span></div>
      <h3>Stücke</h3>
      ${items.length?`<ul class="cycle-items">${items.map((item,index)=>`<li class="cycle-item">
        <div><strong>${text(item.name)}</strong>${item.bulk?`<small>Artikelnummer: ${text(item.inventory)} · Position: ${text(item.part)}</small>
        <small>${item.held} Stück · ${item.returned} zurück · ${item.limits.return} beim Kunden · ${item.limits.check} zur Prüfung · ${item.limits.release} geprüft · ${item.cleared} freigegeben</small>`:`<small>Inventarnummer: ${text(item.inventory)}</small>`}
        ${item.at!=null?`<small>Letzte Bewegung: ${stamp(item.at)} Uhr</small>`:''}
        <small>Aufenthalt: ${text(item.location)} · Zustand: ${text(item.condition)}</small>
        ${active==='pack'&&item.issued?'<small>Früherer Packstand: '+(item.packed?'gepackt':'offen')+'</small>':''}</div>
        ${active==='storage'&&permitted(item,'check')?`<fieldset class="cycle-inspection"><legend>Prüfung für ${text(item.name)}</legend>
          ${[['clean','Sauber'],['dry','Trocken'],['passed','Geprüft']].map(([key,label])=>`<label>${label}<select data-cycle-check="${key}" data-cycle-index="${index}"><option value="">Bitte auswählen</option><option value="true">Ja</option><option value="false">Nein</option></select></label>`).join('')}
          <label>Grund oder Ergebnis<input data-cycle-check="reason" data-cycle-index="${index}" maxlength="240" autocomplete="off"></label></fieldset>`:''}
        <div class="cycle-item-actions">${allowed.filter(action=>permitted(item,action)&&item.id!=null).map(action=>`${quantity(item,index,action)}<button type="button" data-cycle-action="${action}" data-cycle-index="${index}">${cycle.delivery&&action==='return'?'Abbau und Rückholung bestätigen':labels[action]}</button>`).join('')}</div>
        ${(correctionSteps[active]||[]).filter(step=>step!=='finishPack'&&correctable(item,step)&&item.id!=null).map(step=>correctionForm(step,index)).join('')}
      </li>`).join('')}</ul>`:'<p>Keine Stückdaten übergeben.</p>'}
      ${active==='pack'&&permitted(cycle,'finishPack')?'<div class="m03-actions"><button type="button" class="primary m03-primary" data-cycle-action="finishPack">Packabschluss bestätigen</button></div>':''}
      ${active==='handover'&&permitted(cycle,'issue')&&open&&items.every(item=>item.id!=null)&&new Set(items.map(item=>item.id)).size===items.length?`<div class="m03-actions"><button type="button" class="primary m03-primary" data-cycle-action="issue">${issueText}</button></div>`:''}
      ${active==='pack'&&correctable(cycle,'finishPack')?correctionForm('finishPack'):''}
      <p class="alert" role="alert" data-cycle-error></p>
      ${preview!=null?`<section class="cycle-preview"><h3>${previewName}</h3><p>${esc(preview)}</p><p>Vorschau aus dem übergebenen Stand · kein Versand</p><button type="button" data-cycle-print="${active==='pack'?'pickup':'return'}">Vorschau drucken</button></section>`:''}
    </article>
  </div>`
}

/** Callbacks perform and refresh actions; this view never mutates the snapshot. */
export function bindCycle(root,cycle,{onAction,onStep,onPrint}={}) {
  const listener=async event=>{
    const button=event.target.closest('button')
    if(!button||!root.contains(button)||button.disabled)return
    if(button.dataset.cycleStepButton){onStep?.(button.dataset.cycleStepButton);return}
    if(button.dataset.cyclePrint){
      try {(onPrint||printCycle)(button.dataset.cyclePrint,cycle)}
      catch(e){root.querySelector('[data-cycle-error]').textContent=e?.message||'Druckvorschau konnte nicht geöffnet werden.'}
      return
    }
    const action=button.dataset.cycleAction
    if(!action||!onAction)return
    const item=button.dataset.cycleIndex==null?null:cycle.items?.[Number(button.dataset.cycleIndex)]
    const step=button.dataset.cycleCorrection
    if(action==='correct') {
      if(!correctionNames[step]||!correctable(item||cycle,step)||(item?item.id==null:step!=='finishPack'))return
    } else if(item?!permitted(item,action)||item.id==null:!permitted(cycle,action))return
    const issueIds=action==='issue'?cycle.items?.filter(entry=>!entry.issued).map(entry=>entry.id):[]
    if(action==='issue'&&(!issueIds||!issueIds.length||issueIds.some(id=>id==null)||new Set(issueIds).size!==issueIds.length))return
    const error=root.querySelector('[data-cycle-error]')
    const quantity=root.querySelector(`[data-cycle-qty="${action}"][data-cycle-index="${button.dataset.cycleIndex}"]`)
    if(quantity&&!quantity.checkValidity()){
      error.textContent='Ganze Stückzahl innerhalb der offenen Menge eingeben.'
      quantity.focus()
      return
    }
    let inspection
    if(action==='check') {
      const fields=[...root.querySelectorAll('[data-cycle-check]')].filter(el=>el.dataset.cycleIndex===button.dataset.cycleIndex)
      const values=Object.fromEntries(fields.map(el=>[el.dataset.cycleCheck,el.value.trim()]))
      const missing=fields.find(el=>!el.value.trim())
      if(missing||fields.length!==4){error.textContent='Bitte sauber, trocken, geprüft und den Grund oder das Ergebnis für dieses Stück angeben.';missing?.focus();return}
      inspection={clean:values.clean==='true',dry:values.dry==='true',passed:values.passed==='true',reason:values.reason}
    }
    let correction
    if(action==='correct') {
      const container=button.closest('.cycle-correction')
      const input=container.querySelector('[data-cycle-correction-reason]')
      const confirm=container.querySelector('[data-cycle-confirm]')
      if(!input.value.trim()||!confirm.checked){error.textContent='Bitte Grund eingeben und die Korrektur ausdrücklich bestätigen.';(!input.value.trim()?input:confirm).focus();return}
      correction={step,confirmed:true,reason:input.value.trim()}
    }
    error.textContent=''
    const actionButtons=[...root.querySelectorAll('[data-cycle-action]')].filter(el=>!el.disabled)
    actionButtons.forEach(el=>{el.disabled=true})
    try { await onAction({action,ref:cycle.ref,version:cycle.version,...(quantity?{qty:quantity.valueAsNumber}:{}),itemIds:item?[item.id]:issueIds,...(inspection?{inspection}:{}),...(correction||{})}) }
    catch(e){
      error.textContent=e?.message||'Die Aktion konnte nicht bestätigt werden. Bitte den Stand neu laden.'
      // A failed or uncertain write must be reconciled by the owner; never retry from stale state.
    }
  }
  root.addEventListener('click',listener)
  return ()=>root.removeEventListener('click',listener)
}

/** Print only the text preview in a separate document, never the surrounding page. */
export function printCycle(kind,cycle) {
  if(!['pickup','return'].includes(kind)||typeof cycle?.previews?.[kind]!=='string') return
  const preview=window.open('','_blank','width=720,height=800')
  if(!preview) throw new Error('Das Druckfenster konnte nicht geöffnet werden.')
  preview.document.title=kind==='pickup'?(cycle.delivery?'Liefervorschau':'Abholvorschau'):'Rücknahmevorschau'
  const heading=preview.document.createElement('h1')
  heading.textContent=preview.document.title
  const body=preview.document.createElement('pre')
  body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font:16px/1.5 system-ui,sans-serif'
  body.textContent=cycle.previews[kind]
  preview.document.body.replaceChildren(heading,body)
  preview.focus()
  preview.print()
}
