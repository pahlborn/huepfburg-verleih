import {siteConfig} from '../../lib/site-config.ts'
import {esc,stamp} from './common.mjs'
import {wishInfo} from './termine.mjs'

const value=x=>x?esc(x):'<span class="m03-empty">Nicht angegeben</span>'
const money=n=>n==null?null:(n/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
const time=t=>t==null?null:stamp(t)+' Uhr'
const pair=(label,content)=>`<div><dt>${label}</dt><dd>${content}</dd></div>`
const stat=(label,x,sub)=>`<div><small>${label}</small><strong>${value(x)}</strong><small>${value(sub)}</small></div>`
const address=(street,zip,city)=>value(street)+'<br>'+value(zip)+' '+value(city)
function contacts(c){
  const category=c.business==null?null:c.business?'Firma/Verein':'Privat'
  return `<dl>
    ${pair('Name und Anschrift',value(c.firstName)+' '+value(c.lastName)+'<br>'+address(c.deliveryStreet,c.addressPostal,c.deliveryCity))}
    ${pair('Telefon und E-Mail',value(c.phone)+'<br>'+value(c.email))}
    ${pair('Privat, Firma oder Verein',value(category)+(c.business?'<br>'+value(c.company):''))}
    ${'recipient' in c?pair('Rechnung an',value(c.recipient)):''}
    ${'street' in c?pair('Rechnungsanschrift',address(c.street,c.postalCode,c.city)+'<br>'+value(c.billingEmail)+'<br>'+value(c.billingPhone)):''}
    ${pair('Anfragetext',value(c.notes))}
  </dl>`
}

export function reservationView(r,fromOpen) {
  const {wish,slot}=r
  const surface=siteConfig.surfaces.find(s=>s.value===r.surface)?.label
  const wishLabel=siteConfig.timeSlots.find(s=>s.value===wish.timeSlot)?.label
  const date=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',
    timeZone:'Europe/Berlin'}).format(new Date(wish.date+'T12:00Z'))
  return `<div class="m03">
    <nav class="m03-steps" aria-label="Vermietungsablauf">
      <button aria-current="step" data-reservation>Reservierung</button>
      ${['Packliste','Übergabe','Rücknahme','Wiedereinlagerung'].map(x=>'<button disabled>'+x+'</button>').join('')}
    </nav>
    <article class="m03-card">
      <div class="m03-title"><h3 tabindex="-1">Mini-Zirkus · Reservierung</h3><span class="m03-chip">Vorgemerkt</span></div>
      <div class="m03-ref"><span>${esc(r.ref)} · Online</span><span>Eingang ${value(time(r.receivedAt))}</span>
        <strong>Entscheiden bis ${value(time(r.dueAt))}</strong></div>
      ${r.conflict?'<p class="alert">Konflikt mit einer Sperre oder dem verfügbaren Material.</p>':''}
      <div class="m03-trip">
        ${stat('Miettag',date,surface)}
        ${stat('Selbstabholung','Wunsch',wishLabel)}
        ${stat('Gesamt für 1 Tag',money(r.rent),'Miete')}
        ${stat('Kaution separat',money(r.deposit),'Bei Übergabe')}
      </div>
      <div class="m03-columns">
        <aside class="m03-customer"><h3>Kundendaten</h3>${contacts(r.customer)}
          <section class="m03-material"><h3>Material</h3>
            ${r.lines.map(l=>`<div class="m03-item"><span>${esc(l.held)} × ${value(l.name)}
              <small>Artikelnr. ${value(l.number)}</small></span><span>Inventarnr. <b>${value(l.inventory)}</b></span></div>`).join('')}
          </section>
        </aside>
        <section class="m03-plan"><h3>Zeitplan</h3><small>Berliner Ortszeit</small>
          ${wishInfo(wish)}
          ${slot?`<dl>${[['Packbeginn',slot.pack],['Selbstabholung',slot.start],['Feierbeginn',slot.party],
            ['Rückgabe am Lager',slot.end],['Wieder einsatzbereit',slot.ready]].map(([label,t])=>pair(label,value(time(t)))).join('')}</dl>`:
            '<p><b>Termin offen</b> · Die Übergabezeiten sind noch abzustimmen.</p>'}
        </section>
      </div>
      <div class="m03-actions"><button data-close>${fromOpen?'Zurück zu offenen Terminen':'Zurück zum Kalender'}</button>
        <button class="primary m03-primary" data-edit-reservation>Im bisherigen Dialog bearbeiten</button></div>
    </article>
  </div>`
}
