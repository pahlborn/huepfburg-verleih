'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, dateToISO, formatDateLong, isoToLocalDate } from '@/lib/dates'
import { earliestBookableDate, latestBookableDate, getRangeSelectability } from '@/lib/booking-rules'
import { pricingConfig } from '@/lib/pricing'

import { castles } from '@/lib/castles'
import { getBookedDates } from '@/lib/availability'

function Alternatives({ name, start, end, today, requestOnly }: {name:string; start:string; end:string; today:string; requestOnly:boolean}) {
  const [available, setAvailable] = useState<typeof castles | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    const others = castles.filter(castle => castle.name !== name)
    Promise.all(others.map(async castle => {
      const booked = new Set(await getBookedDates(castle.slug))
      return getRangeSelectability(start,end,booked,today) === 'ok' ? castle : null
    })).then(results => {
      if (active) setAvailable(results.filter(castle => castle !== null))
    }).catch(() => { if (active) setFailed(true) })
    return () => {active = false}
  }, [name,start,end,today])
  if (failed) return <Link className="block underline" href={'/huepfburgen?datum='+start+'&bis='+end}>Andere Burgen prüfen</Link>
  if (!available) return <p>Wir prüfen die anderen Burgen …</p>
  if (!available.length) return <p>Auch die anderen Burgen sind in diesem Zeitraum belegt.</p>
  return <div className="mt-1">{requestOnly ? 'Diese Burgen können Sie anfragen' : 'Für diesen Zeitraum frei:'}
    {available.map(castle => <Link className="block py-1 font-semibold underline" key={castle.slug} href={'/huepfburgen/'+castle.slug+'?datum='+start+'&bis='+end+'#buchung'}>{castle.name}</Link>)}
  </div>
}

interface Props {
  today: string
  from: string
  to: string
  change: (from: string, to: string) => void
  calendars: Set<string>[]
  winter: Set<string>
  castleName?: string
  requestOnly?: boolean
}

const shortDate = (day: string) => day.split('-').reverse().join('.')
const monthLabel = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })
function shiftedMonth(month: string, offset: number) {
  const date = isoToLocalDate(month + '-01')
  date.setMonth(date.getMonth() + offset)
  return dateToISO(date).slice(0, 7)
}

export function RentalDates({ today, from, to, change, calendars, winter, castleName, requestOnly = false }: Props) {
  const [field, setField] = useState<'Von' | 'Bis' | null>(null)
  const [month, setMonth] = useState('')
  const [inspected, inspect] = useState('')
  const first = earliestBookableDate(today)
  const last = latestBookableDate(today)
  const selectingEnd = field === 'Bis'
  const min = selectingEnd ? from : first
  const max = selectingEnd ? [last, addDays(from, pricingConfig.maxRentalDays - 1)].sort()[0] : last
  function free(start: string, end: string) {
    return calendars.some(days => getRangeSelectability(start, end, days, today) === 'ok')
  }
  function toggle(next: 'Von' | 'Bis') {
    inspect('')
    if (next === field) { setField(null); return }
    let day = next === 'Bis' ? to || from : from || first
    if (next === 'Von' && !from) {
      while (day < last && !free(day,day)) day = addDays(day,1)
      if (!free(day,day)) day = first
    }
    setMonth(day.slice(0,7))
    setField(next)
  }
  let winterEnd = winter.has(today) ? today : ''
  while (winterEnd && winter.has(addDays(winterEnd,1))) winterEnd = addDays(winterEnd,1)
  const displayed = month || first.slice(0,7)
  const monthStart = isoToLocalDate(displayed + '-01')
  const monthLength = new Date(monthStart.getFullYear(), monthStart.getMonth()+1, 0).getDate()
  const dateStart = selectingEnd ? from : inspected
  return <div className="grid gap-3 sm:grid-cols-2">
    {(['Von','Bis'] as const).map(label => {
      const value = label === 'Von' ? from : to
      return <button key={label} type="button" data-date-field={label} aria-expanded={field === label}
        disabled={label === 'Bis' && !from} onClick={() => toggle(label)}
        className="grid gap-1 text-left disabled:opacity-60">
        <span className="text-sm font-semibold">{label}</span>
        <span className="flex h-12 items-center justify-between rounded-xl border border-input bg-background px-3">{value ? shortDate(value) : 'Datum wählen'} <CalendarDays size={18}/></span>
      </button>
    })}
    {field && <section aria-label={'Kalender ' + field} className="col-span-full w-full max-w-sm rounded-2xl border bg-white p-3">
      {winterEnd && <p className="mb-3 rounded-lg bg-secondary p-2 text-sm">Unsere Hüpfburgen machen bis einschließlich {shortDate(winterEnd)} Winterpause.</p>}
      <div className="flex items-center justify-between font-semibold">
        <button type="button" aria-label="Vorheriger Monat" disabled={displayed <= min.slice(0,7)} onClick={() => {setMonth(shiftedMonth(displayed,-1)); inspect('')}} className="p-2 disabled:opacity-30"><ChevronLeft size={18}/></button>
        <span aria-live="polite">{monthLabel.format(monthStart)}</span>
        <button type="button" aria-label="Nächster Monat" disabled={displayed >= max.slice(0,7)} onClick={() => {setMonth(shiftedMonth(displayed,1)); inspect('')}} className="p-2 disabled:opacity-30"><ChevronRight size={18}/></button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {['Mo','Di','Mi','Do','Fr','Sa','So'].map(day => <span className="py-2 text-sm" key={day}>{day}</span>)}
        {Array.from({length:(monthStart.getDay()+6)%7},(_,i) => <span key={'space'+i}/>)}
        {Array.from({length:monthLength},(_,i) => {
          const day = displayed + '-' + String(i+1).padStart(2,'0')
          const outside = day < min || day > max
          const available = !outside && free(selectingEnd ? from : day,day)
          const status = outside ? 'außerhalb des Buchungszeitraums' : available
            ? (requestOnly ? 'als Wunschtermin auswählen' : 'buchbar')
            : 'nicht buchbar, Details anzeigen'
          return <button type="button" key={day} disabled={outside} aria-label={formatDateLong(day)+', '+status}
            className={'min-h-10 rounded-lg text-sm focus-visible:outline-2 ' + (available ? (day === (selectingEnd ? to : from) ? 'bg-primary text-white' : 'font-semibold hover:bg-secondary') : 'bg-gray-100 text-gray-600')}
            onClick={() => {
              if (!available) { inspect(day); return }
              if (selectingEnd) change(from, day)
              else change(day, day)
              setField(null); inspect('')
            }}>{i+1}</button>
        })}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Hellgraue Tage sind nicht buchbar.</p>
      {inspected && <div role="status" className="mt-2 rounded-lg bg-secondary p-3 text-sm">
        {winter.has(inspected) ? 'An diesem Tag ist Winterpause.' : (castleName ? castleName + ' ist für diesen Termin nicht verfügbar.' : 'Für diesen Zeitraum ist keine Burg durchgehend frei.')}
        {castleName && !winter.has(inspected) && <Alternatives key={dateStart+inspected} name={castleName} start={dateStart} end={inspected} today={today} requestOnly={requestOnly}/>}
      </div>}
      {selectingEnd && to !== from && <button type="button" className="mt-2 underline" onClick={() => {change(from,from);setField(null)}}>Nur einen Tag mieten</button>}
    </section>}
  </div>
}
