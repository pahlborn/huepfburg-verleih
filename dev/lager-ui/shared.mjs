import {local} from '../lager/berlin.mjs'
export {local}
export const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c])
export const date = iso => iso ? iso.split('-').reverse().join('.') : 'Offen'
export const stateLabel = code => ({
  ready:'Funktionsfähig', repair:'In Reparatur', defect:'Defekt',
  retired:'Ausgemustert', expected:'Eingang offen', lost:'Verloren'
})[code] ?? 'Zustand ungeklärt'
export const checkLabel = p => p.inspectionLabel==='Heute fällig' ? 'Am Stichtag fällig' : p.inspectionLabel
