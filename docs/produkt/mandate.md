# Buchung, Kartenmandat und Abrechnung

Fachkonzept R02 · EP-02 · [Gesamtprozess](README.md) · [Buchungs-Backlog #57](https://github.com/pahlborn/huepfburg-verleih/issues/57) · [Anwendungsfälle und Smoke-Tests](../ep-02/mandatstests.md)

[Kundenfassung der Zahlungsbedingungen](#zahlungsbedingungen) · [Hinweis und Checkbox im Buchungsformular](#hinweis-und-checkbox-im-buchungsformular)

## Was gilt wann?

Der gegenwärtige Onlineweg rechnet die Miete einschließlich Extras und Lieferung vorab ab. Die Kaution bleibt separat. Bestehende Buchungen behalten ihren vereinbarten Zahlungsweg. Die [Kurzfassung für Kunden](../../app/mietbedingungen/page.tsx) trennt diesen Stand vom künftigen Verfahren. Vor dem Wechsel sind Zahlungsbedingungen, Kautionsabschnitt, Datenschutz, Bestellschritt und Bestätigung auf dieselbe Fassung zu bringen. Den geplanten Weg erst nach fachlicher, rechtlicher und technischer Prüfung aktivieren.

Im Zielverfahren erhält **jede Buchung ihre eigene Zahlungsberechtigung**. Die Einrichtung über 0 € reserviert keinen Mietbetrag und garantiert keine Deckung. Auch wer später bar zahlen möchte, richtet im vorgesehenen Onlineweg ein Mandat ein. Der Verleih nimmt die Buchung gesondert an. Ein Widerruf der Zahlungsberechtigung ist keine Kündigung des Mietvertrags.

Der [Mollie-Test vom 16.12.2026](https://github.com/pahlborn/huepfburg-verleih/issues/24#issuecomment-7778655192) belegt für Karten zwei getrennte Berechtigungen desselben synthetischen Kunden mit derselben Karte, Statusabfrage, Einzelwiderruf und späteren Testeinzug. Die Zuordnung zu realen Buchungsdatensätzen, andere Zahlungsarten, mehrmonatige Gültigkeit und Livebetrieb sind damit offen.

## Vom Warenkorb zur Bestätigung

1. **Auswahl und Prüfung (PK-01–09).** Termin, Übergabe, Preis und Zubehör erneut prüfen. Bei Anfragen die Vormerkung während der Prüfung halten. Eine Ablehnung beendet nur die eigene Vormerkung. Erst nach Freigabe den befristeten Einrichtungslink zustellen. Der Direktweg überspringt die Vermieterprüfung. Ein Linkaufruf allein löst keine Belastung aus.
2. **Zustimmung (PK-10/11, M17).** Vor der Bestätigung Buchung, Positionen, Gesamtbetrag, Einzugsanlass, Zeitpunkt, Baroption und Widerrufsmöglichkeit erklären. Zeitpunkt, akzeptierte Text- und Preisversion sowie Umfang festhalten. Keine pauschale Berechtigung für spätere Schäden unterstellen. Neue oder höhere Forderungen gesondert prüfen.
3. **Einrichtung.** Pro Versuch eine eindeutige Referenz verwenden. Bei wiederholtem Klick denselben offenen Vorgang fortsetzen. Rückkehr und Webhook stoßen den serverseitigen Abgleich an. Modus, Kunde, Referenz, Zahlungsart, Nullbetrag und zugehöriges Mandat prüfen. Bei Abbruch ohne Annahme keine Stornoforderung. Unklaren Status weiter abgleichen, keine parallele Einrichtung erzwingen.
4. **Annahme (PK-13/14).** Nur bei gültigem, eindeutig zugeordnetem Mandat, wirksamer Zustimmung, weiter verfügbarem Termin und Annahme einmal bestätigen. Kalender und Bestätigung je Empfänger gegen Wiederholung sichern. Der Mietsaldo bleibt offen. Bei gleicher Mandats-ID auf zwei Buchungen Einzug und Widerruf sperren und Zuordnung persönlich klären.

## Vor dem Termin

- **Vorschläge M01/M02.** Das von Mollie gemeldete Kartenablaufdatum bei Einrichtung und nach Umbuchung mit dem vorgesehenen Einzugstag vergleichen. Früheren Ablauf zur Klärung anzeigen. Fehlende Angaben beweisen keine Ungültigkeit. Bei langfristiger Buchung einmal 30 Tage vorher still prüfen. Beide Vorschläge [liegen zur Entscheidung vor](https://github.com/pahlborn/huepfburg-verleih/issues/24#issuecomment-7778693770).
- **PK-15–17.** Vor der [bestätigten Terminerinnerung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7671644911) mit einstellbarem Vorlauf von fünf Tagen den Status lesen. Bei gültigem Mandat nur die normale Erinnerung senden. Bei eindeutig ungültigem Mandat in derselben Mail Erneuerung oder Barzahlung anbieten. Keine separate automatische Kundenmail. Bei technischer Störung intern nachprüfen. Keine automatische Stornierung.
- **Unerwarteter Widerruf (M03/M20).** Sobald der Verleih den Widerruf erkennt, erhält der zuständige Vermieter einmal eine Benachrichtigung mit Buchungsbezug, Termin, offenem Betrag und nächstem Schritt. In der Verwaltung bleibt die Aufgabe bis zur Klärung offen. Ein regulär selbst beendetes Mandat löst keinen Alarm aus. Der konkrete Benachrichtigungskanal ist noch festzulegen. Eine sofortige Erkennung durch Mollie ist nicht vorausgesetzt.
- **Wechsel und Änderung (M04/05/11/12).** Ersatz erst nach erneuter Zustimmung und erfolgreicher Zuordnung aktivieren. Vorherigen Einzugsweg bei Umschaltung sperren. Nur exklusiv zugeordnetes altes Mandat beenden. Bei abgebrochenem Wechsel aktive Berechtigung unverändert lassen. Bei Terminwechsel Prüfungen neu planen, bei Preisänderung Zustimmung zur aktuellen Summe prüfen. Keine alte Rückmeldung darf die aktuelle Zuordnung überschreiben.

## Übergabe und Zahlungsvermerk

In der geschützten Buchungsansicht sieht der Vermieter Buchungsreferenz, Übergabe, getrennte Positionen, bereits erhaltene Zahlungen, Kaution, offenen Betrag, letzten Anbieterstatus und Zeit der Prüfung. Nur berechtigte Personen dürfen kassieren, korrigieren, ein Mandat beenden oder eine Rechnung ausstellen. Eine Korrektur erhält einen eigenen Beleg. Kein stilles Überschreiben des ursprünglichen Eintrags.

| Situation | Aktion des Vermieters | Wirkung und Kontrolle |
|---|---|---|
| Abholung oder Lieferung, kein laufender Einzug | **Barzahlung erfassen**, tatsächlichen Betrag prüfen und Erhalt bestätigen | Zahlungsart, Betrag, Zeitpunkt und Person dauerhaft vermerken. Digitalen Einzug gleichzeitig sperren. Eine Quittung ausgeben. Nach vollständigem Ausgleich das zugehörige Mandat automatisch zum Widerruf vorlegen und Ergebnis anzeigen. |
| Digital gewünscht | Betrag und Erlaubnis prüfen, **Zahlung einziehen** wählen | Miete, Extras, Lieferung und Kaution getrennt ausweisen, nur offenen Gesamtbetrag einmal einziehen. Nach bestätigtem Erfolg quittieren und Mandat beenden. |
| Einzug offen, autorisiert oder Antwort fehlt | **Status prüfen** | Barabschluss, neuen Einzug und Rechnung blockieren. Bei bereits angenommenem Bargeld einen Klärfall mit tatsächlichem Eingang erfassen. Späten Erfolg auf Überzahlung prüfen. |
| Widerruf erst beim Kassieren bemerkt | Vermieter informieren und offene Positionen abgleichen | Bei endgültig ausbleibender Zahlung **Rechnung erstellen** für den fälligen Rest. Vor Ausstellung erneut auf Zahlung prüfen. Bereits bezahlte Beträge ausnehmen. |
| Widerruf durch Verleih scheitert | **Mandatsstatus prüfen** und bei Bedarf **Widerruf nachholen** | Quittung und lokale Einzugssperre bleiben erhalten. Vermieter benachrichtigen. Nur den Widerruf nachholen. |

Ein Klick reserviert den Zahlungsvorgang exklusiv. Vor Bestätigung prüft der Server die aktuelle Buchungsversion. Erst den lokalen Zustand und den Folgeauftrag gemeinsam sichern, dann den Anbieter aufrufen. Bei Teilzahlung den Rest separat klären. Keine automatische Kartenbelastung des Differenzbetrags. Bei einer Rechnung Fälligkeit, Positionen, Verrechnungen, Belegnummer und Ausgleich nachverfolgen. Dieselbe Forderung darf auch nach Neustart nur einmal in Rechnung gestellt werden.

## Storno, Rückgabe und Kaution

**Storno und Nichtabholung (PK-18–22).** [Vereinbarte Stufen, Wetterregelung und Kulanz](aenderung.md) anwenden. Kaution aus der Stornobasis herausnehmen. Nichtabholung individuell prüfen. Nur bestätigte, fällige Forderungen abrechnen. Einzug nur bei nachweislich gedecktem Zweck, sonst Rechnung für den offenen Rest. Ist eine Zahlung noch ungeklärt, zuerst ihren Endstatus feststellen.

**Rückgabe (PK-27–30).** Zustand und Mengen dokumentieren. Innerhalb der vorgesehenen Prüfwoche Schaden, Verantwortlichkeit, Nachweise und Höhe prüfen. Nur berechtigte Forderungen mit der tatsächlich verfügbaren Kaution verrechnen. Dem Kunden die Abrechnung aufschlüsseln. Bei strittiger Höhe persönlich klären. Kein erneuter Zugriff auf die Karte für Schäden. Reinigung und Verspätung benötigen eine eigene Grundlage.

| Verfügbare Kaution | Anerkannter Schaden | Erstattung | Restrechnung |
|---|---|---|---|
| 100 € | 60 € | 40 € | keine |
| 100 € | 100 € | keine | keine |
| 100 € | 160 € | keine | 60 € |

Die Rechnung enthält den Schaden abzüglich angerechneter Kaution und bereits geleisteter Ausgleichszahlungen. Ohne erhaltene Kaution gibt es keinen fiktiven Abzug. Digitales Guthaben der ursprünglichen Zahlung zuordnen und den Erstattungserfolg prüfen. Bei Barzahlung den vereinbarten Rückweg dokumentieren. Rückbelastung und ausstehende Erstattung zusammen prüfen. Keine zweite Auszahlung aufgrund einer fehlenden Antwort.

## Nachvollziehbarkeit und Abnahme

Buchung, Mandat, Zahlung, Rechnung und Erstattung haben getrennte Zustände. Eine bestätigte Buchung kann unbezahlt sein, eine bezahlte Buchung kann einen offenen Widerruf haben. Je Buchung eine aktive Mandatszuordnung mit Version und Änderungsverlauf halten. Keine vollständigen Kartendaten oder Sicherheitscodes speichern. Für fällige Aufgaben, Warnungen und Belege eindeutige Schlüssel je Buchung und Ereignis verwenden. Nach Ausfall den Anbieterstatus vor jeder Wiederholung lesen. Ein zeitweiser Lesefehler ist kein bestätigter Widerruf.

Der [Backlog #57](https://github.com/pahlborn/huepfburg-verleih/issues/57) führt Umsetzung und Abnahme. [M01–M20 und die Smoke-Tests](../ep-02/mandatstests.md) beschreiben die Prüfschritte. Freigabekriterien sind insbesondere die eindeutige Zuordnung, kein Doppeleinzug, sichtbare Klärfälle und höchstens eine Rechnung je offener Forderung.

## Redaktionelle Vorgaben für die Einführung

LEXA · Kundenfassung R01 für das umgesetzte Kartenmandat. Der folgende Text ist für die Mietbedingungen oder eine eigene Zahlungsseite vorgesehen. Vor dem Einsatz die rechtliche und vertragliche Prüfung **M17-R** im [Buchungs-Backlog #57](https://github.com/pahlborn/huepfburg-verleih/issues/57) abschließen. Stornokosten und Forderungen bei Nichtabholung getrennt bewerten. Bis zur Klärung keine entsprechende Kartenbelastung aus der Checkbox ableiten. Die Klausel zu Stornokosten an das Ergebnis anpassen.

## Zahlungsbedingungen

### Jetzt buchen – erst bei Übergabe bezahlen

Bei Ihrer Buchung ist keine Vorauszahlung erforderlich. Sie bezahlen den Mietpreis und die Kaution erst bei Abholung oder Lieferung Ihrer Hüpfburg.

Dabei haben Sie die Wahl zwischen der Zahlung mit Ihrer hinterlegten Kreditkarte und der Barzahlung vor Ort.

### Warum muss ich eine Kreditkarte hinterlegen?

Zur Absicherung Ihrer Buchung hinterlegen Sie über unseren Zahlungsdienstleister Mollie eine gültige Kreditkarte und erteilen uns eine auf Ihre Buchung beschränkte Zahlungsberechtigung (Mandat).

Dies ist auch dann erforderlich, wenn Sie später bar bezahlen möchten.

**Bei der Einrichtung werden Ihnen weder Kosten berechnet noch der Mietpreis oder die Kaution abgebucht.**

Mit unserer Buchungsbestätigung ist Ihre Hüpfburg verbindlich für Sie reserviert.

### Wann wird meine Kreditkarte belastet?

Wenn Sie sich bei der Übergabe für die Zahlung mit Ihrer hinterlegten Kreditkarte entscheiden, ziehen wir den vereinbarten Gesamtbetrag ein. Dieser setzt sich aus folgenden Positionen zusammen:

- Mietpreis der Hüpfburg
- gegebenenfalls gebuchtes Zubehör und zusätzliche Leistungen
- gegebenenfalls vereinbarte Lieferkosten
- Kaution

Alle Beträge werden in Ihrer Buchungsübersicht einzeln ausgewiesen.

### Kann ich auch bar bezahlen?

Selbstverständlich. Sie können den Gesamtbetrag bei Abholung oder Lieferung bar bezahlen. Sie erhalten hierfür eine Quittung.

Ihre Kreditkarte wird in diesem Fall nicht belastet.

### Wie lange gilt meine Zahlungsberechtigung?

Die Zahlungsberechtigung gilt ausschließlich für die jeweilige Buchung. Nach vollständiger Bezahlung des Mietpreises und der Kaution beenden wir sie automatisch – unabhängig davon, ob Sie bar oder mit Kreditkarte bezahlt haben.

Sie gehen damit kein Abonnement und keine wiederkehrende Zahlungsverpflichtung ein.

### Was passiert, wenn meine Kreditkarte abläuft oder ich die Zahlungsberechtigung widerrufe?

Vor Ihrem Miettermin prüfen wir die Gültigkeit Ihrer Zahlungsberechtigung, ohne Ihre Kreditkarte zu belasten.

Sollte diese nicht mehr gültig sein, können Sie eine neue Kreditkarte hinterlegen oder bei der Übergabe bar bezahlen.

Sie können Ihre Zahlungsberechtigung jederzeit widerrufen. Ihre bestehende Buchung und Ihre vertraglichen Zahlungsverpflichtungen bleiben davon unberührt.

Für fällige, noch offene Beträge erhalten Sie gegebenenfalls eine Rechnung.

### Was passiert bei einer Stornierung?

Für Stornierungen gelten die in unseren Mietbedingungen vereinbarten Stornierungsregelungen.

Anfallende Stornokosten werden wir Ihnen vor der Abrechnung mitteilen. Soweit Ihre Zahlungsberechtigung diese Kosten umfasst, können wir den fälligen Betrag über Ihre hinterlegte Kreditkarte einziehen. Andernfalls erhalten Sie eine Rechnung.

### Wann erhalte ich meine Kaution zurück?

Nach der Rückgabe prüfen wir die Hüpfburg und das mitvermietete Zubehör. Innerhalb einer Woche veranlassen wir die Rückzahlung Ihrer Kaution.

Berechtigte Forderungen, beispielsweise aufgrund von Beschädigungen oder erforderlicher zusätzlicher Reinigung, können mit der Kaution verrechnet werden. Sie erhalten darüber eine nachvollziehbare Abrechnung.

Übersteigen die berechtigten Forderungen Ihre Kaution, stellen wir Ihnen ausschließlich den verbleibenden Differenzbetrag in Rechnung.

**Eine nachträgliche Belastung Ihrer Kreditkarte für Schäden erfolgt nicht.**

### Sind meine Zahlungsdaten sicher?

Die Abwicklung der Kartenzahlungen erfolgt über unseren Zahlungsdienstleister Mollie. Ihre vollständigen Kreditkartendaten und Ihre Kartenprüfnummer werden von uns nicht gespeichert.

---

## Hinweis und Checkbox im Buchungsformular

Den Hinweis unmittelbar vor dem verbindlichen Buchungsabschluss nur im Mandatsweg anzeigen. Bei einer Buchung mit Übergabe am selben Tag den Wortlaut „Heute“ vor Einsatz auf den tatsächlichen Zahlungszeitpunkt abstimmen.

> ### Heute bezahlen Sie 0,00 €
>
> Sie bezahlen erst bei Abholung oder Lieferung – wahlweise bar oder mit Ihrer hinterlegten Kreditkarte.
>
> Die Hinterlegung Ihrer Kreditkarte dient der Absicherung Ihrer Buchung. Es erfolgt keine Vorauszahlung.

Darunter eine separate, nicht vorausgewählte Checkbox platzieren. Die Zahlungsbedingungen müssen vor der Zustimmung über den Link erreichbar sein.

> ☐ Ich ermächtige den Hüpfburg-Verleih Ahlborn, meine über Mollie hinterlegte Kreditkarte im Rahmen dieser Buchung gemäß den [Zahlungsbedingungen](#zahlungsbedingungen) zu belasten. Ich kann diese Zahlungsberechtigung jederzeit widerrufen.
