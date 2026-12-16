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
