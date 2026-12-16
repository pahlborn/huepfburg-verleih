const main=document.querySelector('main'), modal=document.querySelector('dialog')
const readOnly=location.hash==='#lesen'
if(readOnly){
  document.querySelector('.sample').textContent='DEV · Nur lesen'
  document.querySelector('#reset').disabled=true
}
const callbacks=new WeakMap()
let serial=0, pending=new Map(), origin
function button(label,callback,cssClass='',attrs=''){
  pending.set(++serial,callback)
  return `<button type="button" class="${cssClass}" data-action="${serial}" ${attrs}>${label}</button>`
}
function mount(root,html){
  root.innerHTML=html
  for(const el of root.querySelectorAll('[data-action]')){
    callbacks.set(el,pending.get(+el.dataset.action))
    pending.delete(+el.dataset.action)
  }
}
document.addEventListener('click',e=>{
  const el=e.target.closest('button')
  if(e.detail>1 && el?.matches("dialog button.primary")) return
  if(el?.isConnected && callbacks.has(el)){
    if(!modal.open) origin=el.id
    callbacks.get(el)(e)
  }
})
function show(title,html,focusSelector='h2'){
  mount(modal,`<div class="row"><h2 id="heading" tabindex="-1">${title}</h2>${button('Schließen',closeModal)}</div>${html}`)
  if(readOnly){
    modal.querySelectorAll('button:not(.row:first-child > button),select,input').forEach(el=>el.disabled=true)
    modal.querySelector('.row').insertAdjacentHTML('afterend','<p class="notice">Nur lesen · Änderungen sind gesperrt.</p>')
  }
  if(!modal.open) modal.showModal()
  modal.scrollTop=0
  ;(modal.querySelector(focusSelector)||modal.querySelector('h2')).focus()
}
function closeModal(){
  modal.close()
  ;(document.getElementById(origin)||document.getElementById('day'+day)).focus()
}
modal.oncancel=e=>{e.preventDefault();closeModal()}
document.querySelector('#help').onclick=()=>{origin='help';show('So geht’s',document.querySelector('#guide').innerHTML)}
document.querySelector('#reset').onclick=()=>{
  origin='reset'
  show('Beispiele zurücksetzen?',`<p>Alle Änderungen in dieser Ansicht gehen verloren.</p><div class="actions">${button('Abbrechen',closeModal)}${button('Jetzt zurücksetzen',()=>{reset();closeModal()},'primary')}</div>`)
}
const compact=matchMedia('(max-width:1024px)')
compact.onchange=()=>render()
const castles=['Mini-Zirkus','Partyburg','Clown Standard'], days=['Mo','Di','Mi','Do','Fr','Sa','So']
const statusNames={free:'Frei',hold:'Vorgemerkt',booked:'Gebucht',block:'Gesperrt',gap:'Engpass',buffer:'Puffer',late:'Rückgabe offen'}
let day,request,ga,weekend
function reset(){
  day=10;request=null;ga='start';weekend={reverse:false,result:''}
  transferReset();render()
}
function slot(i,d){
  const key=i+'-'+d
  if(request?.key===key) return [request.missing?'gap':'hold',request.missing?request.missing+' fehlen':request.ref,()=>details()]
  if(d===7) return ['block','Ganztägig',()=>show('Vollsperre','<p>7. Juni · ganztägig. Keine neue Miete darf diesen Tag überschneiden.</p>'),'Vollsperre']
  if(d===8) return ['block','13–17 Uhr',()=>show('Übergabesperre',`<p>8. Juni · 13:00–17:00 Uhr. Laufende Mieten dürfen die Sperre überbrücken. In dieser Zeit sind keine Übergaben möglich.</p><p class="alert">Konflikt · Mini-Zirkus B-08 bleibt gebucht. Lieferung 14:00–16:00 Uhr mit dem Kunden neu abstimmen.</p>`),i===0?'Konflikt':'Übergabesperre']
  if(key==='0-10') return ['booked','09–11 Uhr',()=>show('Mini-Zirkus · B-10',delivery)]
  if(key==='0-9') return ['booked','09–11 Uhr',()=>show('Mini-Zirkus · B-09',delivery)]
  if(key==='2-10') return ['buffer','Trocknung',()=>show('Puffer · Clown Standard','<p>Reinigung bis 09:00 Uhr, Trocknung bis 16:00 Uhr geplant. Erst nach Kontrolle wieder freigeben. Ein festgestellter Defekt verlängert die Sperre bis zur Reparatur und Prüfung.</p>')]
  if(key==='1-9') return [ga==='ok'?(outside('GA-02')?'late':'booked'):'gap',ga==='ok'?'GA-02':'Gebläse',()=>replacement()]
  if(key==='2-9') return ['booked','GA-01',()=>show('Clown Standard · GA-01',delivery+'<p>Tasche C · bag-C ist fest zugeordnet. Das gemeinsame Gebläse fan-1 ist für diesen Einsatz gebunden.</p>')]
  if(key==='1-11') return [outside('PK-27')?'late':'booked','PK-27',()=>transferView('PK-27')]
  if(key==='0-11') return ['hold','Anfrage 11',()=>show('Mini-Zirkus · Anfrage 11',pickup+'<p>Interne Prüfung bis 4. Juni, 10:00 Uhr. Keine Zusage.</p>')]
  if(key==='2-11') return ['late','Verspätet',()=>show('Rückgabe offen','<p>Rückgabe am 11. Juni um 18:00 Uhr vereinbart. Stand 19:00 Uhr fehlt die Tasche C. Bis zur Rücknahme und Kontrolle bleibt sie gesperrt. Den Anschluss am Samstag einzeln prüfen.</p>')]
  if(i===2 && d>=12) return [(d===12)!==weekend.reverse?'booked':'hold','Anschluss',()=>week()]
  if(key==='1-12') return ['buffer','Reinigung',()=>show('Aufbereitung','<p>Nach PK-27 ist der Samstag für Reinigung und Trocknung eingeplant. Ohne vollständige Rückgabe und Kontrolle keine erneute Freigabe.</p>')]
  return ['free','Anfragen',()=>quick(i,d)]
}
function navigate(d){
  day=d;render();document.getElementById('day'+day).focus()
}
function render(){
  const shownDays=compact.matches?[Math.min(day,12),Math.min(day,12)+1]:[7,8,9,10,11,12,13]
  const rows=castles.map((name,i)=>`<tr><th scope="row">${name}</th>${shownDays.map(d=>{
    const [s,info,act,label=statusNames[s]]=slot(i,d)
    return '<td>'+button(`<b>${label.replace('Übergabesperre','Übergabe<wbr>sperre')}</b><small>${info}</small>`,()=>{day=d;render();act()},'slot '+s,`id="slot${i}-${d}" aria-label="${name} · ${d}. Juni · ${label} · ${info}"`)+'</td>'
  }).join('')}</tr>`).join('')
  const entries=[]
  castles.forEach((name,i)=>{
    const [s,info,act,label=statusNames[s]]=slot(i,day)
    if(s==='free'||(day<=8&&i)) return
    const key=i+'-'+day
    const add=(when,what)=>entries.push([when,what,day===7||day===8?'Alle Burgen':name,act,i])
    if(day<=8) add(day===7?'00:00–24:00':'13:00–17:00',day===7?'Vollsperre':'Übergabesperre · Konflikt mit B-08')
    else if(s==='buffer')add('08:00',info)
    else if(key==='2-11')add('18:00','Tasche C verspätet')
    else if(i===2&&day>=12) add(day===12?'19:00':'10:00',day===12?'Rückgabe · Einzelprüfung':'Feier · Einzelprüfung')
    else if(['0-9','0-10','2-9'].includes(key)||request?.key===key&&request.ship){
      add('07:30','Packen');add('09:00–11:00','Lieferung');add('17:00–19:00','Abholung beim Kunden');add('19:30','Reinigung')
    }else{
      add('08:00','Packen · '+info);add('09:00','Selbstabholung');add('19:00','Rückgabe');add('19:30','Reinigung')
    }
  })
  mount(main,`<div class="row"><div><h1>Disposition</h1><p class="muted">7.–13. Juni 2027 · Berliner Ortszeit · Getrennte Testbestände je Beispiel</p></div><div class="actions">${button('Telefonanfrage',()=>request?details():quick(1,10),'primary','id="phone"')}${button('Übergaben',()=>{day=11;render();transferView('PK-27')},'','id="transfers"')}</div></div>
  <section class="panel"><div class="row"><h2>Wochenplan</h2><div class="actions">${button('‹',()=>navigate(day-1),'','aria-label="Voriger Tag" '+(day===7?'disabled':''))}<b>${days[day-7]} · ${day}. Juni</b>${button('›',()=>navigate(day+1),'','aria-label="Nächster Tag" '+(day===13?'disabled':''))}</div></div>
  <div class="scroll"><table class="calendar" aria-label="Belegung pro Burg"><thead><tr><th>Burg</th>${shownDays.map(d=>'<th scope="col">'+button(days[d-7]+' '+d+'.',()=>navigate(d),'',`id="day${d}" aria-pressed="${d===day}"`)+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>
  <div class="legend">${Object.entries(statusNames).map(([s,n])=>`<span class="${s}">${n}</span>`).join('')}</div></section>
  <section class="panel"><h2>Tagesablauf · ${days[day-7]}, ${day}. Juni</h2>${entries.sort(([a],[b])=>a.localeCompare(b)).map(([when,what,name,act,i],j)=>`<div class="event"><time>${when}</time><div><b>${what}</b><small>${name}</small></div><div class="actions">${button('Öffnen',act,'',`id="event${i}-${j}" aria-label="${what} · ${name} öffnen"`)}</div></div>`).join('')||'<p>Keine Übergaben geplant.</p>'}</section>`)
}
reset()
