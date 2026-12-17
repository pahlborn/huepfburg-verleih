import Link from 'next/link'
import type { Metadata } from 'next'
import { HandCoins, Package, Truck } from 'lucide-react'
import { LinkButton } from '@/components/common/link-button'
import { PageHero } from '@/components/common/page-hero'
import { castles, standardIncluded } from '@/lib/castles'
import { extraPrice, extras } from '@/lib/extras'
import { formatEuro } from '@/lib/format'
import { pricingConfig, zonePlaces } from '@/lib/pricing'
import { siteConfig } from '@/lib/site-config'

export const metadata: Metadata = {
  title: 'Preise und Liefergebiete',
  description: `Preise für Hüpfburgen und Lieferzonen im ${siteConfig.serviceArea.headline}: Selbstabholung als Standard, Lieferung mit Aufbau und Abbau gegen Kostenerstattung.`,
  alternates: { canonical: '/preise-und-liefergebiet' },
}

const cell = 'px-4 py-3 text-left align-top'
const headCell = `${cell} font-heading text-sm font-semibold tracking-wide text-muted-foreground uppercase`

export default function PricesPage() {
  return (
    <>
      <PageHero
        eyebrow="Transparent kalkuliert"
        title="Preise und Liefergebiete"
        intro="Hier finden Sie die Mietpreise, die Kaution je Hüpfburg und die Kosten für Lieferung und Zubehör."
      />

      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-12 sm:px-6">
        <section aria-labelledby="mietpreise" className="flex flex-col gap-4">
          <h2 id="mietpreise" className="text-3xl font-semibold">
            Mietpreise
          </h2>
          <p className="max-w-3xl leading-relaxed text-muted-foreground">
            Der Tagespreis gilt an jedem Wochentag. {siteConfig.pickup.previousDayNote}
          </p>
          <div
            className="overflow-x-auto rounded-3xl border bg-card"
            role="region"
            aria-label="Preistabelle, horizontal scrollbar"
            tabIndex={0}
          >
            <table className="w-full min-w-[46rem] border-collapse">
              <caption className="sr-only">Mietpreise je Hüpfburg in Euro</caption>
              <thead>
                <tr className="border-b bg-secondary/60">
                  <th scope="col" className={headCell}>
                    Hüpfburg
                  </th>
                  <th scope="col" className={headCell}>
                    Tagespreis
                  </th>
                  <th scope="col" className={headCell}>
                    Kaution
                  </th>
                </tr>
              </thead>
              <tbody>
                {castles.map((castle) => (
                  <tr key={castle.slug} className="border-b last:border-b-0">
                    <th scope="row" className={`${cell} font-heading font-semibold`}>
                      {castle.name}
                      <span className="block text-sm font-normal text-muted-foreground">{(castle.dimensionsMeters.length * castle.dimensionsMeters.width).toLocaleString('de-DE')} m² · mit Dach · bis {castle.maxPersons} Kinder</span>
                    </th>
                    <td className={cell}>{formatEuro(castle.pricing.daily)}</td>
                    <td className={cell}>{formatEuro(castle.pricing.deposit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small className="text-muted-foreground">Für private Feiern gilt ab dem zweiten Miettag ein Mehrtagesrabatt von 30 % auf Hüpfburg und Safety-Set. Vereine und Firmen zahlen an jedem Miettag den regulären Tagespreis.</small>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <HandCoins className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Die Kaution wird bei Übernahme fällig und nach ordnungsgemäßer Rückgabe zurückerstattet. Sie ist nicht Teil des
            Mietpreises und wird immer getrennt ausgewiesen.
          </p>
        </section>

        <section aria-labelledby="zubehoer" className="flex flex-col gap-4">
          <h2 id="zubehoer" className="text-3xl font-semibold">
            Zubehör
          </h2>
          <p className="max-w-3xl leading-relaxed text-muted-foreground">
            Die Grundausstattung ist im Mietpreis jeder Hüpfburg enthalten.
          </p>
          <div className="rounded-3xl bg-secondary/60 p-5 sm:p-6">
            <h3 className="text-xl font-semibold">Immer dabei – ohne Aufpreis</h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {standardIncluded.map((item) => <li key={item} className="flex items-center gap-2"><span aria-hidden="true">✓</span>{item}</li>)}
            </ul>
          </div>
          <h3 className="text-xl font-semibold">Safety-Sets und Zubehör</h3>
          <p className="max-w-3xl leading-relaxed">
            Auf geeignetem Rasen oder einer geeigneten Wiese können Sie die Burg allein oder mit Safety-Set 1 buchen.
            Für andere Untergründe, Hallen, eine ungeklärte Verankerung, Safety-Set 2 oder Schallschutz fragen Sie bitte
            unverbindlich an. Die Preise dienen dann zur Orientierung. Es erfolgt keine Zahlung und der Termin bleibt für andere frei buchbar.
          </p>
          <div className="overflow-x-auto rounded-3xl border bg-card">
            <table className="w-full border-collapse">
              <thead><tr className="bg-secondary/60">
                <th scope="col" className={headCell}>Ausstattung</th>
                <th scope="col" className={headCell}>Mini-Zirkus</th>
                <th scope="col" className={headCell}>Partyburg und Clown Standard</th>
              </tr></thead>
              <tbody>{extras.filter(extra => extra.enabled).map(extra =>
                <tr key={extra.id} className="border-t">
                  <th scope="row" className={cell}>{extra.name}<span className="block text-sm font-normal">{extra.description}</span></th>
                  {(['klein', 'groß'] as const).map(size => {
                    const daily = extraPrice(extra, size)
                    return <td key={size} className={cell}>
                      {formatEuro(daily)} {extra.dailyRental ? 'pro Tag' : 'pro Miete'}
                    </td>
                  })}
                </tr>)}</tbody>
            </table>
          </div>
          <small className="text-muted-foreground">Der Mehrtagesrabatt für private Feiern gilt für beide Safety-Sets.</small>
        </section>

        <section aria-labelledby="selbstabholung" className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-3xl bg-secondary/60 p-6 sm:p-8">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Package className="size-6" aria-hidden="true" />
            </span>
            <h2 id="selbstabholung" className="text-3xl font-semibold">
              Selbstabholung (Standard)
            </h2>
            <p className="leading-relaxed">
              Sie holen die Burg ab und bringen sie zurück. Das ist die günstigste Variante und ohne Lieferpauschale. Sie
              brauchen einen Kombi oder größeren Transporter und mindestens {siteConfig.rentalTerms.minPersonsForSetup}{' '}
              Personen für Auf- und Abbau. Den Platzbedarf im Fahrzeug nennen wir bei jeder Burg.
            </p>
            <p className="text-muted-foreground">{siteConfig.pickup.handoverNote}</p>
          </div>

          <div className="flex flex-col gap-3 rounded-3xl bg-secondary/60 p-6 sm:p-8">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Truck className="size-6" aria-hidden="true" />
            </span>
            <h2 className="text-3xl font-semibold">Lieferung mit Aufbau und Abbau</h2>
            <p className="leading-relaxed">
              Optional bringen wir die Burg zu Ihnen, bauen sie auf und holen sie nach Ihrer Feier wieder ab. Der Termin wird
              abgesprochen, die Kosten werden nach Zone erstattet. Die Pauschale gilt inklusive Aufbau und Abbau.
            </p>
            <p className="text-muted-foreground">Liefergebiet: {siteConfig.serviceArea.headline}.</p>
          </div>
        </section>

        <section aria-labelledby="zonen" className="flex flex-col gap-4">
          <h2 id="zonen" className="text-3xl font-semibold">
            Lieferzonen
          </h2>
          <p className="max-w-3xl leading-relaxed text-muted-foreground">
            Die Zonen richten sich nach der einfachen Fahrstrecke vom Standort in {siteConfig.address.city}. Auf der Seite jeder Burg
            geben Sie einfach Ihre Postleitzahl ein und sehen die Pauschale sofort.
          </p>
          <div className="overflow-x-auto rounded-3xl border bg-card" role="region" aria-label="Lieferzonen, horizontal scrollbar" tabIndex={0}>
            <table className="w-full min-w-[28rem] border-collapse">
              <caption className="sr-only">Lieferzonen mit Entfernung und Pauschale</caption>
              <thead>
                <tr className="border-b bg-secondary/60">
                  <th scope="col" className={headCell}>
                    Zone
                  </th>
                  <th scope="col" className={headCell}>
                    Entfernung
                  </th>
                  <th scope="col" className={headCell}>
                    Lieferpauschale
                  </th>
                </tr>
              </thead>
              <tbody>
                {pricingConfig.deliveryZones.map((zone) => (
                  <tr key={zone.id} className="border-b">
                    <th scope="row" className={`${cell} font-heading font-semibold`}>
                      {zone.label}<span className="block text-sm font-normal">{zonePlaces(zone)}</span>
                    </th>
                    <td className={cell}>bis {zone.maxKm} km</td>
                    <td className={cell}>{formatEuro(zone.fee)}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" className={`${cell} font-heading font-semibold`}>
                    Darüber
                  </th>
                  <td className={cell}>über {pricingConfig.deliveryZones.at(-1)?.maxKm} km</td>
                  <td className={cell}>{pricingConfig.beyondZonesLabel}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-sm text-muted-foreground">
            Entferntere Gebiete beliefern wir auf Anfrage. Für längere Mietzeiträume und weitere Fragen nutzen Sie gern unser <Link href="/kontakt#anfrage" className="underline">Kontaktformular</Link>.
          </p>
        </section>

        <section className="flex flex-col items-start gap-4 rounded-3xl bg-primary p-8 text-primary-foreground">
          <h2 className="text-3xl font-semibold text-balance">Ist Ihr Wunschtermin frei?</h2>
          <p className="max-w-2xl text-lg leading-relaxed">Wählen Sie eine Hüpfburg und tippen Sie im Kalender Ihren Wunschtag an.</p>
          <LinkButton href="/huepfburgen" variant="sun" size="lg">
            Verfügbarkeit prüfen
          </LinkButton>
        </section>
      </div>
    </>
  )
}
