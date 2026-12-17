// Unverbindliche Anfragen stehen außerhalb der Kalenderbelegung.
// Bestand und Auswertung liefert ausschließlich der Dispositionsdienst.
import {siteConfig} from '../../lib/site-config.ts'
import {getExtra} from '../../lib/extras.ts'
import {esc,models,stamp} from './common.mjs'
import {schedule,wishInfo} from './termine.mjs'

const reasons={site:'Standort ungeeignet',equipment:'Ausrüstung fehlt',availability:'Termin oder Bestand belegt',other:'Sonstiger Grund'}
const alternatives={ground:'Geeigneter Boden für Erdnägel',fixed:'Geprüfte Festpunkte',other:'Andere nachgewiesene Lösung'}
const status={open:'Offen',converted:'In Vormerkung übernommen',declined:'Abgelehnt'}
const surface=q=>q.surface==='sonstiges'?'Anderer Untergrund':siteConfig.surfaces.find(s=>s.value===q.surface)?.label??q.surface
const date=d=>d.split('-').reverse().join('.')
const options=choices=>Object.entries(choices).map(([key,title])=>`<option value="${key}">${title}</option>`).join('')
const back='<button data-inquiry-back>Zurück zu den Anfragen</button>'
const badge=q=>`<span class="badge ${q.status==='open'?'inquiry-open':'block'}">${esc(status[q.status])}</span>`
const summary=rows=>`<dl class="summary">${rows.filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
function locationOf(q){
  const v=q.values
  if(!v||!q.wish.delivery)return ''
  return (v.otherDelivery?[v.venueStreet,v.venuePostal,v.venueCity]:[v.deliveryStreet,v.addressPostal,v.deliveryCity]).filter(Boolean).join(' ')
}
function request(q,privateDetails=true){
  return summary([
    ['Modell',models[q.model]],['Untergrund',surface(q)],
    ['Verankerung',q.values?.anchoringUnclear?'Noch ungeklärt':''],
    ['Lieferort',privateDetails&&locationOf(q)],
    ['Zubehör',q.extras.map(id=>getExtra(id)?.name??id).join(', ')||'Kein Zubehör'],
    ['Hinweise',privateDetails&&q.notes]
  ])
}
function listing(rows){
  const sorted=[...rows].sort((a,b)=>a.receivedAt-b.receivedAt)
  const links=items=>items.map(q=>{
    const w=q.wish
    const range=date(w.date)+(w.endDate&&w.endDate!==w.date?' – '+date(w.endDate):'')
    return `<button class="order-link" data-inquiry="${esc(q.ref)}">
      <span>${esc(models[q.model])} · ${esc(surface(q))}
        <small>Wunschtermin · ${esc(range)}</small><small>${esc(q.ref)}</small></span>${badge(q)}</button>`
  }).join('')
  const open=sorted.filter(q=>q.status==='open')
  const done=sorted.filter(q=>q.status!=='open').reverse()
  return `<div class="row"><h3>Offen · ${open.length}</h3>
      <div class="actions"><button data-update>Aktualisieren</button><button data-inquiry-stats>Auswertung</button></div></div>
    <p>Alle Wunschtermine, unabhängig von der Kalenderwoche. Offene Anfragen halten weder Burg noch Zubehör frei.</p>
    <div class="inquiry-list">${links(open)||'<p>Keine offenen Anfragen.</p>'}
      ${done.length?`<h3>Erledigt · ${done.length}</h3>${links(done)}`:''}</div>`
}
function stats(rows){
  return `<p>Alle Anfragen nach Modell, Untergrund und Ergebnis. Die Anzahl sagt nichts über entgangenen Umsatz aus.</p>
    <div class="inquiry-stats">${rows.map(r=>`<div><div><b>${esc(models[r.model])} · ${esc(surface(r))}</b>
      <small>${esc([status[r.status],reasons[r.reasonCode],alternatives[r.alternative]].filter(Boolean).join(' · '))}</small>
      </div><strong>${esc(r.count)}</strong></div>`).join('')||'<p>Noch keine Anfragen.</p>'}</div>${back}`
}
function details(q,rights,note){
  const plan=rights.includes('plan')
  return `<section class="stack" data-inquiry-detail="${esc(q.ref)}">
    ${note?`<p role="status" class="notice">${esc(note)}</p>`:''}
    <div class="row">${badge(q)}<small>Eingang · ${stamp(q.receivedAt)} · Stand ${esc(q.version)}</small></div>
    <b>${esc(q.ref)}</b>
    ${q.status==='open'?'<p>Keine Vormerkung. Keine Zahlung. Diese Anfrage hält weder Termin noch Material frei.</p>':''}
    ${wishInfo(q.wish)}
    ${request(q,plan)}
    ${plan&&q.status==='open'&&q.values?summary([['Kontakt',[q.values.firstName,q.values.lastName].filter(Boolean).join(' ')],['Telefon',q.values.phone],['E-Mail',q.values.email]]):''}
    ${q.status==='declined'?summary([['Absagegrund',reasons[q.reasonCode]],['Begründung',plan&&q.reason]]):''}
    ${q.status==='converted'?summary([['Lösung',alternatives[q.alternative]],['Aufstellort',plan&&q.site],['Nachweis',plan&&q.reason],['Vorgang',q.orderRef]]):''}
    ${q.orderRef?'<button data-order>Vorgang öffnen</button>':''}
    ${q.status==='open'&&rights.includes('plan')?`<div class="actions">${rights.includes('inspect')?'<button data-assess class="primary">Eignung prüfen</button>':''}<button data-decline>Ablehnen</button></div>`:''}
    <div class="actions">${back}<button data-update>Aktualisieren</button></div></section>`
}
function decline(q,api){
  const dialog=api.show('Anfrage ablehnen',`
    <p>${esc(models[q.model])} · ${esc(q.ref)}</p>${wishInfo(q.wish)}
    <form class="stack">
      <label>Absagegrund<select required name="reasonCode"><option value="">Bitte auswählen</option>${options(reasons)}</select></label>
      <label>Begründung<input required name="reason" maxlength="200"></label>
      <div class="actions"><button type="button" data-cancel>Abbrechen</button><button data-decline-save class="primary">Anfrage ablehnen</button></div>
    </form>`)
  dialog.querySelector('[data-cancel]').onclick=api.back
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const f=e.target.elements,reason=f.reason.value.trim()
    if(!reason)return api.error('Bitte begründe die Ablehnung.')
    api.save({action:'declineInquiry',ref:q.ref,version:q.version,reasonCode:f.reasonCode.value,reason})
  }
}
function assess(q,api){
  const replace=q.extras.includes('safety-set-2')
  schedule(q,api,{
    fields:`${request(q)}
      <h3>Aufstellort und Absicherung</h3>
      <p>Prüfe zuerst geeignete Alternativen vor Ort. Wassersäcke kommen nur als letzte Option infrage und lassen sich hier nicht vormerken.</p>
      ${replace?'<p class="alert">Safety-Set 2 ist nicht freigegeben. Vereinbare mit dem Kunden Safety-Set 1 und eine geeignete Verankerung, bevor du fortfährst.</p>':''}
      <label>Geprüfter Aufstellort<input required name="site" maxlength="120" value="${esc(locationOf(q))}"></label>
      <label>Geeignete Lösung<select required name="alternative"><option value="">Bitte auswählen</option>${options(alternatives)}</select></label>`,
    agreement:replace?'Der Kunde hat Safety-Set 1 statt Set 2, der alternativen Verankerung und den geplanten Zeiten zugestimmt.':null,
    confirmation:`<label class="option-row"><input required type="checkbox" name="verified">Ich habe die Eignung von Standort, Verankerung und Fallschutz für diese Burg geprüft und dokumentiert.</label>
      <p>Die Vorschau reserviert nichts. Beim Vormerken werden Termin und Material erneut geprüft. Die Buchung bestätigst du separat.</p>`,
    command(f){
      const site=f.site.value.trim()
      if(!site)throw Error('Bitte gib den geprüften Aufstellort an.')
      return {action:'convertInquiry',site,alternative:f.alternative.value,verified:f.verified.checked}
    }
  })
}

export async function inquiries(api,ref='',note='',focus='h2'){
  api.hash(ref)
  const dialog=api.show(note||'Anfragen',`${note?'<p>Referenz · '+esc(ref)+'</p>':''}<p role="status">Daten werden geladen …</p>`)
  if(note)dialog.querySelector('[data-close]').disabled=true
  const loading=dialog.querySelector('[role=status]')
  const open=(id,focus)=>inquiries(api,id,'',focus)
  try{
    const reply=await api.call(ref?{action:'inquiry',ref}:{action:'inquiries'})
    if(!loading.isConnected||!dialog.open)return
    if(!ref){
      api.show('Anfragen',listing(reply.inquiries),focus)
      dialog.querySelector('[data-update]').onclick=()=>open('','[data-update]')
      dialog.querySelector('[data-inquiry-stats]').onclick=()=>{
        api.show('Auswertung',stats(reply.stats))
        dialog.querySelector('[data-inquiry-back]').onclick=()=>open('','[data-inquiry-stats]')
      }
      for(const row of dialog.querySelectorAll('[data-inquiry]'))row.onclick=()=>open(row.dataset.inquiry)
      return
    }
    const q=reply.inquiry
    const render=selector=>{
      api.show('Unverbindliche Anfrage',details(q,reply.rights,note),selector)
      dialog.querySelector('[data-inquiry-back]').onclick=()=>open('',`[data-inquiry="${CSS.escape(ref)}"]`)
      dialog.querySelector('[data-update]').onclick=()=>open(ref)
      const order=dialog.querySelector('[data-order]')
      if(order)order.onclick=()=>api.openOrder(q.wish.date,q.orderRef)
      const assessButton=dialog.querySelector('[data-assess]')
      if(assessButton)assessButton.onclick=()=>assess(q,{...api,back:()=>render('[data-assess]')})
      const declineButton=dialog.querySelector('[data-decline]')
      if(declineButton)declineButton.onclick=()=>decline(q,{...api,back:()=>render('[data-decline]')})
    }
    render(focus)
  }catch(e){
    if(note)throw e
    if(!loading.isConnected||!dialog.open)return
    api.show('Anfragen',`<p class="alert">${esc(note)} ${esc(e.message)}</p><button data-update>Erneut laden</button>`)
    dialog.querySelector('[data-update]').onclick=()=>open(ref)
  }
}
