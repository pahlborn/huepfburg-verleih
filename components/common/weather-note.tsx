import { CloudRain } from 'lucide-react'
import { siteConfig } from '@/lib/site-config'
import { cn } from '@/lib/utils'

const terms = siteConfig.rentalTerms

/** Kleingedrucktes zur Schlechtwetter-Regel. Wird überall dort gezeigt, wo der Hinweis mit * steht. */
export const weatherFootnoteText = `* Bei Regen, Gewitter, Wind ab Stärke ${terms.windLimit.beaufort} oder Hitze über ${terms.heatLimitCelsius} °C (laut Vorhersage für den Aufstellort) können Sie bis ${terms.weatherChangeHoursBefore} Stunden vor der bestätigten Abhol- oder Lieferzeit die gesamte Buchung kostenlos stornieren oder umbuchen. Bei späterer Wetterabsage vor Übergabe: ${terms.lateWeatherPercent} % der Miete für Burg und Zubehör nach Rabatt. Bei gebuchter Lieferung kann bereits entstandener Aufwand hinzukommen, höchstens bis zum vereinbarten Lieferpreis.`

export function WeatherBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary',
        className,
      )}
    >
      <CloudRain className="size-4 shrink-0" aria-hidden="true" />
      {terms.weatherBadge}*
    </span>
  )
}

export function WeatherFootnote({ className }: { className?: string }) {
  return <p className={cn('text-xs leading-relaxed text-muted-foreground', className)}>{weatherFootnoteText}</p>
}
