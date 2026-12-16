// Fixed snapshots for the offline walkthrough. No inventory or calendar service.
const pickup='<p>Miete · 10:00–18:00 Uhr<br>Belegung · 08:00–21:00 Uhr inkl. Packen und Reinigung<br>Selbstabholung · 09:00 Uhr · Rückgabe · 19:00 Uhr</p>'
const delivery='<p>Miete · 11:00–17:00 Uhr<br>Belegung · 07:30–21:00 Uhr inkl. Packen und Reinigung<br>Lieferung · 09:00–11:00 Uhr<br>Abholung beim Kunden · 17:00–19:00 Uhr</p>'
const dateLabel=ms=>new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'}).format(ms)
function quick(i,d){
  if(request) return show('Telefonanfrage vorhanden','<p>Dieses Beispiel zeigt eine Anfrage pro Durchlauf. Für eine andere Anfrage die Beispiele zurücksetzen.</p>'+button('Anfrage öffnen',()=>details()))
  show('Telefonanfrage',`<h3>${castles[i]} · ${d}. Juni 2027</h3>
  <label>Übergabe<select id="shipping"><option>Selbstabholung</option><option>Lieferung</option></select></label>
  <div id="times">${pickup}</div><p class="notice">Zunächst nur die Burg vormerken. Untergrund und Zubehör können offenbleiben.</p>
  <div class="actions">${button('Abbrechen',closeModal)}${button('Vormerken',()=>{
    request={key:i+'-'+d,ref:i===1&&d===10?contract.D3.ref:'T-'+d,i,d,ship:modal.querySelector('select').selectedIndex,
      due:contract.D3.dueAt,stage:0,variant:'',history:['Nur Burg vorgemerkt']}
    day=d;render();details()
  },'primary')}</div>`)
  modal.querySelector('select').onchange=e=>modal.querySelector('#times').innerHTML=e.target.selectedIndex?delivery:pickup
}
function details(){
  const r=request
  const states=contract.D3.stages
  const state=r.stage===5?{need:6,held:6,free:0,missing:0}:r.stage===6?{...states[4],missing:0}:r.variant==='passed'?{...states[4],free:2}:states[r.stage]
  function step(label,stage,variant='',css=''){
    return button(label,()=>{
      r.stage=stage;r.variant=variant
      r.missing=stage<5?states[stage].missing:0
      r.history.push(label+' · '+(stage<5?states[stage].held:stage===5?6:4)+' Mietmatten')
      render();details()
    },css)
  }
  let content='<p>Zubehör und Untergrund noch offen. Nur die Burg ist vorgemerkt.</p>'
  if(r.i===1){
    if(!state) content+=step('Set ergänzen',1,'','primary')
    else{
      content=`<h3>Fallschutzmatten · Stück</h3><div class="stats">${['Benötigt','Vorgemerkt','Frei','Fehlen'].map((l,k)=>`<div><small>${l}</small><b>${state[['need','held','free','missing'][k]]}</b></div>`).join('')}</div>
      <p class="${state.missing?'alert':'notice'}">${state.missing?state.missing+' Matten fehlen. Keine Zusage.':r.stage===6?'Zwei eigene Matten sind für Burg und Standort geprüft. Vier Mietmatten bleiben gebunden.':'Sechs Mietmatten sind vorgemerkt. Die Entscheidung bleibt offen.'}</p>
      <p>Set 1 · zusätzlich zwei Warnwesten und ein Windmesser. Hier wird nur der Mattenbedarf geprüft.</p>`
      if(r.stage===3) content+=step('Auf 4 erhöhen',4)
      else if(r.stage<5 && !r.variant) content+='<div class="actions">'+step('Erneut speichern',2)+step('Auf 3 reduzieren',3)+step('Eigene Matten',4,'own')+step('Zugang erwartet',4,'expected')+'</div>'
      else if(r.variant==='own') content+='<p>Zwei eigene Matten zugesagt. Der Nachweis fehlt.</p>'+step('Eignung für Burg und Standort nachgewiesen',6)
      else if(r.variant==='expected') content+='<p class="alert">Zwei Matten bestellt. Bei Verzug Ersatz klären.</p>'+step('Eingang erfassen',4,'received')
      else if(r.variant==='received') content+='<p>Zwei Matten eingegangen. Kontrolle offen.</p>'+step('Prüfen und freigeben',4,'passed')
      else if(r.variant==='passed') content+='<p>Zwei weitere Matten freigegeben, noch nicht gebunden.</p>'+step('Erneut prüfen und vormerken',5)
    }
  }else content+='<p class="muted">Das Set-Beispiel ist bei der Partyburg verfügbar.</p>'
  show(castles[r.i]+' · '+r.ref,`<p><span class="badge hold">Vorgemerkt</span> ${r.d}. Juni 2027</p>
  <p><b>Entscheiden bis ${dateLabel(r.due)} Uhr</b></p>${content}
  <details><summary>Zeiten und Verlauf</summary>${r.ship?delivery:pickup}<ol>${r.history.map(h=>'<li>'+h+'</li>').join('')}</ol></details>
  ${r.due+86400000<Date.UTC(2027,5,r.d,6)?button('Frist ohne Entscheidung ablaufen lassen',()=>{
    r.due+=86400000;r.history.push('Frist um 24 Stunden verlängert · '+dateLabel(r.due));details()
  }):'<p class="alert">Vorbereitung steht an. Persönlich klären.</p>'}
  <p class="muted">Bei Fristablauf verlängert sich die Vormerkung um 24 Stunden. Keine automatische Zusage oder Freigabe.</p>`)
}
function replacement(note=''){
  if(ga==='ok') return transferView('GA-02',note)
  const {fixed,shared,proposal}=contract.GA
  show('Partyburg · GA-02',`<p class="alert">Ein Gebläse fehlt. ${note}</p>
  <p>Clown Standard · Tasche ${fixed.C} · gemeinsames Gebläse ${shared} gebunden.</p>
  <p>Partyburg · Tasche ${fixed.P} · festes Gebläse defekt.</p>${pickup}
  ${ga==='start'?button('Ersatz vorschlagen',()=>{ga='proposal';replacement()},'primary'):
    '<p>Passender Ersatz · '+proposal+(ga==='busy'?' · für einen anderen Einsatz reserviert.':' · noch nicht reserviert.')+'</p><div class="actions">'+
    (ga==='proposal'?button('Zwischenbelegung simulieren',()=>{ga='busy';replacement('Anderer Einsatz hat fan-2 belegt.')}):button('Zwischenbelegung aufheben',()=>{ga='proposal';replacement()}))+
    button('Ersatz bestätigen',()=>{
      if(ga==='busy') return replacement('Erneute Prüfung fehlgeschlagen. fan-2 ist belegt.')
      ga='ok';render();replacement('fan-2 erneut geprüft und nur für GA-02 gebunden.')
    },'primary')+'</div>'}`)
}
function week(){
  const w=weekend
  show('Clown Standard · Anschluss',`<p>${w.reverse?'Sonntag':'Samstag'} zuerst gebucht. Der andere Termin bleibt vorgemerkt.</p>
  <p>Samstag · Rückgabe 19:00 Uhr, Reinigung bis 21:00 Uhr. Vereinbarte Rückgabe muss zwischen 18 und 20 Uhr liegen.</p>
  <p>Sonntag · Kontrolle 07:30 Uhr, Abfahrt 08:00 Uhr, Aufbau und Kontrolle bis 09:45 Uhr. Feier frühestens 10:00 Uhr. Keine Mitnahme am Samstag.</p>
  <p class="alert">${w.result||'Tasche C vom Freitag vorab klären. Beide Termine einzeln prüfen.'}</p>
  <div class="actions">${button(w.reverse?'Samstag zuerst':'Sonntag zuerst',()=>{w.reverse=!w.reverse;w.result='';render();week()})}
  ${['Nach Rückgabe und Kontrolle','Trocknung bis 09:00','Defekt','Rückgabe 21:00','Feier 09:30'].map((l,k)=>button(l,()=>{
    w.result=k?l+' · Anschluss nicht möglich. Bisherige Buchung bleibt geschützt.':'Tasche zurück und geprüft. Zeitplan mit 15 Minuten Reserve möglich. Persönliche Entscheidung erforderlich.'
    week()
  })).join('')}</div>`)
}
