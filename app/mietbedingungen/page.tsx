import type { Metadata } from 'next'
import { DraftNotice } from '@/components/common/draft-notice'
import { PageHero } from '@/components/common/page-hero'
import { LegalSection, Placeholder } from '@/components/legal/legal-section'
import { extras } from '@/lib/extras'
import { formatEuro } from '@/lib/format'
import { pricingConfig } from '@/lib/pricing'
import { siteConfig } from '@/lib/site-config'

export const metadata: Metadata = {
  title: 'Mietbedingungen',
  description: 'Mietbedingungen für Hüpfburgen: Aufsicht, Wetter, Aufstellort, Strom, Abholung, Zubehör, Zahlungsbedingungen, Rückgabe, Kaution, Stornierung und Haftung.',
  alternates: { canonical: '/mietbedingungen' },
}

const terms = siteConfig.rentalTerms

const tableOfContents = [
  { id: 'geltung', title: 'Geltungsbereich und Vertrag' },
  { id: 'zahlungsbedingungen', title: 'Zahlungsbedingungen' },
  { id: 'nutzung', title: 'Nutzung und Aufsicht' },
  { id: 'verhalten', title: 'Verhaltensregeln auf der Burg' },
  { id: 'wetter', title: 'Wetter' },
  { id: 'aufstellort', title: 'Aufstellort' },
  { id: 'strom', title: 'Strom' },
  { id: 'aufbau', title: 'Aufbau, Abbau und Lieferung' },
  { id: 'abholung', title: 'Abholung und Übernahme' },
  { id: 'zubehoer', title: 'Zubehör' },
  { id: 'rueckgabe', title: 'Rückgabe und Reinigung' },
  { id: 'kaution', title: 'Kaution' },
  { id: 'stornierung', title: 'Stornierung und Umbuchung' },
  { id: 'haftung', title: 'Haftung' },
  { id: 'widerruf', title: 'Widerrufsrecht' },
  { id: 'schluss', title: 'Schlussbestimmungen' },
] as const

export default function RentalTermsPage() {
  return (
    <>
      <PageHero
        eyebrow="Rechtliches"
        title="Mietbedingungen"
        intro="Die wichtigsten Regeln für eine sichere und entspannte Feier. Gelb markierte Werte sind Platzhalter."
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <DraftNotice>Alle Regelungen und Werte sind typische Branchenbeispiele und müssen angepasst werden.</DraftNotice>

        <div className="mt-10 grid gap-10 lg:grid-cols-[16rem_1fr]">
          <nav aria-labelledby="inhalt-titel" className="lg:sticky lg:top-24 lg:self-start">
            <h2 id="inhalt-titel" className="font-heading text-lg font-semibold">
              Inhalt
            </h2>
            <ol className="mt-3 flex list-decimal flex-col gap-1.5 rounded-2xl bg-secondary/60 py-4 pr-4 pl-9 marker:font-semibold marker:text-primary">
              {tableOfContents.map((entry) => (
                <li key={entry.id}>
                  <a href={`#${entry.id}`} className="underline-offset-4 hover:text-primary hover:underline">
                    {entry.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="flex flex-col gap-12">
            <LegalSection id="geltung" title="Geltungsbereich und Vertrag">
              <p>
                Diese Bedingungen gelten für die Vermietung von Hüpfburgen und Zubehör durch {siteConfig.name} (
                {siteConfig.address.owner}). Der Mietvertrag kommt mit der Buchung über den Button
                &bdquo;Zahlungspflichtig buchen&ldquo; und unserer Bestätigung zustande. Maßgeblich sind die Angaben zu Burg,
                Termin, Übergabeart, Zubehör und Preis in der Buchungszusammenfassung.
              </p>
              <p>
                Gebucht wird online über diese Website. So sehen Sie freie Termine und den Preis sofort, und Ihr Termin ist
                mit der Buchung fest reserviert. Für Fragen vor oder nach der Buchung sind wir gerne telefonisch oder per
                E-Mail erreichbar.
              </p>
              <p>
                Der Mietpreis, die Lieferpauschale und die Kaution werden getrennt ausgewiesen. Alle Preise sind
                Endpreise. Gemäß § 19 Abs. 1 UStG wird keine Umsatzsteuer berechnet und ausgewiesen (Kleinunternehmerregelung).
              </p>
            </LegalSection>

            <LegalSection id="zahlungsbedingungen" title="Zahlungsbedingungen">
              <p>
                <strong>So bezahlen Sie derzeit.</strong> Eine Anfrage ist kostenlos. Bei der Onlinebuchung zahlen Sie
                den angezeigten Mietpreis einschließlich gewählter Extras und gegebenenfalls der Lieferung.
                Die <a className="underline" href="#kaution">Kaution</a> zahlen Sie bei der Übergabe separat.
              </p>
              <details className="rounded-2xl bg-secondary/60 p-4">
                <summary className="cursor-pointer font-semibold">
                  Geplant für künftige Buchungen · Zahlung bei Übergabe
                </summary>
                <div className="mt-3 space-y-3">
                  <p>
                    Dieser Ablauf ist noch nicht verfügbar. Bei der Buchung erlauben Sie uns über Mollie, Ihre Karte
                    ausschließlich für die vereinbarte Miete einschließlich Extras und Lieferung sowie die Kaution
                    bei der Übergabe zu belasten (Mandat). Diese Erlaubnis benötigen wir auch bei geplanter Barzahlung.
                    Die Einrichtung kostet 0 € und bezahlt noch keine Miete. Sie erhalten eine Buchungsbestätigung,
                    sobald wir Ihre Buchung annehmen.
                  </p>
                  <p>
                    Vor dem Termin prüfen wir die Erlaubnis ohne Abbuchung. Sie können sie widerrufen.
                    Ihre Buchung bleibt bestehen. Bei Bedarf können Sie das Mandat erneuern oder bar zahlen.
                  </p>
                  <p>
                    Bei Abholung oder Lieferung zahlen Sie Miete und Kaution zusammen. Wir weisen beide Beträge
                    getrennt aus. Sie wählen zwischen Barzahlung gegen Quittung und der hinterlegten Karte.
                    Nach vollständiger Zahlung beenden wir das Mandat.
                  </p>
                  <p>
                    <strong>Wann erhalten Sie eine Rechnung?</strong> Wenn bei Stornierung oder Nichtabholung Kosten
                    anfallen, senden wir Ihnen eine Rechnung mit einem neuen Zahlungslink von Mollie. Das gilt auch für
                    offene Beträge nach einem Widerruf oder bei ungültigem Mandat und für berechtigte Nachforderungen,
                    etwa für Schäden oder zusätzliche Reinigung nach Abzug der Kaution.
                    Sie bestätigen die Zahlung selbst über den Link. Für diese Beträge nutzen wir das Mandat nicht.
                  </p>
                </div>
              </details>
              <p>
                <strong>Nach der Rückgabe</strong> rechnen wir die Kaution ab. Übersteigt ein von Ihnen zu
                ersetzender Schaden die Kaution, stellen wir Ihnen nur die Differenz in Rechnung.
              </p>
            </LegalSection>

            <LegalSection id="nutzung" title="Nutzung und Aufsicht">
              <ul>
                <li>Die Hüpfburg darf nur unter ständiger Aufsicht einer volljährigen, nüchternen Person genutzt werden.</li>
                <li>Eltern und Aufsichtspersonen haften für ihre Kinder. Das Betreten und Benutzen erfolgt auf eigene Gefahr.</li>
                <li>
                  Alters- und Größenvorgaben sowie die maximale Personenzahl der jeweiligen Burg sind einzuhalten. Sie stehen
                  bei jeder Burg und in der Buchungsbestätigung.
                </li>
                <li>Erwachsene dürfen die Burg nicht betreten, und die Burg darf nicht überlastet werden.</li>
              </ul>
              <p>
                Alle Burgen sind nach EN 14960 gefertigt und tragen ein Typenschild (Hersteller, Seriennummer, maximale
                Nutzerzahl, Altersangabe) sowie das CE-Kennzeichen. Zusätzlich lassen wir jede Burg einmal jährlich von einer
                unabhängigen Prüfstelle nach EN 14960 prüfen.
              </p>
            </LegalSection>

            <LegalSection id="verhalten" title="Verhaltensregeln auf der Burg">
              <p>Vor dem Betreten sind abzulegen:</p>
              <ul>
                <li>Schuhe und Brillen</li>
                <li>spitze oder harte Gegenstände (z. B. Schlüssel, Haarspangen)</li>
                <li>Schmuck und Gürtel</li>
              </ul>
              <p>Außerdem gilt:</p>
              <ul>
                <li>Kein Essen, Trinken oder Kaugummi auf der Burg.</li>
                <li>Keine Pyrotechnik, kein offenes Feuer und keine Wunderkerzen in der Nähe.</li>
                <li>Kein Spritzwasser auf Gebläse, Kabel und Steckdosen.</li>
                <li>Nicht an den Wänden hochklettern oder daran hängen und keine Tiere auf die Burg lassen.</li>
              </ul>
            </LegalSection>

            <LegalSection id="wetter" title="Wetter">
              <p>
                Die Burg darf nicht bei Regen, Gewitter oder ab Windstärke {terms.windLimit.beaufort} (
                <Placeholder>{terms.windLimit.kmh}</Placeholder>) betrieben werden. Dann ist das Gebläse sofort abzuschalten
                und die Burg zu entleeren. Bei Gewitter verlassen alle Personen die Burg und den Aufstellort.
              </p>
              <p>
                Als schlechtes Wetter gelten Regen, Gewitter, Wind ab Stärke {terms.windLimit.beaufort} sowie große Hitze über{' '}
                <Placeholder>{terms.heatLimitCelsius} °C</Placeholder> laut Wettervorhersage für den Aufstellort. Bei großer
                Hitze wird die Plane schnell heiß, dann sind Schatten und regelmäßige Pausen wichtig.
              </p>
              <p>
                Bei einer Wetterabsage gelten die Fristen und Kosten im Abschnitt <a href="#stornierung" className="underline">Stornierung und Umbuchung</a>.
              </p>
            </LegalSection>

            <LegalSection id="aufstellort" title="Aufstellort">
              <ul>
                <li>Ebener, sauberer und möglichst steinfreier Untergrund, Rasen oder Hartfläche.</li>
                <li>Eine Unterlegplane ist zu verwenden. Auf Hartflächen schützt sie Burg und Boden.</li>
                <li>
                  Gefälle höchstens ca. <Placeholder>{terms.maxSlopeDegrees} Grad</Placeholder>.
                </li>
                <li>Die Burg ist nach Anleitung zu verankern. Die Art der Verankerung hängt vom Untergrund ab.</li>
                <li>
                  Rundum mindestens 1,8 m frei zu Wänden, Zäunen, Bäumen, Fahrzeugen und anderen Hindernissen, vor dem
                  Eingang mindestens 3,5 m (Vorgabe nach EN 14960). Den genauen Platzbedarf je Burg finden Sie bei jeder
                  Burg.
                </li>
                <li>
                  Ebenerdiger Zugang zum Aufstellort mit ca. <Placeholder>{terms.accessWidthMeters} m</Placeholder> Breite.
                </li>
              </ul>
              <p>Bitte geben Sie bei der Buchung den Untergrund an, damit wir Sie bei Bedarf beraten können.</p>
            </LegalSection>

            <LegalSection id="strom" title="Strom">
              <p>
                Der Mieter stellt den Strom: eine 230-V-Haushaltssteckdose in Reichweite des Gebläses. Das Gebläse muss während
                der gesamten Nutzung durchgehend laufen, sonst fällt die Burg zusammen. Bitte prüfen Sie vorab, dass die
                Steckdose abgesichert ist und kein weiteres Großgerät am selben Stromkreis hängt.
              </p>
              <ul>
                <li>
                  Verlängerungskabel nur für draußen geeignet und höchstens ca.{' '}
                  <Placeholder>{terms.maxCableMeters} m</Placeholder> lang. Ein längeres Kabel liefert oft zu wenig Strom.
                </li>
                <li>Eine Kabeltrommel ist immer vollständig abzurollen, sonst kann sie heiß werden.</li>
                <li>Kabel so verlegen, dass niemand darüber stolpert, und Stecker vor Nässe schützen.</li>
              </ul>
            </LegalSection>

            <LegalSection id="aufbau" title="Aufbau, Abbau und Lieferung">
              <p>
                <strong>Selbstabholung (Standard):</strong> Auf- und Abbau erfolgen durch den Mieter nach Anleitung, mit
                mindestens <Placeholder>{terms.minPersonsForSetup} Personen</Placeholder>. Nötig ist ein Kombi oder größerer
                Transporter. Den Platzbedarf im Fahrzeug nennen wir bei jeder Burg.
              </p>
              <p>
                <strong>Lieferung mit Aufbau und Abbau (optional):</strong> Der Vermieter liefert, baut auf und holt nach
                Terminabsprache wieder ab. Der Mieter stellt dabei{' '}
                <Placeholder>{terms.deliveryHelpers === 1 ? 'eine erwachsene Person' : `${terms.deliveryHelpers} erwachsene Personen`}</Placeholder>,
                die beim Tragen vom Fahrzeug zum Aufstellort und zurück hilft. Die Lieferpauschale ist eine Kostenerstattung nach Zone:
              </p>
              <ul>
                {pricingConfig.deliveryZones.map((zone) => (
                  <li key={zone.id}>
                    {zone.label} (bis {zone.maxKm} km): <Placeholder>{formatEuro(zone.fee)}</Placeholder>
                  </li>
                ))}
                <li>Darüber: {pricingConfig.beyondZonesLabel}</li>
              </ul>
              <p>Der Mieter sorgt dafür, dass der Aufstellort zum vereinbarten Zeitpunkt frei und zugänglich ist.</p>
            </LegalSection>

            <LegalSection id="abholung" title="Abholung und Übernahme">
              <ul>
                <li>Bitte bringen Sie zur Abholung Ihren Personalausweis und die Buchungsbestätigung mit.</li>
                <li>
                  Holt jemand anderes die Burg ab, braucht er eine kurze Vollmacht des Mieters, ein Foto von dessen Ausweis und
                  die Buchungsbestätigung. Mieter und Vertragspartner bleibt die Person, die gebucht hat.
                </li>
                <li>
                  Das Fahrzeug sollte leer sein: Kindersitze, Kisten und Gepäck vorher ausräumen. Das Packmaß und das Gewicht
                  stehen bei jeder Burg.
                </li>
                <li>Bei der Übernahme erklären wir Aufbau, Verankerung und Abbau. Eine Anleitung liegt bei.</li>
              </ul>
            </LegalSection>

            <LegalSection id="zubehoer" title="Zubehör">
              <p>
                Zu jeder Burg gehören Gebläse, Erdnägel, Unterlegplane und Anleitung. Weiteres Zubehör können Sie beim Buchen
                dazunehmen.
              </p>
              <ul>
                {extras
                  .filter((extra) => extra.enabled)
                  .map((extra) => (
                    <li key={extra.id}>
                      {extra.name}
                    </li>
                  ))}
              </ul>
              <p>Für das Zubehör gelten dieselben Regeln zu Nutzung, Rückgabe und Haftung wie für die Burg.</p>
            </LegalSection>

            <LegalSection id="rueckgabe" title="Rückgabe und Reinigung">
              <p>
                Die Burg ist trocken und sauber zurückzugeben. Bei starker Verschmutzung oder Nässe berechnen wir eine
                Reinigungspauschale von <Placeholder>{formatEuro(terms.cleaningFee)}</Placeholder>. Bei Schimmel durch
                feucht verpackte Rückgabe berechnen wir die Ersatzkosten.
              </p>
              <p>
                Bitte geben Sie die Burg zur vereinbarten Zeit zurück. Wird sie ohne Absprache später zurückgebracht, berechnen
                wir je angefangenem Tag <Placeholder>{formatEuro(terms.lateReturnFeePerDay)}</Placeholder>, weil die Burg
                dann oft schon für den nächsten Kunden eingeplant ist.
              </p>
              <p>
                Schäden melden Sie bitte sofort, am besten mit einem Foto per Nachricht oder E-Mail, und spätestens bei der
                Rückgabe. Empfehlung: Machen Sie bei Übernahme und Rückgabe kurze Fotos oder ein Video vom Zustand der Burg.
                Das schützt beide Seiten.
              </p>
            </LegalSection>

            <LegalSection id="kaution" title="Kaution">
              <p>
                Die Kaution ist bei Übernahme fällig, in bar oder per Überweisung (Höhe je Burg, z. B.{' '}
                <Placeholder>100 Euro</Placeholder>). Sie wird nach ordnungsgemäßer Rückgabe erstattet. Berechtigte Forderungen
                wie Reinigung oder Schäden können mit der Kaution verrechnet werden.
              </p>
            </LegalSection>

            <LegalSection id="stornierung" title="Stornierung und Umbuchung">
              <p>Antworten Sie zur Stornierung auf Ihre Buchungsbestätigung und nennen Sie Buchungsnummer und Miettermin. Maßgeblich ist der Eingang Ihrer Nachricht vor der bestätigten Abhol- oder Lieferzeit. Wir bestätigen die Stornierung per E-Mail.</p>
              <h3 id="wetterabsage" className="scroll-mt-24">Absage wegen angekündigten Schlechtwetters am Aufstellort</h3>
              <p>Geht Ihre Absage mindestens {terms.weatherChangeHoursBefore} Stunden vor der Übergabe ein, können Sie die gesamte Buchung einschließlich Lieferung mit Auf- und Abbau kostenlos stornieren oder umbuchen. Bei einer späteren Wetterabsage vor Übergabe beträgt die Pauschale {terms.lateWeatherPercent} %.</p>
              <h3 id="sonstige-absage" className="scroll-mt-24">Absage aus anderen Gründen</h3>
              <ul>
                {terms.cancellationTiers.map(tier => <li key={tier.daysBefore}>{tier.label}: {tier.percent} %</li>)}
              </ul>
              <p>Bei selbst verschuldeter Nichtabholung ohne Absage bleibt die vereinbarte Miete geschuldet. Ersparte Aufwendungen und Vorteile aus einer anderweitigen Vermietung rechnen wir an.</p>
              <h3>Berechnung der Stornokosten</h3>
              <p>Die Prozentsätze beziehen sich auf den vereinbarten Mietpreis für Burg und Zubehör nach Rabatt. Die Kaution bleibt außer Ansatz. {terms.cancellationEvidence}</p>
              <p>{terms.cancellationDelivery}</p>
              <p>
                Statt zu stornieren, können Sie Ihren Termin auch ohne Wettergrund{' '}
                <Placeholder>{terms.freeRebooking.times === 1 ? 'einmal' : `${terms.freeRebooking.times}-mal`}</Placeholder>{' '}
                kostenlos auf einen freien Termin innerhalb von{' '}
                <Placeholder>{terms.freeRebooking.withinDays} Tagen</Placeholder> verschieben, wenn Sie uns spätestens{' '}
                <Placeholder>{terms.freeRebooking.requestDaysBefore} Tage</Placeholder> vor Mietbeginn Bescheid geben.
              </p>
            </LegalSection>

            <LegalSection id="haftung" title="Haftung">
              <p>
                Der Mieter haftet ab Übergabe für Schäden und Verlust der Mietsache, soweit er sie zu vertreten hat. Das gilt
                auch für Schäden durch Dritte und Gäste während der Mietzeit. Der Vermieter haftet nach den gesetzlichen
                Vorschriften, bei einfacher Fahrlässigkeit nur bei Verletzung wesentlicher Vertragspflichten{' '}
                <Placeholder>[Haftungsklausel rechtlich prüfen]</Placeholder>.
              </p>
            </LegalSection>

            <LegalSection id="widerruf" title="Widerrufsrecht">
              <p>
                Bei Verträgen über Freizeitbetätigungen, die einen spezifischen Termin oder Zeitraum vorsehen, besteht kein
                Widerrufsrecht (§ 312g Abs. 2 Nr. 9 BGB). Mit der Buchung eines bestimmten Termins ist das hier der Fall.
              </p>
              <p>
                <Placeholder>[Entwurf: Formulierung und Anwendbarkeit auf diesen Vertragstyp rechtlich prüfen lassen.]</Placeholder>
              </p>
            </LegalSection>

            <LegalSection id="schluss" title="Schlussbestimmungen">
              <p>
                Es gilt deutsches Recht. Sollte eine Bestimmung unwirksam sein, bleibt der Rest wirksam.{' '}
                <Placeholder>[Gerichtsstand, Streitbeilegung und weitere Klauseln ergänzen.]</Placeholder>
              </p>
              <p className="text-sm text-muted-foreground">Stand: [Datum eintragen]</p>
            </LegalSection>
          </div>
        </div>
      </div>
    </>
  )
}
