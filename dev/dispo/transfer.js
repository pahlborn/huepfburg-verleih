// Demonstration only. Each order retains its own booked items across catalog changes.
let transfers
function transferReset() {
  const item = (name, booked = 1) => ({name, booked, issued:0, returned:0, checked:0, released:0})
  const order = rows => ({rows, history:[], changed:false})
  transfers = {
    'PK-27':order([item('Partyburg'), item('Fallschutzmatten · mat-1',6), item('Ersatzgebläse fan-2')]),
    'GA-02':order([item('Partyburg'), item('Tasche P · bag-P'), item('Ersatzgebläse fan-2')])
  }
}
transferReset()

function outside(id) {
  return transfers[id].rows.reduce((n,r) => n + r.issued - r.returned, 0)
}
function transferCounts(r) {
  return 'Gebucht ' + r.booked + ' · Ausgegeben ' + r.issued + ' · Zurück ' + r.returned +
    '<br>Noch auszugeben ' + (r.booked-r.issued) + ' · Noch draußen ' + (r.issued-r.returned)
}
function transferView(id, note='', focus='h2') {
  const order = transfers[id]
  const {rows, history, changed} = order
  const pk = id === 'PK-27'
  function log(entry) {
    history.push(entry)
    render()
    transferView(id,entry)
  }
  function advance(from,to,label) {
    const pending = rows.filter(r=>r[from]>r[to])
    if (!pending.length) return ''
    const listing = pending.map(r=>r.name+' · '+(r[from]-r[to])+' Stück').join(', ')
    return '<p>'+listing+'</p>'+button(label,()=>{
      for (const r of pending) r[to]=r[from]
      log((to==='checked'?'Kontrolliert':'Freigegeben')+' · '+listing)
    })
  }
  const check = advance('returned','checked','Kontrolle abschließen')
  const release = advance('checked','released','Freigeben')
  show(rows[0].name+' · '+id,
    '<p class="'+(note.startsWith('Umbuchung')?'alert':'notice')+'" role="status">'+(note || history.at(-1) || '')+'</p>'+
    (pk?'<small>Referenz '+contract.PK27.ref+' · 11. Juni 2027</small>':'<small>9. Juni 2027</small>')+pickup+
    '<div class="actions" id="handover">'+
      button('Ausgabe',()=>transferMask(id,false),'primary')+
      button('Rückgabe',()=>transferMask(id,true))+'</div>'+
    (check?'<section><h3>Kontrolle offen</h3>'+check+'</section>':'')+
    (release?'<section><h3>Freigabe offen</h3>'+release+'</section>':'')+
    rows.map(r=>'<section><h3>'+r.name+'</h3><small>'+transferCounts(r)+
      (r.returned?'<br>Wieder einsatzbereit · '+r.released+' von '+r.returned:'')+
      '</small></section>').join('')+
    '<p class="muted">Gesamtbestand unverändert'+(pk?' · 6 Fallschutzmatten':'')+
      '. Das Ersatzgerät ist nur für diesen Einsatz bestätigt.</p>'+
    (pk?'<p class="alert">fan-1 ist defekt und für die Ausgabe gesperrt. fan-2 ersetzt das Gerät.</p>':'')+
    (pk?button('Umbuchung prüfen',()=>transferView(id,'Umbuchung gescheitert. Am Zieltermin sind nur 4 von 6 Matten frei. Ursprünglicher Termin und alle gebuchten Artikel bleiben erhalten.')):'')+
    (changed?'<p class="notice">Neue Stückliste mit Gebläse fan-1. Für diese Buchung gilt weiterhin die ursprüngliche Zuordnung.</p>':
      button('Stückliste wechseln',()=>{order.changed=true;log('Stückliste für künftige Buchungen geändert.')}))+
    (history.length?'<details><summary>Verlauf ('+history.length+')</summary><ol>'+
      history.map(entry=>'<li>'+entry+'</li>').join('')+'</ol></details>':''),focus)
}

function transferMask(id, back) {
  const order = transfers[id]
  const action = back?'Rückgabe':'Ausgabe'
  const remaining = r => back?r.issued-r.returned:r.booked-r.issued
  const cancel = ()=>transferView(id,'','#handover button:'+(back?'last':'first')+'-child')
  let used=false
  function save() {
    if (used || transfers[id]!==order || !all.isConnected) return
    const changes=[]
    for (const {r,box,qty} of inputs) {
      if (!box.checked) continue
      const n=qty.valueAsNumber
      if (!Number.isInteger(n) || n<1 || n>remaining(r)) {
        modal.querySelector('[role=alert]').textContent=remaining(r)===1?'Nur 1 Stück möglich.':'Bitte eine ganze Menge zwischen 1 und '+remaining(r)+' wählen.'
        qty.focus()
        return
      }
      changes.push({r,n})
    }
    if (!changes.length) return
    used=true
    for (const {r,n} of changes) r[back?'returned':'issued']+=n
    const entry=action+' bestätigt · '+changes.map(({r,n})=>r.name+' · '+n+' Stück').join(', ')
    order.history.push(entry)
    render()
    transferView(id,entry)
  }
  show(action+' · '+id,
    '<label class="check"><input type="checkbox" id="pickAll">Alle auswählen</label>'+
    order.rows.map((r,i)=>{
      const max=remaining(r)
      return '<div class="check"><input type="checkbox" id="pick'+i+'" '+(max?'':'disabled')+'>'+
        '<label for="pick'+i+'">'+r.name+'<small>'+transferCounts(r)+'</small></label>'+
        (max?'<input type="number" inputmode="numeric" min="1" max="'+max+'" value="'+max+
          '" aria-label="Menge '+r.name+'" disabled>':'<small>–</small>')+'</div>'
    }).join('')+
    (!back && id==='PK-27'?'<small>fan-1 ist defekt und gesperrt. Ersatz fan-2 ist freigegeben.</small>':'')+
    '<p class="alert" role="alert"></p><div class="actions">'+button('Abbrechen',cancel)+
    button(action+' bestätigen',save,'primary')+'</div>')
  const all=modal.querySelector('#pickAll')
  const confirm=modal.querySelector('.actions:last-child .primary')
  const inputs=order.rows.map((r,i)=>{
    const box=modal.querySelector('#pick'+i)
    return {r,box,qty:box.parentNode.querySelector('input[type=number]')}
  }).filter(x=>x.qty)
  function sync() {
    const count=inputs.filter(x=>x.box.checked).length
    all.checked=count>0 && count===inputs.length
    all.indeterminate=count>0 && count<inputs.length
    confirm.disabled=!count
    for (const {box,qty} of inputs) qty.disabled=!box.checked
    modal.querySelector('[role=alert]').textContent=''
  }
  for(const {box} of inputs) box.onchange=sync
  all.onchange=()=>{
    for (const {box} of inputs) box.checked=all.checked
    sync()
  }
  sync()
  if (!inputs.length) {
    all.disabled=true
    modal.querySelector('[role=alert]').textContent=back?'Keine Rückgabe offen.':'Alles ausgegeben.'
  }
}
