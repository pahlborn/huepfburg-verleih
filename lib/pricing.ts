import type { Castle } from '@/lib/castles'
import { addDays, weekdayOf, type ISODate } from '@/lib/dates'
import { extraPrice, getExtra, sanitizeExtras } from '@/lib/extras'
import { getHolidayName } from '@/lib/holidays'

/**
 * PREISLOGIK
 *
 * Die Preise je Burg stehen in lib/castles.ts. Hier stehen die Regeln:
 * - welche Wochentage als "Wochentag" bzw. "Wochenende" gelten,
 * - Folgetage und Wochenendpreis,
 * - die Liefer-Zonen inklusive Zuordnung der Postleitzahlen.
 *
 * Lieferpauschalen: Vorschlag vom 21.10.2026. Sie decken zwei Fahrten hin und zurück (Liefern und Abholen)
 * plus Auf- und Abbau. Zum Vergleich im Raum München: Münchner Hüpfer 65 € Aufbau + 90 € Abbau (bis 15 km),
 * Lorenz 50 € Grundpreis ohne Aufbau, Gaudihüpfer 59 € Lieferung, Aufbau ab 79 €.
 */

export type Fulfilment = 'pickup' | 'delivery'
export type RateType = 'weekday' | 'weekend'

export interface DeliveryZone {
  /** Postleitzahl, exakter Treffer. Entweder code oder prefix ist gesetzt. */
  code?: string
  /** Postleitzahl-Anfang, z. B. "80" für große Teile Münchens. Exakte Treffer haben Vorrang. */
  prefix?: string
  /** Ortsname für die Anzeige. */
  label: string
  /** Einfache Fahrstrecke ab Haimhausen in Kilometern. */
  maxKm: number
  /** Lieferpauschale in Euro inkl. Aufbau und Abbau, aus Grundpreis und Kilometerpreis gerundet. */
  fee: number
}

export const pricingConfig = {
  /** Wochentage, die zum günstigeren Wochentag-Preis zählen (0 = So, 1 = Mo, ..., 6 = Sa). Mo bis Do. */
  weekdayRateDays: [1, 2, 3, 4],
  /** Feiertage werden wie Wochenenden berechnet. */
  holidaysUseWeekendRate: true,

  /**
   * Folgetage: Jeder weitere Miettag kostet diesen Anteil seines Tagespreises.
   * Zum Vergleich: Gaudihüpfer Folgetag 100 € bei 200 € (50 %), Kispa 75 € bei 159 € (47 %),
   * Schake 80 € bei 200 € (40 %), Stand Okt. 2026.
   */
  extraDayFactor: 0.5,
  /** Längster buchbarer Zeitraum in Tagen. */
  maxRentalDays: 14,

  /**
   * Wochenendpreis: Liegt der Zeitraum innerhalb eines Wochenendes (Sa und So), kostet er höchstens
   * den Wochenendpreis der Burg (castle.pricing.weekendPackage).
   */
  weekendCap: {
    enabled: true,
    label: 'Wochenendpreis',
    description: 'Samstag und Sonntag zum Pauschalpreis: Übergabe am Samstag, Rückgabe am Sonntagabend oder Montagfrüh.',
  },

  /**
   * Lieferung mit Aufbau und Abbau, gemessen ab Haimhausen.
   * Preis = Grundpreis + Kilometerpreis je Kilometer einfacher Fahrstrecke, auf volle Euro gerundet.
   * Die Entfernungen sind aus den Ortskoordinaten mit Faktor 1,39 auf Fahrstrecke umgerechnet
   * und am Beispiel Vaterstetten (38,5 km laut Routenplaner) geprüft.
   */
  deliveryBase: 29,
  deliveryPerKm: 2,
  deliveryMaxKm: 40,

  deliveryZones: [
    { code: '85778', label: 'Haimhausen', maxKm: 0, fee: 29 },
    { code: '85716', label: 'Unterschleißheim', maxKm: 5.1, fee: 39 },
    { code: '85241', label: 'Hebertshausen', maxKm: 9.2, fee: 47 },
    { code: '85764', label: 'Oberschleißheim', maxKm: 9.7, fee: 48 },
    { code: '85244', label: 'Röhrmoos', maxKm: 10.7, fee: 50 },
    { code: '85777', label: 'Fahrenzhausen', maxKm: 11.1, fee: 51 },
    { code: '85748', label: 'Garching', maxKm: 13.8, fee: 57 },
    { code: '85221', label: 'Dachau', maxKm: 14.5, fee: 58 },
    { code: '85757', label: 'Karlsfeld', maxKm: 15.1, fee: 59 },
    { code: '85737', label: 'Ismaning', maxKm: 17.8, fee: 65 },
    { code: '85391', label: 'Allershausen', maxKm: 19.2, fee: 67 },
    { code: '85229', label: 'Markt Indersdorf', maxKm: 19.6, fee: 68 },
    { code: '85356', label: 'Freising', maxKm: 22.4, fee: 74 },
    { code: '85354', label: 'Freising', maxKm: 24.6, fee: 78 },
    { code: '85445', label: 'Oberding', maxKm: 25.3, fee: 80 },
    { code: '85609', label: 'Aschheim', maxKm: 27.1, fee: 83 },
    { code: '85452', label: 'Moosinning', maxKm: 27.7, fee: 84 },
    { code: '82140', label: 'Olching', maxKm: 28.3, fee: 86 },
    { code: '85551', label: 'Kirchheim bei München', maxKm: 30.0, fee: 89 },
    { code: '82110', label: 'Germering', maxKm: 32.8, fee: 95 },
    { code: '85276', label: 'Pfaffenhofen a. d. Ilm', maxKm: 34.5, fee: 98 },
    { code: '85435', label: 'Erding', maxKm: 36.3, fee: 102 },
    { code: '82256', label: 'Fürstenfeldbruck', maxKm: 36.9, fee: 103 },
    { code: '85591', label: 'Vaterstetten', maxKm: 38.7, fee: 106 },
    { prefix: '80', label: 'München', maxKm: 26.8, fee: 83 },
    { prefix: '81', label: 'München', maxKm: 29.8, fee: 89 },
    { prefix: '8093', label: 'München-Nord', maxKm: 22.0, fee: 73 },
  ] satisfies DeliveryZone[],

  /** Hinweis für alles außerhalb des Liefergebiets. */
  beyondZonesLabel: 'Auf Anfrage (über 40 km Fahrstrecke)',
}

// ---------------------------------------------------------------------------
// Zonen
// ---------------------------------------------------------------------------

export type ZoneLookup =
  | { status: 'ok'; zone: DeliveryZone }
  | { status: 'on-request' }
  | { status: 'invalid' }

export function isValidPostalCode(postalCode: string): boolean {
  return /^\d{5}$/.test(postalCode)
}

export function lookupDeliveryZone(postalCode: string): ZoneLookup {
  const code = postalCode.trim()
  if (!isValidPostalCode(code)) return { status: 'invalid' }

  const zones = pricingConfig.deliveryZones as DeliveryZone[]

  const exact = zones.find((zone) => zone.code === code)
  if (exact) return { status: 'ok', zone: exact }

  let best: { zone: DeliveryZone; length: number } | undefined
  for (const zone of zones) {
    const prefix = zone.prefix
    if (prefix && code.startsWith(prefix) && (!best || prefix.length > best.length)) {
      best = { zone, length: prefix.length }
    }
  }
  if (best) return { status: 'ok', zone: best.zone }

  return { status: 'on-request' }
}

/** Orte mit veröffentlichter Pauschale, nach Entfernung sortiert. */
export function deliveryExamples(): DeliveryZone[] {
  return (pricingConfig.deliveryZones as DeliveryZone[])
    .filter((zone) => zone.code)
    .slice()
    .sort((a, b) => a.maxKm - b.maxKm)
}

// ---------------------------------------------------------------------------
// Tarif
// ---------------------------------------------------------------------------

export interface RateInfo {
  type: RateType
  /** Name des Feiertags, falls der Tag wegen eines Feiertags als Wochenende zählt. */
  holiday?: string
}

export function getRateInfo(date: ISODate): RateInfo {
  const holiday = pricingConfig.holidaysUseWeekendRate ? getHolidayName(date) : undefined
  if (holiday) return { type: 'weekend', holiday }
  const isWeekday = pricingConfig.weekdayRateDays.includes(weekdayOf(date))
  return { type: isWeekday ? 'weekday' : 'weekend' }
}

/** Alle Kalendertage von Mietbeginn bis Mietende (jeweils einschließlich). */
export function getRentalDates(start: ISODate, end: ISODate = start): ISODate[] {
  const dates: ISODate[] = []
  for (let day = start; day <= end && dates.length <= pricingConfig.maxRentalDays; day = addDays(day, 1)) dates.push(day)
  return dates
}

/** Samstag des Wochenendes, zu dem der Tag gehört (nur für Sa und So). */
function weekendSaturday(date: ISODate): ISODate | undefined {
  const weekday = weekdayOf(date)
  if (weekday === 6) return date
  if (weekday === 0) return addDays(date, -1)
  return undefined
}

/** Liegt der ganze Zeitraum innerhalb eines Wochenendes (Sa und So)? */
export function isWithinOneWeekend(start: ISODate, end: ISODate): boolean {
  const saturday = weekendSaturday(start)
  return saturday !== undefined && end <= addDays(saturday, 1)
}

/** Ist der Zeitraum genau Samstag und Sonntag? */
export function isFullWeekend(start: ISODate, end: ISODate): boolean {
  return weekdayOf(start) === 6 && end === addDays(start, 1)
}

export type RangeCheck = 'ok' | 'end-before-start' | 'too-long'

export function checkRange(start: ISODate, end: ISODate): RangeCheck {
  if (end < start) return 'end-before-start'
  if (getRentalDates(start, end).length > pricingConfig.maxRentalDays) return 'too-long'
  return 'ok'
}

// ---------------------------------------------------------------------------
// Preisberechnung
// ---------------------------------------------------------------------------

export interface PriceInput {
  castle: Castle
  /** Mietbeginn. */
  date: ISODate
  /** Mietende (einschließlich). Fehlt es, ist es eine Tagesmiete. */
  endDate?: ISODate
  fulfilment: Fulfilment
  postalCode?: string
  /** IDs aus lib/extras.ts. Unbekannte oder nicht buchbare werden ignoriert. */
  extras?: readonly string[]
}

export interface PriceLine {
  /** 'rental', 'rental-extra', 'delivery' oder 'extra-<id>'. */
  id: string
  label: string
  detail?: string
  cents: number
}

export type PriceResult =
  | {
      status: 'ok'
      /** Anzahl Miettage. */
      days: number
      /** true, wenn der Wochenendpreis statt der Einzeltage berechnet wurde. */
      weekendRateApplied: boolean
      lines: PriceLine[]
      /** Mietpreis + Lieferpauschale + Zubehör, ohne Kaution. */
      totalCents: number
      /** Kaution, wird getrennt von der Miete bei Übernahme fällig. */
      depositCents: number
      zone?: DeliveryZone
    }
  | { status: 'invalid-range' }
  | { status: 'needs-postal-code' }
  | { status: 'invalid-postal-code' }
  | { status: 'delivery-on-request' }

const toCents = (euros: number) => Math.round(euros * 100)
const formatEuroPlain = (euros: number) => `${euros} €`

function dayRate(castle: Castle, date: ISODate): number {
  return getRateInfo(date).type === 'weekday' ? castle.pricing.weekday : castle.pricing.weekend
}

/** Preis eines Folgetags in Euro (auf ganze Euro gerundet). */
export function extraDayPrice(castle: Castle, date: ISODate): number {
  return Math.round(dayRate(castle, date) * pricingConfig.extraDayFactor)
}

export function calculatePrice(input: PriceInput): PriceResult {
  const { castle, date, fulfilment } = input
  const endDate = input.endDate ?? date
  if (checkRange(date, endDate) !== 'ok') return { status: 'invalid-range' }

  const days = getRentalDates(date, endDate)
  const lines: PriceLine[] = []
  const first = getRateInfo(date)
  const firstLine: PriceLine = {
    id: 'rental',
    label: first.type === 'weekday' ? 'Miete: Wochentag (Mo bis Do)' : 'Miete: Wochenende / Feiertag',
    detail: first.holiday ? `Feiertag: ${first.holiday}` : days.length > 1 ? '1. Tag' : undefined,
    cents: toCents(dayRate(castle, date)),
  }
  const extraDays = days.slice(1)
  const extraLine: PriceLine | undefined = extraDays.length
    ? {
        id: 'rental-extra',
        label: extraDays.length === 1 ? 'Miete: 1 Folgetag' : `Miete: ${extraDays.length} Folgetage`,
        detail: `je ${Math.round(pricingConfig.extraDayFactor * 100)} % des Tagespreises`,
        cents: toCents(extraDays.reduce((sum, day) => sum + extraDayPrice(castle, day), 0)),
      }
    : undefined
  const dayTotal = firstLine.cents + (extraLine?.cents ?? 0)
  const weekendCents = toCents(castle.pricing.weekendPackage)

  // Genau Samstag und Sonntag: Dafür gilt der Wochenendpreis als eigener Pauschalpreis,
  // unabhängig davon, ob er über oder unter Tagespreis plus Folgetag liegt.
  const fixedWeekend = pricingConfig.weekendCap.enabled && isFullWeekend(date, endDate)

  // Wochenendpreis als Obergrenze: Die Tage eines Wochenendes (Sa und So) im Zeitraum kosten zusammen höchstens
  // den Wochenendpreis. Gilt auch, wenn der Zeitraum über das Wochenende hinausgeht.
  let weekendDiscount = 0
  if (pricingConfig.weekendCap.enabled && !fixedWeekend) {
    const blocks = new Map<ISODate, number>()
    days.forEach((day, index) => {
      const saturday = weekendSaturday(day)
      if (!saturday) return
      const cents = index === 0 ? firstLine.cents : toCents(extraDayPrice(castle, day))
      blocks.set(saturday, (blocks.get(saturday) ?? 0) + cents)
    })
    for (const [saturday, cents] of blocks) {
      const blockDays = days.filter((day) => weekendSaturday(day) === saturday).length
      if (blockDays > 1 && cents > weekendCents) weekendDiscount += cents - weekendCents
    }
  }
  const weekendRateApplied = fixedWeekend || weekendDiscount > 0

  if (fixedWeekend) {
    lines.push({
      id: 'rental',
      label: `Miete: ${pricingConfig.weekendCap.label}`,
      detail: 'Samstag und Sonntag zusammen',
      cents: weekendCents,
    })
  } else if (weekendRateApplied && isWithinOneWeekend(date, endDate)) {
    lines.push({
      id: 'rental',
      label: `Miete: ${pricingConfig.weekendCap.label}`,
      detail: 'günstiger als die einzelnen Tage',
      cents: dayTotal - weekendDiscount,
    })
  } else {
    lines.push(firstLine)
    if (extraLine) lines.push(extraLine)
    if (weekendRateApplied) {
      lines.push({
        id: 'rental-weekend',
        label: 'Abzug Wochenendpreis',
        detail: `Sa und So höchstens ${formatEuroPlain(castle.pricing.weekendPackage)}`,
        cents: -weekendDiscount,
      })
    }
  }

  let zone: DeliveryZone | undefined
  if (fulfilment === 'delivery') {
    const postalCode = input.postalCode?.trim() ?? ''
    if (!postalCode) return { status: 'needs-postal-code' }
    const lookup = lookupDeliveryZone(postalCode)
    if (lookup.status === 'invalid') return { status: 'invalid-postal-code' }
    if (lookup.status === 'on-request') return { status: 'delivery-on-request' }

    zone = lookup.zone
    lines.push({
      id: 'delivery',
      label: `Lieferung mit Aufbau und Abbau: ${zone.label}`,
      detail: `${zone.maxKm.toLocaleString('de-DE')} km einfache Fahrstrecke`,
      cents: toCents(zone.fee),
    })
  }

  for (const id of sanitizeExtras(input.extras, fulfilment)) {
    const extra = getExtra(id)
    if (!extra) continue
    lines.push({
      id: `extra-${extra.id}`,
      label: `Zubehör: ${extra.name}`,
      detail: 'pro Miete',
      cents: toCents(extraPrice(extra, castle.size)),
    })
  }

  return {
    status: 'ok',
    days: days.length,
    weekendRateApplied,
    lines,
    totalCents: lines.reduce((sum, line) => sum + line.cents, 0),
    depositCents: toCents(castle.pricing.deposit),
    zone,
  }
}
