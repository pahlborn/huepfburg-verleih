import {esc, itemName} from './common.mjs'

// D01 provides the open quantities and the actual parts, including replacements.
const steps = {
  issue: ['Ausgabe', 'toIssue', 'Keine Ausgabe offen.'],
  return: ['Rückgabe', 'toReturn', 'Keine Rückgabe offen.'],
  check: ['Kontrolle', 'toCheck', 'Keine Kontrolle offen.'],
  release: ['Freigabe', 'toRelease', 'Keine Freigabe offen.']
}

function counts(line) {
  return `Gebucht ${line.held} · Ausgegeben ${line.issued} · Zurück ${line.returned}
    <br>Noch auszugeben ${line.toIssue} · Noch draußen ${line.outside}`
}

function inspection(line) {
  return `Kontrolle offen ${line.toCheck} · Freigabe offen ${line.toRelease} · Freigegeben ${line.cleared}`
}

export function positions(order) {
  if (!order.lines.length) return '<p>Keine Materialpositionen.</p>'
  return order.lines.map(line => {
    const status = order.status==='booked'
      ? counts(line)+'<br>'+inspection(line)
      : (order.status==='held'?'Vorgemerkt ':order.rejected?'Abgelehnt · ':'Storniert · ')+line.held+' Stück'
    return `<section><h3>${esc(itemName(line))+" · "+esc(line.inventory??line.part)}</h3><small>${status}</small></section>`
  }).join('')
}

export function transfer(order, action, api) {
  const [title, key, empty] = steps[action]
  const limits = order.lines.map(line=>order.status==='booked' &&
    (action!=='issue' || line.canIssue===true) ? line[key] : 0)
  const blocked = action==='issue' && order.lines.some(line=>line.toIssue && !line.canIssue)
  const rows = order.lines.map((line,i)=>{
    const max = limits[i]
    const name = esc(itemName(line))+" · "+esc(line.inventory??line.part)
    const detail = action==='check' || action==='release'
      ? 'Zurück '+line.returned+' · '+inspection(line) : counts(line)
    return `<div class="check">
      <input type="checkbox" id="pick${i}" ${max?'':'disabled'}>
      <label for="pick${i}">${name}<small>${detail}</small></label>
      ${max?`<input type="number" min="1" max="${max}" value="${max}" inputmode="numeric"
          aria-label="Menge ${name}" disabled>`:'<small>–</small>'}
    </div>`
  }).join('')
  const dialog = api.show(title+' · '+esc(order.ref), `
    ${blocked?'<p class="alert">Ausgabe gesperrt. Bitte Übergabezeit, Material und Sperren prüfen.</p>':''}
    <label class="check"><input type="checkbox" id="pickAll">Alle auswählen</label>
    ${rows}
    ${!blocked && !limits.some(Boolean)?'<p class="notice">'+empty+'</p>':''}
    ${action==='check' && limits.some(Boolean)?
      '<label>Reinigung, Trocknung und Kontrolle dokumentieren<input id="inspection" required></label>':''}
    <p class="alert" role="alert" id="selectionError"></p>
    <div class="actions">
      <button type="button" id="cancelSelection">Abbrechen</button>
      <button type="button" id="saveSelection" class="primary" disabled>${title} bestätigen</button>
    </div>`)
  const all = dialog.querySelector('#pickAll')
  const submit = dialog.querySelector('#saveSelection')
  const error = dialog.querySelector('#selectionError')
  const inspectionNote = dialog.querySelector('#inspection')
  const inputs = order.lines.map((line,i)=>{
    const box = dialog.querySelector('#pick'+i)
    return {box, part:line.part, max:limits[i], qty:box.parentNode.querySelector('input[type=number]')}
  }).filter(row=>row.qty)
  function sync() {
    const count = inputs.filter(({box})=>box.checked).length
    all.disabled = !inputs.length
    all.checked = count>0 && count===inputs.length
    all.indeterminate = count>0 && count<inputs.length
    submit.disabled = !count
    for (const {box,qty} of inputs) qty.disabled = !box.checked
    error.textContent = ''
  }
  for (const {box} of inputs) box.onchange = sync
  all.onchange = ()=>{
    for (const {box} of inputs) box.checked = all.checked
    sync()
  }
  sync()
  dialog.querySelector('#cancelSelection').onclick = ()=>api.back()
  submit.onclick = async event=>{
    if (!submit.isConnected) return
    const items = []
    for (const {box,part,max,qty} of inputs) {
      if (!box.checked) continue
      const n = qty.valueAsNumber
      if (!Number.isSafeInteger(n) || n<1 || n>max) {
        error.textContent = max===1?'Nur 1 Stück möglich.':'Bitte eine ganze Menge zwischen 1 und '+max+' wählen.'
        qty.focus()
        return
      }
      items.push({part,qty:n})
    }
    if (!items.length) return
    const payload = {action,items}
    if (inspectionNote) {
      payload.reason = inspectionNote.value.trim()
      if (!payload.reason) {
        error.textContent = 'Bitte Reinigung, Trocknung und Kontrolle dokumentieren.'
        inspectionNote.focus()
        return
      }
    }
    error.textContent = ''
    await api.save(payload)
  }
}
