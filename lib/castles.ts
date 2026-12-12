/**
 * HÜPFBURGEN PFLEGEN
 *
 * Jede Burg ist ein Eintrag in `castles`.
 * - Preise (in Euro) stehen pro Burg unter `pricing`.
 * - Fotos liegen unter /public/castles/<slug>/ und werden unter `images` eingetragen.
 *   Solange `images` leer ist, werden Bildplatzhalter angezeigt.
 * - Angaben, die der Händler nicht nennt, stehen auf `null` und erscheinen als "Angabe folgt".
 *   Nach dem Kauf aus Bedienungsanleitung und Prüfbuch ergänzen.
 */

export type CastleSize = 'klein' | 'mittel' | 'groß'

export interface CastleImage {
  src: string
  alt: string
  /** Bildnachweis, wird als kleine Zeile im Bild angezeigt, z. B. "Bild: Hersteller". */
  credit?: string
}

export interface Castle {
  slug: string
  name: string
  size: CastleSize
  /** Solange true, wird die Burg sichtbar als Platzhalter gekennzeichnet. */
  isPlaceholder: boolean
  teaser: string
  description: string
  highlights: string[]
  dimensionsMeters: { length: number; width: number; height: number }
  /** Altersempfehlung laut Bedienungsanleitung, null solange unbekannt. */
  ageRange: string | null
  /** Für wie viele Kinder gleichzeitig die Burg gedacht ist (laut Hersteller), null solange unbekannt. */
  maxPersons: number | null
  /** Benötigte Stellfläche inklusive Sicherheitsabstand. */
  spaceRequired: string
  power: string
  /** Gewicht der Burg inkl. Tasche (für Transport bei Selbstabholung). */
  weightKg: number
  /** Packmaß der zusammengerollten Burg. */
  packSize: string
  /** Platzbedarf im Fahrzeug bei Selbstabholung. */
  loadingNote?: string
  transport: string
  setupTime: string
  material: string
  /** Sicherheitsnorm und Nachweis. */
  safety: string
  /** Was der Kunde bei der Übergabe bekommt. */
  included: string[]
  pricing: {
    daily: number
    /** Euro Kaution, bei Übernahme fällig, getrennt vom Mietpreis. */
    deposit: number
  }
  images: CastleImage[]
}

/** Was bei jeder Miete dabei ist, unabhängig von der Burg. */
export const standardIncluded = [
  'Gebläse mit 230-V-Stecker',
  'Erdnägel',
  'Unterlegplane',
  'Transporttasche',
  'Bedienungsanleitung',
  'Persönliche Einweisung in Auf- und Abbau sowie den sicheren Betrieb',
]

// ÜBERGANGSLÖSUNG bis zur Veröffentlichung: Herstellerbilder mit Bildnachweis.
// Vor dem Livegang durch eigene Fotos ersetzen oder eine schriftliche Freigabe des Herstellers einholen.
const jb = 'Bild: JB Inflatables'

export const castles: Castle[] = [
  {
    // Quelle: huepfburgenwelt.de, "Hüpfburg Mini Zirkus mit Dach" (JB Inflatables), Stand 15.10.2026.
    slug: 'mini-zirkus',
    name: 'Mini-Zirkus',
    size: 'klein',
    isPlaceholder: false,
    teaser: 'Die kleine Zirkusburg mit Dach für die Jüngsten und kleine Gärten.',
    description:
      'Clowns, Zirkuszelt und leuchtendes Orange: Der Mini-Zirkus ist unsere kleinste Burg. Er passt in fast jeden Garten und ist ideal für Geburtstage mit wenigen, jüngeren Kindern. Das Dach spendet Schatten, der flache Einstieg macht das Hineinklettern leicht.',
    highlights: ['Passt in fast jeden Garten', 'Mit Dach als Sonnenschutz', 'Passt in den Kombi', 'Aufbau in ca. 10 Minuten'],
    // Händler: "4 x 3,1 x 2,8 m", Achsen nicht beschriftet.
    dimensionsMeters: { length: 4, width: 3.1, height: 2.8 },
    ageRange: null,
    maxPersons: 4,
    spaceRequired: 'Burg 4 × 3,1 m\nDazu rundum mind. 1,8 m frei und vor dem Eingang mind. 3,5 m (Vorgabe nach EN 14960)',
    power: '230 V, 1 Gebläse (1,1 kW)',
    weightKg: 69,
    packSize: 'ca. 70 × 90 cm',
    transport: 'Packmaß ca. 70 × 90 cm, 69 kg: passt in einen Kombi, zwei Personen zum Tragen',
    setupTime: 'ca. 10 Minuten',
    material: 'PVC-Plane mit 9×9-Gewebe, mehrfach vernäht und verstärkt',
    safety: 'nach EN 14960 (NEN-EN 14960 laut Hersteller), jährliche Prüfung durch unabhängige Prüfstelle',
    included: standardIncluded,
    pricing: { daily: 169, deposit: 100 },
    images: [
      { src: '/castles/mini-zirkus/1.jpg', alt: 'Orange-gelbe Mini-Hüpfburg mit Dach und Clown-Motiven an den Seiten', credit: jb },
      { src: '/castles/mini-zirkus/2.jpg', alt: 'Mini-Zirkus aufgebaut auf einem Platz, Ansicht schräg von vorn', credit: jb },
      { src: '/castles/mini-zirkus/3.jpg', alt: 'Mini-Zirkus von der anderen Seite mit Einstiegsstufe', credit: jb },
      { src: '/castles/mini-zirkus/4.jpg', alt: 'Nahaufnahme des gemalten Clowns mit Zylinder und Fliege', credit: jb },
      { src: '/castles/mini-zirkus/5.jpg', alt: 'Blick ins Innere auf die Rückwand mit Zirkus-Schriftzug und Clown auf dem Hochrad', credit: jb },
    ],
  },
  {
    // Quelle: huepfburgenwelt.de, "Hüpfburg Party Standard" (JB Inflatables), Stand 15.10.2026.
    slug: 'partyburg',
    name: 'Partyburg',
    size: 'groß',
    isPlaceholder: false,
    teaser: 'Bunte Burg mit großer 3D-Partyfigur auf dem Dach, für bis zu 10 Kinder.',
    description:
      'Auf dem Dach sitzt eine große Partyfigur mit Hütchen und Luftballons, innen geht es kunterbunt mit „Happy Party“ zu. Die Partyburg ist unsere Allrounderin für Kindergeburtstage und Gartenfeste: genug Platz für eine ganze Geburtstagsrunde und trotzdem in einem Kombi zu transportieren.',
    highlights: ['Bis zu 10 Kinder gleichzeitig', 'Mit Dach und 3D-Figur', 'Aufbau in ca. 10 Minuten', 'Prüfzertifikat nach EN 14960'],
    // Händler: "5,2 x 4 x 5,5 m", Achsen nicht beschriftet. Höhe inklusive Figur.
    dimensionsMeters: { length: 5.2, width: 4, height: 5.5 },
    ageRange: null,
    maxPersons: 10,
    spaceRequired: 'Burg 5,2 × 4 m\nDazu rundum mind. 1,8 m frei und vor dem Eingang mind. 3,5 m (Vorgabe nach EN 14960)',
    power: '230 V, 1 Gebläse (1,1 kW)',
    weightKg: 100,
    packSize: 'ca. 70 × 100 cm',
    transport: 'Packmaß ca. 70 × 100 cm, 100 kg: Kombi oder Transporter, zwei Personen zum Tragen',
    setupTime: 'ca. 10 Minuten',
    material: 'PVC-Plane mit 9×9-Gewebe, mehrfach vernäht und verstärkt',
    safety: 'nach EN 14960, mit Zertifikat einer Prüfstelle, jährliche Prüfung durch unabhängige Prüfstelle',
    included: standardIncluded,
    pricing: { daily: 199, deposit: 200 },
    images: [
      { src: '/castles/partyburg/1.jpg', alt: 'Bunte Hüpfburg mit Dach und großer Partyfigur mit Hütchen obenauf', credit: jb },
      { src: '/castles/partyburg/2.jpg', alt: 'Partyburg aufgebaut im Freien, Ansicht schräg von vorn', credit: jb },
      { src: '/castles/partyburg/3.jpg', alt: 'Partyburg von der Seite vor einem Gebäude', credit: jb },
      { src: '/castles/partyburg/4.jpg', alt: 'Nahaufnahme der Partyfigur mit Luftballons auf dem Dach', credit: jb },
      { src: '/castles/partyburg/5.jpg', alt: 'Blick ins Innere: bunte Sprungfläche und Rückwand mit Happy-Party-Schriftzug', credit: jb },
      { src: '/castles/partyburg/6.jpg', alt: 'Nahaufnahme des Happy-Party-Schriftzugs an der Innenwand', credit: jb },
      { src: '/castles/partyburg/7.jpg', alt: 'Nahaufnahme eines gemalten Gesichts an einer Säule', credit: jb },
    ],
  },
  {
    // Quelle: JB Inflatables, Artikel 01.020.034.001, https://www.huepfburgenwelt.de/p/huepfburg-klatschender-clown-standard (04.12.2026).
    slug: 'clown-standard',
    name: 'Clown Standard',
    size: 'groß',
    isPlaceholder: false,
    teaser: 'Farbenfrohe Hüpfburg mit klatschendem 3D-Clown auf dem Dach, für bis zu 10 Personen.',
    description:
      'Ein großer klatschender Clown mit blauem Zylinder begrüßt die Gäste auf dem Dach. Innen sorgen die leuchtenden Farben und die Zirkusmotive für Feststimmung. Die Burg ist für Kindergeburtstage, Vereins- und Gartenfeste geeignet.',
    highlights: ['Bis zu 10 Personen laut Hersteller', 'Mit Dach und 3D-Clown', 'Aufbau in ca. 10 Minuten', 'Herstellerzertifikat nach NEN-EN 14960'],
    dimensionsMeters: { length: 5.2, width: 4, height: 5.2 },
    ageRange: null,
    maxPersons: 10,
    spaceRequired: 'Burg 5,2 × 4 m\nBenötigte Sicherheitsabstände werden anhand der Bedienungsanleitung ergänzt.',
    power: '230 V, 1 Gebläse (1,1 kW)',
    weightKg: 95,
    loadingNote: 'Eine Transporthilfe erleichtert Ihnen das Verladen.',
    packSize: 'ca. 70 × 100 cm',
    transport: 'Packmaß ca. 70 × 100 cm, 95 kg. Geeignetes Fahrzeug und Transporthilfe einplanen.',
    setupTime: 'ca. 10 Minuten',
    material: 'PVC-Plane mit 9×9-Gewebe, mehrfach vernäht und verstärkt',
    safety: 'Herstellerangabe: Zertifikat einer Prüfstelle nach NEN-EN 14960. Nachweis für das konkrete Mietgerät vor Freigabe prüfen.',
    included: standardIncluded,
    pricing: { daily: 209, deposit: 200 },
    images: [
      { src: '/castles/clown-standard/1.jpg', alt: 'Klatschender Clown Standard, Dreiviertelansicht', credit: jb },
      { src: '/castles/clown-standard/2.jpg', alt: 'Vorderansicht mit Eingangsbereich', credit: jb },
      { src: '/castles/clown-standard/3.jpg', alt: 'Innenansicht mit farbiger Sprungfläche', credit: jb },
      { src: '/castles/clown-standard/4.jpg', alt: 'Detail des 3D-Clowns auf dem Dach', credit: jb },
      { src: '/castles/clown-standard/5.jpg', alt: 'Zirkusmotiv mit Kind und Tieren', credit: jb },
      { src: '/castles/clown-standard/6.jpg', alt: 'Zirkusmotiv mit Clown und Schirm', credit: jb },
      { src: '/castles/clown-standard/7.jpg', alt: 'Zirkusmotiv mit winkendem Clown', credit: jb },
      { src: '/castles/clown-standard/8.jpg', alt: 'Detail des sitzenden Clowns', credit: jb },
    ],
  },
]

export function getCastle(slug: string): Castle | undefined {
  return castles.find((castle) => castle.slug === slug)
}

export function getLowestPrice(castle: Castle): number {
  return castle.pricing.daily
}

export function formatDimensions(castle: Castle): string {
  const { length, width, height } = castle.dimensionsMeters
  const format = (value: number) => String(value).replace('.', ',')
  return `${format(length)} × ${format(width)} × ${format(height)} m (L × B × H)`
}
