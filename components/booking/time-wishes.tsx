import { addDays, type ISODate } from '@/lib/dates'
import type { TimeOffers } from '@/lib/availability'

export type Wishes = Partial<Record<'start' | 'end' | 'party', string>>
type Props = {
  offers: TimeOffers
  delivery: boolean
  previous: boolean
  date?: ISODate
  end?: ISODate
  value: Wishes
  onChange?: (wish: Wishes) => void
}

function windowLabel(day: string | undefined, time: string) {
  if (!day) return time + ' Uhr · zwei Stunden'
  // Only render unambiguous Berlin times. The service validates the actual plan.
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Europe/Berlin', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit',
  })
  const starts = ['+01:00','+02:00'].map(offset=>Date.parse(day+'T'+time+offset))
    .filter(ms=>Number.isFinite(ms) && fmt.format(ms) === day+' '+time)
  if (starts.length !== 1) return time + ' Uhr · Zeitumstellung klären'
  const until = fmt.format(starts[0]+7200000)
  return time+'–'+until.slice(-5)+' Uhr'+(until.startsWith(day)?'':' (Folgetag)')
}

export function TimeWishes({offers, delivery, previous, date, end, value, onChange}: Props) {
  const first = date && previous ? addDays(date, -1) : date
  const fields = [
    {key:'start', title:delivery?'Lieferung':'Selbstabholung', day:first, times:delivery?offers.delivery:offers.pickup},
    {key:'party', title:'Feierbeginn', day:date, times:[]},
    {key:'end', title:delivery?'Abholung bei Ihnen':'Rückgabe am Lager', day:end, times:delivery?offers.collection:offers.back},
  ] as const
  const rows = fields.map(({key,title,day,times})=>{
    const window = delivery && key !== 'party'
    const label = (time:string) => window ? windowLabel(day,time) : time+' Uhr'
    const current=value[key]
    const name=title+(day?' · '+day.split('-').reverse().join('.'):'')
    if (!onChange) return <p key={key}>{name} · {current?label(current):'noch offen'}</p>
    const update=(time:string)=>{
      const next={...value}
      if(time) next[key]=time
      else delete next[key]
      onChange(next)
    }
    return <div key={key} className="grid gap-2">
      <label htmlFor={'wish-'+key} className="font-medium">{name}{window?' · Beginn des Zeitfensters':''}</label>
      {times.length>0 && <div className="flex flex-wrap gap-2">
        {times.map(t=><button type="button" className="min-h-11 rounded-lg border bg-white px-3 aria-pressed:bg-secondary"
          key={t} aria-pressed={current===t} onClick={()=>update(t)}>{label(t)}</button>)}
      </div>}
      <input id={'wish-'+key} name={'wish-'+key} type="time" className="h-12 w-full min-w-0 max-w-56 rounded-lg border bg-white px-3"
        value={current??''} onChange={event=>update(event.target.value)} />
      {window && current && <span aria-live="polite">{label(current)}</span>}
    </div>
  })
  if (!onChange) return <div className="grid gap-1">{rows}</div>
  return <fieldset className="grid min-w-0 gap-4 rounded-xl border p-4">
    <legend className="px-1 font-semibold">Ihre Zeitwünsche (optional)</legend>
    <p>Wählen Sie eine angebotene Zeit oder tragen Sie Ihre Wunschzeit ein. Leere Felder bleiben offen. {delivery?'Für jede Fahrt planen wir ein Zeitfenster von zwei Stunden. ':''}Wir prüfen beide Übergaben vor der Bestätigung.</p>
    {rows}
  </fieldset>
}
