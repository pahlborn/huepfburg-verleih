'use client'

import { useEffect, useState } from 'react'
import { CalendarSearch } from 'lucide-react'
import { getRangeSelectability } from '@/lib/booking-rules'
import { getCalendar } from '@/lib/availability'
import { castles } from '@/lib/castles'
import { RentalDates } from './rental-dates'
import { todayISO, type ISODate } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { withBasePath } from '@/lib/base-path'

interface DateFilterProps {
  today: ISODate
  defaultDate?: ISODate
  defaultEndDate?: ISODate
  inputId: string
  /** Sprungziel für den Button "Verfügbarkeit prüfen". */
  anchorId?: string
  className?: string
}

export function DateFilter({ today, defaultDate, defaultEndDate, anchorId, className }: DateFilterProps) {
  const [from, setFrom] = useState<string>(defaultDate ?? '')
  const [to, setTo] = useState<string>(defaultEndDate || defaultDate || '')
  const [data,setData] = useState<{calendars:Set<string>[], winter:Set<string>, requestOnly:boolean} | null>(null)
  const [error,setError] = useState(false)
  const [currentDay,setCurrentDay] = useState(today)
  useEffect(() => {
    let active = true
    setCurrentDay(todayISO())
    Promise.all(castles.map(castle => getCalendar(castle.slug))).then(results => {
      if (active) setData({calendars:results.map(r => new Set(r.days)), winter:new Set(results[0]?.winter),
        requestOnly:results.some(r => !!r.offers)})
    }).catch(() => { if (active) setError(true) })
    return () => {active = false}
  }, [])
  const valid = from && data?.calendars.some(days => getRangeSelectability(from,to || from,days,currentDay) === 'ok')
  return (
    <form
      action={withBasePath(process.env.NEXT_PUBLIC_BASE_PATH ? '/huepfburgen/' : '/huepfburgen')}
      method="get"
      id={anchorId}
      className={cn('flex scroll-mt-24 flex-col gap-3 rounded-3xl border-2 bg-card p-4 shadow-sm sm:p-5 target:border-primary target:ring-4 target:ring-primary/20', className)}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-heading text-lg font-semibold">Wann brauchen Sie die Hüpfburg?</legend>
        {data ? <RentalDates today={currentDay} calendars={data.calendars} winter={data.winter} requestOnly={data.requestOnly} from={from} to={to} change={(start,end) => {setFrom(start);setTo(end)}} /> :
          <p role="status">{error ? 'Der Kalender ist gerade nicht erreichbar. Bitte laden Sie die Seite erneut.' : 'Freie Termine werden geladen …'}</p>}
        <input type="hidden" name="datum" value={from}/>
        {to && <input type="hidden" name="bis" value={to}/>}
      </fieldset>
      <button
        type="submit" disabled={!valid}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-heading text-base font-medium whitespace-nowrap text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        <CalendarSearch className="size-5" aria-hidden="true" />
        {data?.requestOnly ? 'Burgen anzeigen' : 'Freie Burgen anzeigen'}
      </button>
    </form>
  )
}
