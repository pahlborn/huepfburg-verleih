import { MultiDayOffer } from '@/components/castles/multi-day-offer'
import { WeatherBadge } from '@/components/common/weather-note'
import Link from 'next/link'
import { ArrowRight, CircleCheck, CircleX } from 'lucide-react'
import { CastleMedia } from '@/components/castles/castle-media'
import { getLowestPrice, type Castle } from '@/lib/castles'
import { formatRange, type ISODate } from '@/lib/dates'
import { formatEuro } from '@/lib/format'

interface CastleCardProps {
  castle: Castle
  headingLevel?: 'h2' | 'h3'
  /** Wunschdatum aus dem Kurzfilter. Wird an die Detailseite weitergereicht. */
  date?: ISODate
  /** Ende des Zeitraums (einschließlich). */
  endDate?: ISODate
  /** Ergebnis der Verfügbarkeitsprüfung für `date`. */
  isFreeOnDate?: boolean
}


export function CastleCard({ castle, headingLevel = 'h2', date, endDate, isFreeOnDate }: CastleCardProps) {
  const Heading = headingLevel
  const query = date ? `?datum=${date}${endDate && endDate !== date ? `&bis=${endDate}` : ''}#buchung` : ''
  const href = `/huepfburgen/${castle.slug}${query}`

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border bg-card shadow-sm transition-shadow focus-within:shadow-md hover:shadow-md">
      <div className="relative aspect-[4/3] overflow-hidden bg-white">
        <CastleMedia castle={castle} contain className="transition-transform duration-500 group-hover:scale-[1.03]" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-2">
          {castle.maxPersons ? (
            <span className="rounded-full bg-card px-3 py-1 text-sm font-bold text-primary shadow-sm">
              bis {castle.maxPersons} Kinder
            </span>
          ) : null}
          {castle.isPlaceholder ? (
            <span className="rounded-full bg-accent px-3 py-1 text-sm font-bold text-accent-foreground shadow-sm">
              Platzhalter
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <Heading className="text-2xl font-semibold">
            <Link href={href} className="rounded-md after:absolute after:inset-0 after:content-['']">
              {castle.name}
            </Link>
          </Heading>
          <p className="mt-1 text-muted-foreground">{castle.teaser}</p>
        </div>

        {date && isFreeOnDate !== undefined ? (
          <p
            className={
              isFreeOnDate
                ? 'flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm font-semibold text-primary'
                : 'flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive'
            }
          >
            {isFreeOnDate ? (
              <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <CircleX className="size-4 shrink-0" aria-hidden="true" />
            )}
            {isFreeOnDate ? 'Frei' : endDate && endDate !== date ? 'Nicht durchgehend frei' : 'Leider belegt'}{' '}
            {endDate && endDate !== date ? '' : 'am '}
            {formatRange(date, endDate ?? date)}
          </p>
        ) : null}

        <Link className="relative z-10 rounded-2xl border px-4 py-3 font-semibold underline" href={href.split('#')[0] + '#technische-daten'}>Maße und techn. Details</Link>

        <div className="mt-auto flex items-end justify-between gap-3 border-t pt-4">
          <p className="text-muted-foreground">
            ab <span className="font-heading text-3xl font-semibold text-foreground">{formatEuro(getLowestPrice(castle))}</span>{' '}
            pro Tag
          </p>
          <span className="flex items-center gap-1.5 font-heading font-medium text-primary" aria-hidden="true">
            Ansehen
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
        <MultiDayOffer />
        <WeatherBadge className="self-start" />
      </div>
    </article>
  )
}
