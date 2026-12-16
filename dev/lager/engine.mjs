import {pack} from './catalog.mjs'
import {local, midnight} from './berlin.mjs'

const sum = list => list.reduce((n, item) => n + item.qty, 0)
const unique = list => [...new Set(list)]
const active = (item, t) => item.from <= t && (item.to == null || t < item.to)
const positive = n => Number.isFinite(n) && n > 0
const states = {repair:'in Reparatur', defect:'defekt', expected:'Eingang offen', retired:'ausgemustert'}

function inspection(article, part, date) {
  const days = part.due ? (Date.parse(part.due) - Date.parse(date)) / 86400000 : null
  let label
  if (part.result === 'fail') label = 'Prüfung nicht bestanden'
  else if (article?.inspection === null) label = 'Keine Prüfpflicht'
  else if (!part.last || part.last > date || part.result !== 'pass' || !Number.isFinite(days))
    label = 'Prüfnachweis fehlt'
  else if (days < 0) label = 'Überfällig'
  else if (days === 0) label = 'Heute fällig'
  else label = 'Geprüft'
  return {days, inspectionLabel:label, checked:label === 'Geprüft' || label === 'Keine Prüfpflicht'}
}

// A part identifies a homogeneous lot or an individual unit. Independent
// damage within a lot needs its own sub-lot ID. Never subtract one unit twice.
function slice(row, from, to) {
  const {article, parts, need} = row
  const bindings = row.bindings.filter(b => active(b, from))
  const losses = row.losses.filter(l => active(l, from))
  const refs = unique(bindings.map(b => b.ref))
  const issues = []
  const single = article?.mode === 'single'
  const eligible = []
  const date = local(from).slice(0, 10)
  const bound = sum(bindings)
  let stock = 0, checked = 0, loss = 0
  let unknown = !row.known
  if (unknown) issues.push('Bestand unbekannt')
  if (single && [...bindings,...losses].some(x => !x.part || x.qty !== 1)) {
    unknown = true
    issues.push('Inventarzuordnung ungeklärt')
  }
  if (need == null) issues.push('Bedarf ungeklärt')
  if (bindings.some(b => b.to == null)) issues.push('Kontrolle und Freigabe nach Rückgabe offen')
  for (const b of bindings) {
    if (b.part && !parts.some(p => p.id === b.part)) {
      issues.push('Zuordnung fehlt · ' + b.part)
      unknown = true
    }
  }
  for (const p of parts) {
    const held = sum(bindings.filter(b => b.part === p.id))
    if (p.state === 'expected' || p.state === 'retired' || p.bought > date) {
      if (single && held) {
        unknown = true
        issues.push(p.id + ' · außerhalb des Bestands gebunden')
      }
      issues.push(p.id + ' · ' + (states[p.state] || 'Eingang offen'))
      continue
    }
    stock += p.qty
    const test = inspection(article, p, date)
    if (test.checked) checked += p.qty
    else issues.push(p.id + ' · ' + test.inspectionLabel)
    if (p.state !== 'ready') issues.push(p.id + ' · ' + (states[p.state] || 'Zustand ungeklärt'))
    if (held > p.qty) {
      if (single) unknown = true
      issues.push(p.id + ' · mehrfach zugeordnet')
    }
    const blocked = Math.max(0, ...losses.filter(l => l.part === p.id).map(l => l.qty))
    const unavailable = p.state === 'ready' && test.checked ? blocked : p.qty
    if (single && !held && !unavailable) eligible.push(p.id)
    loss += Math.max(0, Math.min(p.qty, unavailable) - held)
  }
  for (const l of losses) {
    issues.push(l.reason || 'Ausfall')
    if (!l.part) loss += l.qty
    else if (!parts.some(p => p.id === l.part)) {
      unknown = true
      issues.push('Ausfall nicht zugeordnet')
    }
  }
  const balance = stock - loss - bound
  const free = unknown ? null : Math.max(0, balance)
  const unclear = unknown || need == null
  return {from, to, ...(single ? {eligible:unknown ? null : eligible} : {}), stock:unknown ? null : stock, checked:unknown ? null : checked,
    loss:unknown ? null : loss, bound, free, need, refs, issues:unique(issues),
    assigned:unclear ? null : Math.min(free, need),
    missing:unclear ? null : Math.max(0, need - balance)}
}

// Only the same identity can cover the entire rental. Preserve the local free
// count for diagnosis, but never offer separate half-day units as one unit.
export function continuousAvailability(segments, need) {
  const refs = unique(segments.flatMap(s => s.refs))
  const known = segments.every(s => s.eligible !== null)
  const ids = known ? segments[0].eligible.filter(id => segments.every(s => s.eligible.includes(id))) : null
  const assigned = ids === null || need == null ? null : Math.min(ids.length, need)
  const missing = assigned === null ? null : need - assigned
  for (const segment of segments) {
    segment.assigned = assigned
    segment.missing = missing
    if (!known) segment.issues.push('Durchgängige Inventarzuordnung ungeklärt')
    else if (missing > 0) segment.issues.push('Zu wenige durchgängig verfügbare Exemplare')
  }
  return {ids, refs, assigned, missing}
}

export function preview(scenario, catalog) {
  const {from, to, asOf, request, stock, leadHours, checkHours} = scenario
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to)
    throw Error('Das Ende muss nach dem Packbeginn liegen.')
  const list = pack(catalog, request.selection)
  const existing = (scenario.bindings || []).filter(b => b.ref !== request.ref &&
    b.from < to && (b.to == null || b.to > from))
  const allocations = existing.flatMap(({ref, from, to, items}) =>
    items.map(item => ({...item, ref, from, to})))
  const ids = unique([...list.lines, ...allocations].map(x => x.id))
  const rows = ids.map(id => {
    const article = catalog.articles.find(a => a.id === id)
    const line = list.lines.find(l => l.id === id)
    const bindings = allocations.filter(b => b.id === id)
    const losses = (scenario.losses || []).filter(l => l.id === id)
    const parts = (stock[id] ?? []).map(p => ({...p, ...inspection(article, p, asOf)}))
    const known = !!article && Array.isArray(stock[id])
    if (parts.some(p => !positive(p.qty) || (article?.mode === 'single' && p.qty !== 1) || !p.id)
        || unique(parts.map(p => p.id)).length !== parts.length ||
        [...bindings,...losses].some(b => !positive(b.qty)))
      throw Error('Ungültige Menge oder Inventar-ID bei ' + id)
    const own = (request.own || []).filter(p => p.id === id && p.verified === true && positive(p.qty))
    const gross = line ? line.qty : 0
    const need = gross == null ? null : Math.max(0, gross - sum(own))
    const row = {id, article, parts, bindings, losses, known, gross, need,
      own: gross == null ? null : gross - need, sources:line?.sources ?? []}
    const points = [from, to]
    for (const event of [...bindings, ...losses]) points.push(event.from, event.to)
    for (const p of parts) {
      for (const d of [p.due, p.bought, p.last]) if (d) points.push(midnight(d))
    }
    const times = unique(points.filter(t => t != null && from <= t && t <= to)).sort((a,b) => a-b)
    const segments = times.slice(1).map((end,i) => slice(row, times[i], end))
    const continuity = article?.mode === 'single' && line
      ? continuousAvailability(segments, need) : null
    const firstShortage = segments.find(s => s.missing > 0)?.from ?? null
    const knownLead = [leadHours,checkHours].every(h => Number.isFinite(h) && h >= 0)
    const orderBy = firstShortage == null || !knownLead ? null : firstShortage - (leadHours + checkHours)*3600000
    return {...row, segments, continuity, firstShortage, orderBy}
  })
  return {rows, issues:list.issues, ownSafety:list.ownSafety}
}
