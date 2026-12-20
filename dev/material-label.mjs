// Shared UI wording for the current piece status. History keeps the event names.
export function materialLabel(state){
  if(state==='Zurückgegeben')return 'Zurückgegeben – Kontrolle offen'
  if(state==='Beanstandet')return 'Beanstandet – gesperrt'
  return state
}
