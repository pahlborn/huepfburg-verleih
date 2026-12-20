import {local} from '../lager/berlin.mjs'
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const models={M:'Mini-Zirkus',P:'Partyburg',C:'Clown Standard'}
export const dayOf=ms=>local(ms).slice(0,10)
export const clock=ms=>local(ms).slice(11)
export const stamp=ms=>dayOf(ms).split('-').reverse().join('.')+' · '+clock(ms)
export function shift(day,delta){
  const d=new Date(day+'T12:00Z')
  d.setUTCDate(d.getUTCDate()+delta)
  return d.toISOString().slice(0,10)
}
const names={...models,mat:'Fallschutzmatten',fan:'Gebläse',bag:'Tasche',vest:'Warnwesten',wind:'Windmesser',
  noise:'Gebläse-Schallschutz',water:'Wassersäcke',drum:'Kabeltrommel'}
export const itemName=line=>line.name||names[line.id]||line.id

// Native date controls localize their displayed value using the host OS.
// Keep their ISO form value and picker, with a separate German text editor.
export function dateField(day,label,{name,jump=false,disabled=false}={}){
  const locked=!jump&&!name
  const attr=disabled?'disabled':locked?'readonly':'required'
  return `<div class="de-date ${disabled||locked?'':'with-picker'}">
    <input type="text" data-german-date aria-label="${esc(label)}" placeholder="TT.MM.JJJJ"
      autocomplete="off" maxlength="10" value="${esc(day.split('-').reverse().join('.'))}" ${attr}>
    ${locked?'':`<input type="date" ${jump?'data-jump':'name="'+esc(name)+'"'} value="${esc(day)}"
      tabindex="-1" aria-hidden="true" ${disabled?'disabled':''}>
      ${disabled?'':`<button type="button" data-picker aria-label="Kalender öffnen · ${esc(label)}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>
        </svg></button>`}`}
  </div>`
}
