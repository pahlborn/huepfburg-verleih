import {instant} from '../lager/berlin.mjs'
import {stamp,esc} from './common.mjs'

const euros=n=>(n/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})

// Loaded only by the loopback DEV server. No link, customer login or payment provider.
window.testBooking=async function(order,{call,save,show,error}){
  const {ref,version}=order
  const heading=show('Testmandat','<p>Stand wird gelesen …</p>').querySelector('h2')
  let data
  try{data=await call({action:'devBooking',ref})}
  catch(e){if(heading.isConnected)error(e.message);return}
  if(!heading.isConnected||!heading.closest('dialog').open)return
  const {phase,stale,invitation:i,conditions}=data
  let body,command
  if(!phase||stale&&phase==='invited'){
    body=`${stale?'<p>Die vorige Einladung ist überholt. Bitte den Auftrag neu prüfen.</p>':''}
      <label>Gültig bis · Berliner Ortszeit<input type="datetime-local" name="expires" required></label>
      <button class="primary">Prüfen und Einladung simulieren</button>`
    command=f=>({action:'devInvite',expiresAt:instant(f.expires.value)})
  }else if(stale||i.version!==version){
    body='<p>Die Zustimmung passt nicht mehr zum aktuellen Stand. Bitte den Vorgang klären.</p>'
  }else{
    body=`<p>Übergabe · ${stamp(i.slot.start)} · Rücknahme · ${stamp(i.slot.end)}<br>Einladung gültig bis ${stamp(i.expiresAt)}</p>
      <ul>${i.lines.map(l=>'<li>'+esc(l.label)+' · '+euros(l.cents)+'</li>').join('')}</ul>
      <p>Miete einschließlich Extras und Lieferung · ${euros(i.amountCents)} offen<br>Kaution · ${euros(i.depositCents)} separat</p>`
    if(phase==='invited'){
      body+=`<h3>Kundensicht · Einrichtung für 0,00 €</h3>
        <p>Sie bezahlen erst bei Abholung oder Lieferung – wahlweise bar oder mit Ihrer hinterlegten Kreditkarte.
        Sie leisten keine Vorauszahlung. Für Stornokosten, Nichtabholung oder Nachforderungen erhalten Sie bei einem fälligen Restbetrag eine Rechnung mit einem neuen Zahlungslink.</p>
        <details><summary>Zahlungsbedingungen · Entwurf R03</summary><p style="white-space:pre-line">${esc(conditions)}</p></details>
        <label class="option-row"><input type="checkbox" required name="consent">${esc(i.text)}</label>
        <button class="primary">Zustimmung und Testkarte simulieren</button>`
      command=f=>({action:'devConsent',invitationId:i.id,accepted:f.consent.checked,text:i.text,
        amountCents:i.amountCents,depositCents:i.depositCents})
    }else if(phase==='consented'){
      body+='<p>Testkarte für 0,00 € eingerichtet. Annahme durch Vermieter steht aus.</p><button class="primary">Im DEV verbindlich buchen</button>'
      command=()=>({action:'devAccept',invitationId:i.id})
    }else body+='<p>Gebucht. Kalender und beide Bestätigungen lokal simuliert.</p>'
  }
  const dialog=show('Testmandat · '+ref,`<form class="stack"><p class="notice">Lokale Simulation · keine Zahlung und kein Versand</p>
    ${body}<button type="button" data-back>Zurück</button></form>`)
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    try{if(command)save({ref,version,...command(e.target.elements)})}catch(err){error(err.message)}
  }
}
