import type { Castle } from '@/lib/castles'
import { addDays, type ISODate } from '@/lib/dates'
import { extraPrice, getExtra, sanitizeExtras, type Extra } from '@/lib/extras'

export type Fulfilment = 'pickup' | 'delivery'

export interface DeliveryZone {
  id: string
  label: string
  /** Obergrenze der einfachen Fahrstrecke ab Haimhausen in Kilometern. */
  maxKm: number
  /** Lieferpauschale in Euro inkl. Aufbau und Abbau (Kostenerstattung). */
  fee: number
  /** Orte dieser Zone mit Postleitzahl und einfacher Fahrstrecke. */
  places: { code: string; ort: string; km: number }[]
  /** Postleitzahl-Anfänge, z. B. "80" für große Teile Münchens. Exakte Treffer haben Vorrang. */
  postalPrefixes: string[]
}

export const pricingConfig = {
  /** Längster buchbarer Zeitraum in Tagen. */
  maxRentalDays: 14,
  privateFollowingDayDiscountPercent: 30,

  /**
   * Drei Lieferzonen nach einfacher Fahrstrecke ab Haimhausen, inklusive Aufbau und Abbau.
   * Die Entfernungen sind aus den Ortskoordinaten mit Faktor 1,39 auf Fahrstrecke umgerechnet
   * und am Beispiel Vaterstetten (38,5 km laut Routenplaner) geprüft.
   */
  deliveryZones: [
    {
      id: 'zone-1',
      label: 'Zone 1',
      maxKm: 15,
      fee: 59,
      places: [
        { code: '85778', ort: 'Haimhausen', km: 0 },
        { code: '85716', ort: 'Unterschleißheim', km: 5.1 },
        { code: '85241', ort: 'Hebertshausen', km: 9.2 },
        { code: '85764', ort: 'Oberschleißheim', km: 9.7 },
        { code: '85244', ort: 'Röhrmoos', km: 10.7 },
        { code: '85777', ort: 'Fahrenzhausen', km: 11.1 },
        { code: '85748', ort: 'Garching', km: 13.8 },
        { code: '85221', ort: 'Dachau', km: 14.5 },
      ],
      postalPrefixes: [],
    },
    {
      id: 'zone-2',
      label: 'Zone 2',
      maxKm: 30,
      fee: 89,
      places: [
        { code: '85757', ort: 'Karlsfeld', km: 15.1 },
        { code: '85737', ort: 'Ismaning', km: 17.8 },
        { code: '85391', ort: 'Allershausen', km: 19.2 },
        { code: '85229', ort: 'Markt Indersdorf', km: 19.6 },
        { code: '85356', ort: 'Freising', km: 22.4 },
        { code: '85354', ort: 'Freising', km: 24.6 },
        { code: '85445', ort: 'Oberding', km: 25.3 },
        { code: '85609', ort: 'Aschheim', km: 27.1 },
        { code: '85452', ort: 'Moosinning', km: 27.7 },
        { code: '82140', ort: 'Olching', km: 28.3 },
        { code: '85551', ort: 'Kirchheim bei München', km: 30.0 },
      ],
      postalPrefixes: ['80', '81'],
    },
    {
      id: 'zone-3',
      label: 'Zone 3',
      maxKm: 40,
      fee: 109,
      places: [
        { code: '82110', ort: 'Germering', km: 32.8 },
        { code: '85276', ort: 'Pfaffenhofen a. d. Ilm', km: 34.5 },
        { code: '85435', ort: 'Erding', km: 36.3 },
        { code: '82256', ort: 'Fürstenfeldbruck', km: 36.9 },
        { code: '85591', ort: 'Vaterstetten', km: 38.7 },
      ],
      postalPrefixes: [],
    },
  ] satisfies DeliveryZone[],

  /** Hinweis für alles außerhalb des Liefergebiets. */
  beyondZonesLabel: 'Auf Anfrage',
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

  const exact = zones.find((zone) => zone.places.some((place) => place.code === code))
  if (exact) return { status: 'ok', zone: exact }

  let best: { zone: DeliveryZone; length: number } | undefined
  for (const zone of zones) {
    for (const prefix of zone.postalPrefixes) {
      if (code.startsWith(prefix) && (!best || prefix.length > best.length)) {
        best = { zone, length: prefix.length }
      }
    }
  }
  if (best) return { status: 'ok', zone: best.zone }

  return { status: 'on-request' }
}

/** Orte einer Zone als Aufzählung für die Anzeige. */
export function zonePlaces(zone: DeliveryZone): string {
  return [...new Set(zone.places.map((place) => place.ort))].join(', ')
}

// ---------------------------------------------------------------------------
// Tarif
// ---------------------------------------------------------------------------

/** Alle Kalendertage von Mietbeginn bis Mietende (jeweils einschließlich). */
export function getRentalDates(start: ISODate, end: ISODate = start): ISODate[] {
  const dates: ISODate[] = []
  for (let day = start; day <= end && dates.length <= pricingConfig.maxRentalDays; day = addDays(day, 1)) dates.push(day)
  return dates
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
  business: boolean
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
function followingDayCents(daily: number, business: boolean): number {
  const discount = business ? 0 : pricingConfig.privateFollowingDayDiscountPercent
  return Math.round(toCents(daily) * (100 - discount) / 100)
}

export function extraQuote(extra: Extra, castle: Castle, dates: ISODate[], business: boolean) {
  const daily = extraPrice(extra, castle.size)
  if (!extra.dailyRental) return { cents: toCents(daily), detail: 'Einmal pro Miete' }
  const followingDays = Math.max(0, dates.length - 1)
  const days = followingDays + 1
  const detail = followingDays && !business
    ? `1 Tag regulär, ${pricingConfig.privateFollowingDayDiscountPercent} % Rabatt ab Tag 2`
    : `${days} × Tagespreis`
  return { cents: toCents(daily) + followingDays * followingDayCents(daily, business), detail }
}

export function calculatePrice(input: PriceInput): PriceResult {
  const { castle, date, fulfilment } = input
  const endDate = input.endDate ?? date
  if (checkRange(date, endDate) !== 'ok') return { status: 'invalid-range' }

  const days = getRentalDates(date, endDate)
  const lines: PriceLine[] = []
  const { daily } = castle.pricing
  lines.push({ id: 'rental', label: 'Miete für den ersten Tag', cents: toCents(daily) })
  const followingDays = days.length - 1
  if (followingDays > 0) lines.push({
    id: 'rental-extra',
    label: followingDays === 1 ? '1 Folgetag' : `${followingDays} Folgetage`,
    detail: input.business ? 'Regulärer Tagespreis' : `${pricingConfig.privateFollowingDayDiscountPercent} % Mehrtagesrabatt`,
    cents: followingDays * followingDayCents(daily, input.business),
  })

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
      detail: `bis ${zone.maxKm} km Fahrstrecke, Kostenerstattung`,
      cents: toCents(zone.fee),
    })
  }

  for (const id of sanitizeExtras(input.extras, fulfilment)) {
    const extra = getExtra(id)
    if (!extra) continue
    lines.push({
      id: `extra-${extra.id}`,
      label: extra.name,
      ...extraQuote(extra, castle, days, input.business),
    })
  }

  return {
    status: 'ok',
    days: days.length,
    lines,
    totalCents: lines.reduce((sum, line) => sum + line.cents, 0),
    depositCents: toCents(castle.pricing.deposit),
    zone,
  }
}
