import {mount} from './app.mjs'

const params=new URLSearchParams(location.search)
const back=document.querySelector('[data-calendar]')
const ref=params.get('ref')
if(params.has('day')||ref)back.href='/intern/#'+new URLSearchParams({day:params.get('day')||'',ref:ref||''})
back.textContent=ref?'Zurück zum Vorgang':'Zum Kalender'
mount('Lagerverwaltung')
