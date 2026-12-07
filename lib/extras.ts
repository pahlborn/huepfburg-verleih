/**
 * ZUBEHÖR UND SICHERHEITSPAKETE ZUM DAZUBUCHEN
 *
 * Preise in Euro pro Miete (egal wie viele Tage).
 *
 * Kalkulation der Safety-Sets (Stand 05.12.2026):
 * - Fallschutzmatten 10 € je Matte. Kleine Burg 5 Matten, große Burgen 6 Matten.
 *   Deckt das U vor dem Einstieg nach EN 14960 ab (120 cm Tiefe rundum am Eingang).
 * - Warnwesten und Windmesser pauschal 8 €, nicht getrennt ausgewiesen.
 * - Wassersäcke mit 10 % des Brutto-Einkaufspreises: JB-Wassersack 40 kg kostet
 *   46,41 € brutto, je Verankerungspunkt sind 160 kg nötig (1600 N, Sammelmappe 12/2023),
 *   also 4 Säcke je Punkt. ANNAHME: kleine Burg 4 Punkte = 16 Säcke = 742,56 € → 74 €,
 *   große Burgen 6 Punkte = 24 Säcke = 1113,84 € → 111 €.
 *   Die Zahl der Verankerungspunkte muss noch aus den Handbüchern bestätigt werden.
 *
 * `enabled: false` blendet einen Artikel aus, bis er wirklich angeboten wird.
 */

import type { CastleSize } from '@/lib/castles'

export interface Extra {
  id: string
  name: string
  description: string
  /** Euro pro Miete. Standardpreis, wenn es für die Größe keinen eigenen gibt. */
  price: number
  /** Abweichender Preis je Burggröße, hat Vorrang vor `price`. */
  priceBySize?: Partial<Record<CastleSize, number>>
  /** Was im Paket steckt, für die Aufzählung auf der Seite. */
  contents?: string[]
  enabled: boolean
  /** Nur bei Selbstabholung buchbar (z. B. Anhänger). */
  pickupOnly?: boolean
}

export const extras: Extra[] = [
  {
    id: 'safety-set-1',
    name: 'Safety-Set 1',
    description:
      'Fallschutzmatten vor dem Einstieg, zwei Warnwesten für die Aufsicht und ein Windmesser. Empfehlen wir bei jeder Miete, auch auf Rasen.',
    contents: [
      'Fallschutzmatten für den Einstiegsbereich (klein 5, groß 6 Matten)',
      '2 Warnwesten für die Aufsichtspersonen',
      'Handwindmesser mit Anleitung, wann abgebaut werden muss',
    ],
    price: 68,
    priceBySize: { klein: 58, mittel: 68, groß: 68 },
    enabled: true,
  },
  {
    id: 'safety-set-2',
    name: 'Safety-Set 2 für harten Boden',
    description:
      'Alles aus Safety-Set 1 und dazu Wassersäcke zur Verankerung. Nötig auf Pflaster, Beton, Asphalt und in der Halle, wo keine Erdnägel halten.',
    contents: [
      'Alles aus Safety-Set 1',
      'Wassersäcke mit 160 kg je Verankerungspunkt (Vorgabe 1600 N)',
      'Befüllen und Entleeren übernehmen wir',
    ],
    price: 179,
    priceBySize: { klein: 132, mittel: 179, groß: 179 },
    enabled: true,
  },
  {
    id: 'schallschutz',
    name: 'Gebläse-Schallschutz',
    description: 'Haube, die das Gebläse leiser macht. Angenehm für Nachbarn und in Innenräumen.',
    price: 15,
    enabled: true,
  },
  {
    // Erst freischalten, wenn Versicherung und Zulassung als Mietfahrzeug geklärt sind.
    id: 'anhaenger',
    name: 'Anhänger für den Transport',
    description: 'PKW-Anhänger, passend für die Burg. Nur zusammen mit einer Hüpfburg und bei Selbstabholung.',
    price: 40,
    enabled: false,
    pickupOnly: true,
  },
]

export function getExtra(id: string): Extra | undefined {
  return extras.find((extra) => extra.id === id)
}

/** Preis für diese Burggröße. */
export function extraPrice(extra: Extra, size: CastleSize): number {
  return extra.priceBySize?.[size] ?? extra.price
}

/** Spanne über alle Größen, für Übersichten ohne konkrete Burg. */
export function extraPriceRange(extra: Extra): { min: number; max: number } {
  const values = extra.priceBySize ? Object.values(extra.priceBySize) : []
  const all = values.length ? (values as number[]) : [extra.price]
  return { min: Math.min(...all), max: Math.max(...all) }
}

/** Alle Artikel, die für die gewählte Übergabe buchbar sind. */
export function availableExtras(fulfilment: 'pickup' | 'delivery'): Extra[] {
  return extras.filter((extra) => extra.enabled && (!extra.pickupOnly || fulfilment === 'pickup'))
}

/** Bereinigt eine Liste von IDs: nur bekannte, freigeschaltete, zur Übergabe passende, ohne Doppelte. */
export function sanitizeExtras(ids: readonly string[] | undefined, fulfilment: 'pickup' | 'delivery'): string[] {
  if (!ids) return []
  const allowed = new Set(availableExtras(fulfilment).map((extra) => extra.id))
  const chosen = extras.map((extra) => extra.id).filter((id) => ids.includes(id) && allowed.has(id))
  // Die beiden Safety-Sets schließen sich aus: Set 2 enthält Set 1 schon.
  return chosen.includes('safety-set-2') ? chosen.filter((id) => id !== 'safety-set-1') : chosen
}
