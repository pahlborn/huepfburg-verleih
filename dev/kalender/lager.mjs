// Add navigation only to the embedded warehouse view. Keep the standalone UI unchanged.
const params=new URLSearchParams(location.search)
const app=document.querySelector('#app')
const back=document.createElement('a')
back.className='btn'
back.href='/#'+new URLSearchParams({day:params.get('day'),ref:params.get('ref')||''})
back.textContent=params.get('ref')?'Zurück zum Vorgang':'Zum Kalender'
const note=document.createElement('p')
note.className='wrap'
note.append(back,' Lagerbestand und Vorschau · Verbindliche Belegung im Kalender prüfen.')
document.body.prepend(note)
let initial=true
const observer=new MutationObserver(()=>{
  if(!app.querySelector('#listing, .article-view'))return
  if(params.get('read')==='1'){
    for(const b of app.querySelectorAll('button[data-action]')){
      if(!['detail','back','reload','clear','help'].includes(b.dataset.action))b.disabled=true
    }
  }
  if(initial){
    initial=false
    const f=app.querySelector('#period')
    const day=params.get('day')
    if(f && /^\d{4}-\d{2}-\d{2}$/.test(day)){
      f.elements.asOf.value=day
      f.elements.from.value=day+'T00:00'
      f.elements.to.value=day+'T23:59'
      f.requestSubmit()
    }
  }
})
observer.observe(app,{childList:true,subtree:true})
