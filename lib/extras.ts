import type { CastleSize } from '@/lib/castles'

export interface Extra {
  id: string
  name: string
  description: string
  dailyRental?: boolean
  price: number
  /** Abweichender Preis je Burggröße, hat Vorrang vor `price`. */
  priceBySize?: Partial<Record<CastleSize, number>>
  enabled: boolean
  /** Nur bei Selbstabholung buchbar (z. B. Anhänger). */
  pickupOnly?: boolean
}

export const extras: Extra[] = [
  {
    id: 'safety-set-1',
    dailyRental: true,
    name: 'Safety-Set 1',
    description:
      'Fallschutzmatten vor dem Einstieg, zwei Warnwesten für die Aufsicht und ein Windmesser. Empfehlen wir bei jeder Miete zur Sicherheit für die Kids, auch auf Rasen.',
    price: 68,
    priceBySize: { klein: 58, mittel: 68, groß: 68 },
    enabled: true,
  },
  {
    id: 'safety-set-2',
    dailyRental: true,
    name: 'Safety-Set 2 für harten Boden',
    description:
      'Alles aus Safety-Set 1 und dazu Wassersäcke zur Verankerung. Auf Pflaster, Beton, Asphalt und auf Hallenböden, auf denen keine Erdnägel halten, ist eine geeignete Verankerung mit Ballast unbedingt erforderlich.',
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
