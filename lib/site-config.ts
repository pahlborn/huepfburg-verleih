/**
 * ZENTRALE PLATZHALTER-KONFIGURATION
 *
 * Alle Firmen- und Kontaktdaten sowie die Mietbedingungs-Werte werden hier gepflegt.
 * Preise der einzelnen Hüpfburgen: lib/castles.ts
 * Liefer-Zonen, Feiertage, Folgetage: lib/pricing.ts
 *
 * Alles, was mit [eckigen Klammern] geschrieben ist, ist ein Platzhalter.
 */

export const siteConfig = {
  /** Geschäftsbezeichnung. Wird in Header, Footer, Titel, Impressum usw. verwendet. */
  name: 'Hüpfburg-Verleih Peter Ahlborn',
  /** Kurzform für enge Stellen (z. B. mobiler Header). */
  shortName: 'Hüpfburg-Verleih Ahlborn',
  /** Name unter dem Icon auf dem Home-Bildschirm (kurz halten, max. ca. 12 Zeichen). */
  homeScreenName: 'Hüpfburgen',
  /** Produktions-URL für Sitemap, Canonical und JSON-LD. */
  url: 'https://xn--hpfburg-verleih-ahlborn-cpc.de',
  tagline: 'Hüpfburgen mieten im Raum München, Dachau, Freising und Erding',
  description:
    'Hüpfburg mieten für Kindergeburtstag, Vereinsfest oder Firmenfeier: Verfügbarkeit und Preis sofort sehen, online buchen. Selbstabholung oder Lieferung im Raum München, Dachau, Freising und Erding.',

  serviceArea: {
    headline: 'Raum München, Dachau, Freising und Erding',
    /** Kurzform für den Header. */
    short: 'München · Dachau · Freising · Erding',
    regions: ['München', 'Landkreis Dachau', 'Landkreis Freising', 'Landkreis Erding'],
  },

  contact: {
    /** Freundlicher Hinweis, dass online gebucht wird. Telefon ist für Fragen da, nicht für Buchungen. */
    bookingNote:
      'Gebucht wird bequem online: Sie sehen freie Termine und den Preis sofort, und Ihr Termin ist mit der Buchung fest reserviert. Für Fragen sind wir gerne telefonisch oder per E-Mail für Sie da.',
    phone: '0000 000000',
    phoneHref: 'tel:+490000000000',
    email: 'info@hüpfburg-verleih-ahlborn.de',
    availability: 'Mo bis Fr 17:00 bis 20:00 Uhr, Sa 10:00 bis 14:00 Uhr [Platzhalter]',
  },

  address: {
    owner: 'Peter Ahlborn',
    street: 'Hochstr. 13E',
    postalCode: '85778',
    city: 'Haimhausen',
    region: 'Bayern',
    countryCode: 'DE',
  },

  legal: {
    vatId: 'Gemäß § 19 Abs. 1 UStG wird keine Umsatzsteuer berechnet und ausgewiesen (Kleinunternehmerregelung).',
    registerEntry: 'Kein Handelsregistereintrag (Einzelunternehmen). Gewerbeanmeldung: Gemeinde Haimhausen.',
    responsiblePerson: 'Peter Ahlborn',
    supervisoryAuthority: 'Bayerisches Landesamt für Datenschutzaufsicht (BayLDA), Promenade 18, 91522 Ansbach',
  },

  pickup: {
    previousDayNote: 'Nach Absprache können Sie die Hüpfburg schon am Vortag abholen. So können die Kinder am nächsten Morgen gleich loshüpfen.',
    /** Übernahme-/Rückgabezeiten bei Selbstabholung (Platzhalter). */
    handoverNote:
      'Übergabe und Rückgabe nach Terminabsprache an unserem Standort. Die genaue Adresse erhalten Sie mit der Buchungsbestätigung.',
  },

  /** Wunschzeit für Übergabe bzw. Lieferung im Buchungsformular. */
  timeSlots: [
    { value: 'vormittag', label: 'Vormittag (ca. 8:00 bis 12:00 Uhr)' },
    { value: 'mittag', label: 'Mittag (ca. 12:00 bis 15:00 Uhr)' },
    { value: 'nachmittag', label: 'Nachmittag (ca. 15:00 bis 18:00 Uhr)' },
    { value: 'vortag', label: 'Am Vortag (nach Absprache)' },
    { value: 'absprache', label: 'Nach telefonischer Absprache' },
  ],

  surfaces: [
    { value: 'rasen', label: 'Rasen / Wiese' },
    { value: 'hartflaeche', label: 'Hartfläche (Pflaster, Beton, Asphalt)' },
    { value: 'halle', label: 'Halle / Innenraum' },
    { value: 'unklar', label: 'Ich bin mir noch nicht sicher' },
    { value: 'sonstiges', label: 'Anderer Untergrund (bitte unten beschreiben)' },
  ],

  /** Werte, die in den Mietbedingungen und in der FAQ genannt werden. Alle Platzhalter. */
  rentalTerms: {
    windLimit: {
      beaufort: 5,
      kmh: 'ca. 29 bis 38 km/h',
    },
    /** Kostenlose Umbuchung/Stornierung bei schlechtem Wetter bis X Stunden vor Mietbeginn. */
    weatherChangeHoursBefore: 24,
    lateWeatherPercent: 50,
    cancellationDelivery: 'Bei einer kostenpflichtigen Absage mit gebuchter Lieferung berechnen wir zusätzlich nur den bereits entstandenen Aufwand für Vorbereitung, Fahrt, Auf- oder Abbau. Wir schlüsseln ihn auf. Der Betrag ist auf den vereinbarten Lieferpreis begrenzt. Bereits in der Stornopauschale enthaltener Aufwand wird nicht nochmals berechnet.',
    cancellationEvidence: 'Sie können nachweisen, dass uns kein Schaden oder ein wesentlich geringerer Schaden als die Pauschale entstanden ist.',
    /** Hitze zählt wie schlechtes Wetter ab dieser Temperatur laut Vorhersage (Platzhalter, hüpfburg.de nutzt 32 °C). */
    heatLimitCelsius: 32,
    /** Einmalige kostenlose Umbuchung ohne Wettergrund (Platzhalter). */
    freeRebooking: { times: 1, withinDays: 90, requestDaysBefore: 7 },
    /** Kurzer Hinweis für Startseite, Karten und Buchung (mit Sternchen auf die Fußnote). */
    weatherBadge: 'Kostenlos stornieren bei schlechtem Wetter',
    maxSlopeDegrees: 5,
    /**
     * Zeiten für die FAQ. Erfahrungswerte anderer Verleiher und Herstellerangabe (Clown: Aufbau ca. 10 Min.).
     * Nach dem ersten eigenen Aufbau mit echten Werten ersetzen.
     */
    handlingTimes: {
      setupTotal: 'ca. 15 bis 30 Minuten',
      inflate: 'ca. 1 bis 5 Minuten',
      deflate: 'ca. 5 Minuten',
      fold: 'ca. 15 bis 25 Minuten',
    },
    /** Abhol- und Rückgabezeiten (Platzhalter). */
    handoverTimes: {
      dayPickupFrom: '[Platzhalter: 9:00 Uhr]',
      dayReturnBy: '[Platzhalter: 10:00 Uhr am Folgetag]',
      weekendPickup: '[Platzhalter: Freitag ab 15:00 Uhr]',
      weekendReturn: '[Platzhalter: Montag bis 10:00 Uhr]',
    },
    accessWidthMeters: 1.5,
    cleaningFee: 40,
    /** Pauschale je angefangenem Tag bei verspäteter Rückgabe ohne Absprache (Platzhalter). */
    lateReturnFeePerDay: 50,
    /** Höchste empfohlene Länge des Verlängerungskabels in Metern (Platzhalter). */
    maxCableMeters: 25,
    /** Mindestzahl Personen für Auf- und Abbau bei Selbstabholung. */
    minPersonsForSetup: 2,
    /** Bei Lieferung: so viele Helfer stellt der Mieter zum Tragen vom Fahrzeug zum Aufstellort. */
    deliveryHelpers: 1,
    /** Stornostaffel bei Stornierung durch den Mieter (außer Schlechtwetter). */
    cancellationTiers: [
      { daysBefore: 14, label: 'Mindestens 14 Tage vor Übergabe', percent: 0 },
      { daysBefore: 3, label: 'Weniger als 14 Tage, mindestens 3 Tage vor Übergabe', percent: 50 },
      { daysBefore: 0, label: 'Weniger als 3 Tage vor Übergabe', percent: 70 },
    ],
  },

  /**
   * Vertrauenspunkte. `confirmed: false` bedeutet: Aussage ist NICHT geprüft und wird auf der Seite
   * sichtbar als Platzhalter markiert. Erst auf `true` setzen, wenn sie belegt ist.
   */
  trustPoints: [
    {
      id: 'norm',
      icon: 'shield-check',
      title: 'Geprüft nach DIN EN 14960',
      text: 'Typenschild, CE-Kennzeichen und jährliche Prüfung durch eine unabhängige Prüfstelle, mit Nachweis auf Anfrage.',
      confirmed: false,
    },
    {
      id: 'insurance',
      icon: 'umbrella',
      title: 'Versicherungsschutz',
      text: 'Betriebshaftpflicht für den Verleih. Details zum Umfang folgen.',
      confirmed: false,
    },
    {
      id: 'clean',
      icon: 'sparkles',
      title: 'Saubere Burgen',
      text: 'Jede Burg wird nach der Miete gereinigt und vor dem nächsten Einsatz kontrolliert.',
      confirmed: false,
    },
    {
      id: 'instruction',
      icon: 'hand-helping',
      title: 'Persönliche Einweisung',
      text: 'Bei jeder Übergabe erklären wir Aufbau, Verankerung, sicheren Betrieb und Abbau.',
      confirmed: true,
    },
  ],
} as const

export type SiteConfig = typeof siteConfig

export const fullAddress = `${siteConfig.address.street}, ${siteConfig.address.postalCode} ${siteConfig.address.city}`

export const navigation = [
  { href: '/huepfburgen', label: 'Hüpfburgen' },
  { href: '/preise-und-liefergebiet', label: 'Preise und Liefergebiete' },
  { href: '/faq', label: 'FAQ' },
  { href: '/kontakt', label: 'Kontakt' },
] as const

export const footerLinks = {
  service: [
    { href: '/huepfburgen', label: 'Alle Hüpfburgen' },
    { href: '/preise-und-liefergebiet', label: 'Preise und Liefergebiete' },
    { href: '/faq', label: 'Häufige Fragen' },
    { href: '/kontakt', label: 'Kontakt' },
  ],
  legal: [
    { href: '/mietbedingungen', label: 'Mietbedingungen' },
    { href: '/datenschutz', label: 'Datenschutz' },
    { href: '/impressum', label: 'Impressum' },
  ],
} as const
