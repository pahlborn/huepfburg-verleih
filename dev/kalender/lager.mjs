// Add navigation only to the embedded warehouse view.
const params=new URLSearchParams(location.search)
const app=document.querySelector('#app')
const back=document.createElement('a')
back.className='btn'
back.href='/#'+new URLSearchParams({day:params.get('day')||'',ref:params.get('ref')||''})
back.textContent=params.get('ref')?'Zurück zum Vorgang':'Zum Kalender'
const note=document.createElement('p')
note.className='wrap'
note.append(back,' Gemeinsamer Lagerbestand · '+(params.get('ref')||'Tagesansicht'))
document.body.prepend(note)
function adjust(){
  const examples=app.querySelector('#simulation')
  if(examples)examples.style.display='none'
  if(document.body.dataset.desk==='read'){
    for(const b of app.querySelectorAll('button[data-action]')){
      if(!['detail','back','reload','clear','help'].includes(b.dataset.action))b.disabled=true
    }
  }
}
new MutationObserver(adjust).observe(app,{childList:true,subtree:true})
adjust()
