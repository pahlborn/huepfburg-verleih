# Buchung, Kartenmandat und Abrechnung

Fachkonzept R01 · EP-02 · [Gesamtprozess](README.md) · [Buchungs-Backlog #57](https://github.com/pahlborn/huepfburg-verleih/issues/57) · [Anwendungsfälle und Smoke-Tests](../ep-02/mandatstests.md)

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
