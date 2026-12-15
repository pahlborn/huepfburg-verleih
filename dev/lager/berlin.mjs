// Inputs are Berlin wall times. Reject ambiguous and nonexistent local minutes.
const formatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})
export const local = ms => formatter.format(ms).replace(' ', 'T')
export function instant(text) {
  const utc = Date.parse(text + ':00Z')
  const candidates = [1, 2].map(hours => utc - hours * 3600000)
    .filter(ms => Number.isFinite(ms) && local(ms) === text)
  if (candidates.length !== 1) throw Error('Bitte eine eindeutige Berliner Ortszeit wählen.')
  return candidates[0]
}
export const midnight = date => instant(date + 'T00:00')
