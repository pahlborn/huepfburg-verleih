import Link from 'next/link'
import { formatCents } from '@/lib/format'
import { formatRange, type ISODate } from '@/lib/dates'
import { pricingConfig, type PriceResult } from '@/lib/pricing'
import { Trash2 } from 'lucide-react'
import { WeatherBadge, WeatherFootnote } from '@/components/common/weather-note'

interface PriceSummaryProps {
  price: PriceResult | null
  inquiry?: boolean
  locked: boolean
  removeExtra: (id: string) => void
  date?: ISODate
  endDate?: ISODate
}

const incompleteMessages = {
  'needs-postal-code': 'Geben Sie die Postleitzahl des Aufstellorts ein, dann berechnen wir die Lieferpauschale.',
  'invalid-postal-code': 'Bitte geben Sie eine gültige, 5-stellige Postleitzahl ein.',
  'invalid-range': `Bitte wählen Sie einen Zeitraum von höchstens ${pricingConfig.maxRentalDays} Tagen.`,
} as const

/** Live-Preis: Miete und Lieferpauschale zusammen, die Kaution getrennt davon. */
export function PriceSummary({ inquiry = false, price, date, endDate, locked, removeExtra }: PriceSummaryProps) {
  if (!date || !price) {
    return (
      <p className="text-muted-foreground">
        Wählen Sie einen Tag oder Zeitraum im Kalender. {inquiry ? 'Wir zeigen Ihnen dann einen Richtpreis.' : 'Der Preis erscheint dann sofort hier.'}
      </p>
    )
  }

  const days = price.status === 'ok' && price.days > 1 ? ` (${price.days} Tage)` : ''
  const dateText = `${formatRange(date, endDate ?? date)}${days}`

  if (price.status === 'delivery-on-request') {
    return (
      <div className="flex flex-col gap-3">
        <p className="font-semibold">{inquiry && 'Wunschtermin · '}{dateText}</p>
        <p className="rounded-xl bg-accent/30 p-3 text-accent-foreground">
          Entferntere Gebiete beliefern wir auf Anfrage. Wählen Sie
          Selbstabholung oder{' '}
          <Link href="/kontakt#anfrage" className="font-semibold underline underline-offset-4">
            fragen Sie uns direkt
          </Link>
          .
        </p>
      </div>
    )
  }

  if (price.status !== 'ok') {
    return (
      <div className="flex flex-col gap-3">
        <p className="font-semibold">{inquiry && 'Wunschtermin · '}{dateText}</p>
        <p className="text-muted-foreground">{incompleteMessages[price.status]}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="font-semibold">{inquiry && 'Wunschtermin · '}{dateText}</p>

      <dl className="flex flex-col gap-3">
        {price.lines.map((line) => (
          <div key={line.id} className="flex items-start justify-between gap-4">
            <dt className="self-center">
              {line.label}
              {line.detail ? <span className="block text-sm text-muted-foreground">{line.detail}</span> : null}
            </dt>
            <dd className="flex items-center gap-1 self-center font-semibold whitespace-nowrap">
              {line.id.startsWith('extra-') && (
                <button
                  type="button"
                  disabled={locked}
                  aria-label={line.label + ' entfernen'}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                  onClick={() => removeExtra(line.id.slice(6))}
                >
                  <Trash2 aria-hidden="true" size={18} />
                </button>
              )}
              {line.cents === null ? 'Preis offen' : formatCents(line.cents)}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 border-t-2 pt-3">
          <dt className="font-heading text-lg font-semibold">{inquiry ? 'Richtpreis' : 'Gesamtpreis'}</dt>
          <dd className="font-heading text-3xl font-semibold text-primary">{price.totalCents === null ? 'Zubehörpreis offen' : formatCents(price.totalCents)}</dd>
        </div>
      </dl>

      {inquiry ? (
        <p className="text-sm text-muted-foreground">
          Welche Ausstattung nötig ist und was sie kostet, klären wir mit Ihnen.
        </p>
      ) : (
        <>
          <div className="rounded-2xl bg-secondary p-4">
            <dl className="flex items-baseline justify-between gap-4">
              <dt className="font-semibold">Kaution (zusätzlich)</dt>
              <dd className="font-heading text-xl font-semibold">{formatCents(price.depositCents)}</dd>
            </dl>
            <p className="mt-1 text-sm text-muted-foreground">
              Die Kaution ist nicht im Gesamtpreis enthalten. Sie wird bei Übernahme fällig und nach ordnungsgemäßer Rückgabe
              zurückgegeben.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <WeatherBadge className="self-start" />
            <WeatherFootnote />
          </div>
        </>
      )}
    </div>
  )
}
