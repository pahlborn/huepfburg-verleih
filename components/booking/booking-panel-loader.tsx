'use client'

import { useEffect, useState } from 'react'
import { BookingPanel } from '@/components/booking/booking-panel'
import { getCalendar, type TimeOffers } from '@/lib/availability'
import type { Castle } from '@/lib/castles'
import { parseRange } from '@/lib/booking-selection'
import { todayISO, type ISODate } from '@/lib/dates'

interface LoadedState {
  anchoringUnclear: boolean
  offers?: TimeOffers
  mode: 'test' | 'live'
  directAvailable?: boolean
  today: ISODate
  winter: ISODate[]
  bookedDates: ISODate[]
  initialDate?: ISODate
  initialEndDate?: ISODate
}

/**
 * Ermittelt "heute", die belegten Tage und einen vorgewählten Zeitraum (?datum=&bis=) im Browser,
 * damit die Seite auch als statische Datei (GitHub Pages) aktuell bleibt.
 */
export function BookingPanelLoader({ castle }: { castle: Castle }) {
  const [state, setState] = useState<LoadedState | null>(null)

  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams(window.location.search)
    // A previous Set 2 choice calls for clarification, never an automatic order.
    // Only the decision for this history entry survives navigation.
    const previous = window.history.state?.anchoringUnclear
    const legacy = [...params.getAll('zubehoer'), ...params.getAll('extras')]
      .some(list => list.split(',').includes('safety-set-2'))
    const anchoringUnclear = typeof previous === 'boolean' ? previous : legacy
    const range = parseRange({ datum: params.get('datum'), bis: params.get('bis') })
    getCalendar(castle.slug).then(({offers, days: bookedDates, winter, mode, directAvailable}) => {
      if (cancelled) return
      setState({ anchoringUnclear, offers, mode, directAvailable, today: todayISO(), winter, bookedDates, initialDate: range?.date, initialEndDate: range?.endDate })
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
    }
  }, [castle.slug])

  if (failed) return <p role="alert">Der Kalender ist gerade nicht erreichbar. Bitte laden Sie die Seite erneut.</p>
  if (!state) {
    return <p className="py-10 text-center text-muted-foreground">Kalender wird geladen …</p>
  }
  return <BookingPanel castle={castle} {...state} />
}
