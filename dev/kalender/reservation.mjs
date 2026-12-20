import {siteConfig} from '../../lib/site-config.ts'
import {esc,stamp,dayOf,clock,shift,models} from './common.mjs'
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
  const {wish,slot,editor}=r
  const delivery=wish.delivery
  const outbound=delivery?'Lieferung mit Aufbau':'Selbstabholung'
  const inbound=delivery?'Rückholung mit Abbau':'Rückgabe am Lager'
  const model=models[r.model??'M']
  const days=r.price?.days??1
  const c=r.customer
  const readOnly=Boolean(editor?.phase)
  const plan=editor?.plan
  const surface=siteConfig.surfaces.find(s=>s.value===r.surface)?.label
  const wishLabel=siteConfig.timeSlots.find(s=>s.value===wish.timeSlot)?.label
  // Existing plan values are instants; an absent time stays empty.
  const dateFor=(key,fallback)=>plan?.[key+'Date']??(slot?.[key]!=null?dayOf(slot[key]):fallback)
  const timeFor=key=>plan?plan[key]??'':slot?.[key]!=null?clock(slot[key]):''
  const startDate=wish.timeSlot==='vortag'?shift(wish.date,-1):wish.date
  const rows=[
    ['pack','Packbeginn',dateFor('pack',startDate),true],
    ['start',outbound,dateFor('start',startDate),false],
    ['party','Beginn der Feier',dateFor('party',wish.date),false],
    ['end',inbound,dateFor('end',wish.endDate),false],
    ['ready','Wieder einsatzbereit',dateFor('ready',wish.endDate),true]
  ]
  const windowSelect=(key,label)=>{
    const options=editor?.windows?.[key]??[]
    const selected=plan?.[key]??(options.length===1?options[0]:'')
    return `<label class="m03-window-field ${options.length===1?'m03-single-window':''}"><span>${label}</span><select name="${key}" aria-label="${label}" ${readOnly?'disabled':''}>
      <option value="">${options.length?'Bitte wählen':'Noch zu klären'}</option>
      ${selected&&!options.includes(selected)?`<option value="${esc(selected)}" selected>${esc(selected)} · nicht mehr verfügbar</option>`:''}
      ${options.map(option=>`<option value="${esc(option)}" ${option===selected?'selected':''}>${esc(option)}</option>`).join('')}
    </select></label>`
  }
  const selectedWindow=key=>plan?.[key]??(editor?.windows?.[key]?.length===1?editor.windows[key][0]:'')
  const windowBoundary=(key,which)=>{
    const match=/^(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})$/.exec(selectedWindow(key))
    return match?match[which]:''
  }
  const material=`<section class="m03-material m03-material-inline"><h3>Material</h3><div class="m03-material-list">
    ${r.lines.map(l=>`<span>${esc(l.held)} × ${value(l.name)} <small>Artikelnr. ${value(l.number)}${l.inventory?' · Inventarnr. '+value(l.inventory):''}</small></span>`).join('')}
  </div></section>`
  const planRow=([key,label,day,editable])=>`<div class="m03-plan-row">
    <div><strong>${label}</strong>${key==='pack'?`<small class="m03-internal" data-r02-pack-hint>Intern${windowBoundary('pickup',1)?' · bis '+esc(windowBoundary('pickup',1))+' Uhr':''}</small>`:key==='ready'?`<small class="m03-internal" data-r02-ready-hint>Intern${windowBoundary('back',2)?' · ab '+esc(windowBoundary('back',2))+' Uhr':''}</small>`:''}</div>
    ${editable?`<label class="m03-plan-field"><span>Datum</span><input type="date" name="${key}Date" aria-label="${label} Datum" value="${esc(day)}" ${readOnly?'disabled':''}></label>`:
      `<label class="m03-plan-field m03-fixed-date"><span>Datum</span><input type="date" aria-label="${label} Datum" value="${esc(day)}" readonly></label>`}
    <span class="m03-plan-window"><small>Zeitfenster</small>${key==='start'?windowSelect('pickup','Zeitfenster '+outbound):key==='end'?windowSelect('back','Zeitfenster '+inbound):'—'}</span>
    <label class="m03-plan-field m03-time-field"><span>Optional</span><input type="time" name="${key}" aria-label="${label} Uhrzeit (optional)" value="${esc(timeFor(key))}" ${readOnly?'disabled':''}></label>
  </div>`
  const date=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',
    timeZone:'Europe/Berlin'}).format(new Date(wish.date+'T12:00Z'))
  return `<div class="m03">
    <nav class="m03-steps" aria-label="Vermietungsablauf">
      <button aria-current="step" data-reservation>Reservierung</button>
      ${['Packliste','Übergabe','Rücknahme','Wiedereinlagerung'].map(x=>'<button disabled>'+x+'</button>').join('')}
    </nav>
    <article class="m03-card">
      <div class="m03-title"><h3 tabindex="-1">${esc(model)} · Reservierung</h3><span class="m03-chip">Vorgemerkt</span></div>
      <div class="m03-ref"><span>${esc(r.ref)} · Online</span><span>Eingang ${value(time(r.receivedAt))}</span>
        <strong>${readOnly?'Einladung bis '+value(time(editor.expiresAt)):'Entscheiden bis '+value(time(r.dueAt))}</strong></div>
      ${r.conflict?'<p class="alert">Konflikt mit einer Sperre oder dem verfügbaren Material.</p>':''}
      <div class="m03-trip">
        ${stat(days===1?'Miettag':'Mietzeit',date+(days===1?'':' – '+wish.endDate.split('-').reverse().join('.')),surface)}
        ${stat(outbound,'Wunsch',wishLabel)}
        ${stat('Gesamt für '+days+(days===1?' Tag':' Tage'),money(r.rent),'Gesamtpreis der Miete')}
        ${stat('Kaution separat',money(r.deposit),'Bei Übergabe')}
      </div>
      <div class="m03-columns">
        <aside class="m03-customer"><h3>Kundendaten</h3>${contacts(c)}
          ${delivery?`<h3>Lieferadresse</h3><p>${'venueStreet' in c?address(c.venueStreet,c.venuePostal,c.venueCity):address(c.deliveryStreet,c.addressPostal,c.deliveryCity)}</p>`:''}
          ${editor?`<h3>Preispositionen</h3><dl>${r.price.lines.map(l=>pair(esc(l.label),value(money(l.cents)))).join('')}</dl>`:''}
          ${!editor?`<section class="m03-material"><h3>Material</h3>
            ${r.lines.map(l=>`<div class="m03-item"><span>${esc(l.held)} × ${value(l.name)}
              <small>Artikelnr. ${value(l.number)}</small></span><span>Inventarnr. <b>${value(l.inventory)}</b></span></div>`).join('')}
          </section>`:''}
        </aside>
        ${editor?`<form class="m03-plan" data-r02 autocomplete="off">
          ${wishInfo(wish)}
          ${material}
          <div class="m03-plan-title"><h3>Zeitplan</h3><small>Berliner Ortszeit</small></div>
          <p>Die Zeitfenster sind verbindlich. Eine genaue Uhrzeit kannst du bei Bedarf ergänzen.</p>
          <div class="m03-plan-head" aria-hidden="true"><span>Vorgang</span><span>Datum</span><span>Zeitfenster</span><span>Uhrzeit</span></div>
          <div class="m03-plan-rows">${rows.map(planRow).join('')}</div>
          <small class="m03-plan-hint">Die Daten für Packbeginn und Einsatzbereitschaft sind änderbare Vorschläge.</small>
          ${!readOnly?`<label><input type="checkbox" name="agreed"> Abweichende Wunschzeiten mit dem Kunden abgestimmt</label>
          ${!editor.windows.pickup.length||!editor.windows.back.length?'<p>Bitte zuerst unter Übergabezeiten beide Zeitfenster hinterlegen.</p>':''}
          <p>${editor.hours} Stunden ab Versand der Einladung.</p>`:''}
          ${editor.sentAt?'<p>Versandt · '+time(editor.sentAt)+' · gültig bis '+time(editor.expiresAt)+'</p>':''}
          ${editor.expired?'<p class="alert">Einladung abgelaufen. Bitte persönlich klären.</p>':readOnly?'<p>'+({deliveryConflict:'Versand zu spät bestätigt. Link gesperrt. Bitte Termin persönlich klären.',sending:'Versand ungeklärt',open:'Testmandat offen',cancelled:'Einrichtung abgebrochen',invalid:'Testmandat ungültig'}[editor.phase]??'Einladung erstellt')+' · Keine verbindliche Buchung. Zeitplan nur zur Ansicht.</p>':`<div class="m03-actions">
            <button type="button" data-r02-reject>Ablehnen</button><button type="button" data-r02-preview>Vorschau</button>
            <button type="button" class="primary m03-primary" data-r02-release ${!editor.windows?.pickup?.length||!editor.windows?.back?.length?'disabled':''}>Reservierung freigeben</button>
          </div>`}
          <p data-r02-result role="status" aria-live="polite"></p>
        </form>`:`<section class="m03-plan"><h3>Zeitplan</h3><small>Berliner Ortszeit</small>
          ${wishInfo(wish)}
          ${slot?`<dl>${[['Packbeginn',slot.pack],['Selbstabholung',slot.start],['Feierbeginn',slot.party],
            ['Rückgabe am Lager',slot.end],['Wieder einsatzbereit',slot.ready]].map(([label,t])=>pair(label,value(time(t)))).join('')}</dl>`:
            '<p><b>Termin offen</b> · Die Übergabezeiten sind noch abzustimmen.</p>'}
        </section>`}
      </div>
      <div class="m03-actions"><button data-close>${fromOpen?'Zurück zu offenen Terminen':'Zurück zum Kalender'}</button>
        ${!readOnly?'<button type="button" class="primary m03-primary" data-edit-reservation>Im bisherigen Dialog bearbeiten</button>':''}</div>
    </article>
  </div>`
}
