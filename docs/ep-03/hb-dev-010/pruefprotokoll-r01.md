# Prüfprotokoll HB-DEV-010 · R01

16.12.2026 · Europe/Berlin · Atlas1-A · HB-DEV · EP-03.01b · Zielversion V1.0.0 · zur Abnahme bei Atlas-0-4

## Auftrag und Stand

[Übernahme #42](https://github.com/pahlborn/huepfburg-verleih/issues/42#issuecomment-7764926472) · [ATLAS-EL R02](https://github.com/pahlborn/agentarium/blob/0dfc67139e541221f3686f68c33b159e82002b89/ATLAS-ENTWICKLUNGSLEITFADEN.md) · [Fachreferenz R01](https://github.com/pahlborn/huepfburg-verleih/blob/d5feb2f41c19c9445c4567b79ecba3721051aa4c/docs/ep-03/lagerpflege-r01.md) · [A02](https://github.com/pahlborn/huepfburg-verleih/blob/4d763199767633d3a0e633d1472caa064b707519/docs/ep-03/abnahme.md) · [Bedienung](README.md)

Ziel HB-LAG-Z01 und Story HB-LAG-US01 jeweils R01 bleiben unverändert. Ein Vermieter soll frühere Bestände und ihre Herkunft nachvollziehen können. Beschlüsse aus #39 und Rechte aus #12 bleiben maßgeblich. Entscheidung 10 bleibt offen. Atlas1-A, Argus, Sentinel, Nova und LEXA haben R02 für ihre Prüfbereiche gelesen. Der abgeglichene Leitfaden auf main entsprach dem vorgegebenen Stand (Blob 58666a8).

| ID | Revision | Vorgänger und Anlass | Ergebnis, Wirkung und Status |
|---|---|---|---|
| HB-LAG-D01 | R01 | [Lesende Vorschau nach #41](https://github.com/pahlborn/huepfburg-verleih/commit/4d763199767633d3a0e633d1472caa064b707519) und Fachreferenz von Atlas-0-4 | Atlas1-A lieferte am 16.12.2026 für die parallele Gestaltung in #43 erstmals [zwei Exporte und Vertragstest](https://github.com/pahlborn/huepfburg-verleih/commit/96996c43953354f83694b1fdcc696768102fe60c). Vertrag unverändert. |
| HB-DEV-010 | R01 | [Datenlieferung](https://github.com/pahlborn/huepfburg-verleih/issues/42#issuecomment-7764954767), bisher keine schreibende Pflege | Atlas1-A ergänzte am 16.12.2026 [Journal, Prüfregeln, Adapter, Tests und Anleitung](https://github.com/pahlborn/huepfburg-verleih/commit/725d7196a918980bdc75c105ba4265425d885904). Rückwirkende Rekonstruktion lokal möglich. Fachabnahme offen. |
| HB-DEV-010 Prüfprotokoll | R01 | Erstnachweis zu A02 und J01–J04, kein Vorgänger | Atlas1-A dokumentiert am 16.12.2026 die Prüfungen unten. Den unveränderlichen Link auf diese Fassung führen PR und #42. Keine Freigabe zur Auslieferung. |

## Eigene Prüfungen

Atlas1-A · 16.12.2026 · R01 · [Prüfcommit 725d7196a918980bdc75c105ba4265425d885904](https://github.com/pahlborn/huepfburg-verleih/commit/725d7196a918980bdc75c105ba4265425d885904). Für alle Zeilen gelten Node 24.24.0 und 26.15.0. [Journaltests](https://github.com/pahlborn/huepfburg-verleih/blob/725d7196a918980bdc75c105ba4265425d885904/dev/lager-journal/journal.test.mjs) und [Vertragstest](https://github.com/pahlborn/huepfburg-verleih/blob/725d7196a918980bdc75c105ba4265425d885904/dev/lager-journal/contract.test.mjs) zusammen je 17/17 bestanden.

| Fall | Soll | Ist |
|---|---|---|
| J01 · Beschlüsse 4, 5 | Manuelle eindeutige Nummern, stabile Historie, keine Mengenänderung beim Verteilen | Identität und alter Tagesstand erhalten. Doppelte Nummern und Überverteilung abgewiesen. 6 + 4 nach Umverteilung und Teilung weiterhin 10, nur ein Zugang. |
| J02 und A02 | Ankündigung und geplantes Ende geben nichts frei. Nur kontrollierte Rückkehr zählt. | Unbekannt und bestätigte Null getrennt. Nach Wiederöffnung am 3., 5., 8., 9., 11. und 14. Januar 2027 jeweils 6, 5, 6, 5, 5, 10 einsatzbereit. Zweite Meldung des Teilzugangs wirkungslos. |
| J03 · Beschluss 13 | Bewegungen mit Datum, Grund und Menge, ungültige Änderungen atomar ablehnen | +12, −2, +1 ergeben 12, 10, 11. Wiederholung bleibt 11. ID-Konflikt, ungültiges Datum, fehlender Grund und Überentnahme ändern nichts. |
| J04 · Beschlüsse 6, 11, 12 | Erste Grenze sperrt. Prüfhistorie vom Zustand trennen. April oder zulässiger Juni als Folgetermin | Zeit und Nutzung jeweils allein wirksam. Fehlprüfung sperrt trotz ready. 01.04.2028 statt 01.06.2028 ergibt 01.04.2029 bzw. 01.06.2029. Ohne Zulässigkeit kein fester Turnus. |
| LAG-N01–04 · Beschlüsse 7–9 | Wochenende je nach Zählweise, keine Zählung ohne Ausgabe, Sammelprüfung ohne Nutzungszähler, Vorläufe austauschbar | 1 Vermietung oder 3 Miettage, Storno jeweils 0. Defekte Teilmenge gesperrt. Zum 31.05.2028 zuerst 01./24./30.05., nach Änderung nur 17./29.05. Kein Versand. |
| D6 aus #12 | Schreibrecht pro Identität und Bereich | Unbekannte, Lesende, falscher Bereich und mitgesendete Rechte abgewiesen. Prüfberechtigter darf prüfen. Nur Testidentitäten. |
| D01 · R1/R6 | Bestehende Vorschau und Journal für elf Matten gleich | Identische Segmente. R1 09–14 Uhr null frei, keine Fehlmenge. R6 11–14 Uhr fehlt eine Matte, M und P sowie ein unabhängiger Ausfall. |

## Unabhängige Gegenproben

Alle Urteile vom 16.12.2026 für R01. Ohne abweichende Angabe gilt der Prüfcommit oben. Beim lokalen Vorabvergleich von Argus und LEXA (Baum fdb89073) entsprachen Journal, Prüfmodul, Adapter und eigene Tests dem Prüfcommit. Hinzu kamen die eigenständige Testdatei von Sentinel und zwei redaktionelle Präzisierungen der Anleitung.

- **Argus** prüfte Zielbezug und Nachweise gegen A02, J01–J04, D6 und LAG-N01–04. Erstbefunde im Arbeitsstand betrafen die Prüfung abwesender Exemplare und eine wiederholte Verschiebung des festen Turnus. Nach Korrektur je 3/3 Gegenproben bestanden. Verlust schließt die Prüfung aus, Wiederfund bleibt bis zur Kontrolle gesperrt, die zweite Frühprüfung verschiebt den Juni-Termin nicht erneut. [Prüfregeln](https://github.com/pahlborn/huepfburg-verleih/blob/725d7196a918980bdc75c105ba4265425d885904/dev/lager-journal/inspection.mjs) und [Journal](https://github.com/pahlborn/huepfburg-verleih/blob/725d7196a918980bdc75c105ba4265425d885904/dev/lager-journal/journal.mjs).
- **Sentinel** prüfte unabhängig die Tagesfolge nach Wiederöffnung, ein 120-Tage-Modell, zwei Verbindungen, Rückdatierung, Rechte, Sommerzeitwechsel, Fehlerfälle und [Adapter](https://github.com/pahlborn/huepfburg-verleih/blob/725d7196a918980bdc75c105ba4265425d885904/dev/lager-journal/adapter.mjs). Nach Korrektur der festen Nachprüfung nächster Termin wie gefordert 01.06.2029. [Eigene Gegenproben](https://github.com/pahlborn/huepfburg-verleih/blob/725d7196a918980bdc75c105ba4265425d885904/dev/lager-journal/sentinel.test.mjs) je 26/26, Git-Blobs direkt abgeglichen. Separat auf [96996c4](https://github.com/pahlborn/huepfburg-verleih/commit/96996c43953354f83694b1fdcc696768102fe60c) je 39/39 Lagerfälle, 2/2 Verträge sowie 44/44 je Breite 360 und 1366 px auf beiden Laufzeiten. Keine Addition dieser Wiederholungen zu den eigenen Tests.
- **Nova** prüfte auf 96996c4 die Darstellbarkeit beider Exporte anhand der Referenz. Eingaben und Zeitsegmente gleich, Vertrag je 2/2. [Übergabe an B](https://github.com/pahlborn/huepfburg-verleih/issues/43#issuecomment-7764955325). Keine neue Oberfläche in #42.
- **LEXA** prüfte die Exporttexte auf 96996c4 sowie Anleitung, Fehlermeldungen und Statusbegriffe im Journal. Mangel, offene Kontrolle, Fälligkeit, Prüffreiheit und ungeklärter Nachweis unterscheidbar. Beide Empfehlungen zu Datumsformat und letztem Miettag übernommen. Keine Prüfung der Bedienoberfläche von B.
- **Atlas1-B** bestätigte im [Zwischenstand #43](https://github.com/pahlborn/huepfburg-verleih/issues/43#issuecomment-7765205572) nach Angleichung eigener Platz- und Bewegungsfelder und des Intervalls 6/6 einschließlich beider Exporte. Keine Vertragsänderung. Die Abnahme von #43 erfolgt separat.

## Projektregression und Auslieferungsabgleich

Atlas1-A · R01 · 16.12.2026 · Prüfcommit wie oben. Maßgebliche Quellstände der Projektregression und Paketierung gegenüber 4d76319 unverändert. Nur lokale synthetische Daten und isolierte Prozesse. Keine Remote-CI als Nachweis vorausgesetzt.

| Soll und Verfahren | Node 24.24.0 | Node 26.15.0 |
|---|---:|---:|
| Bestehende Tests unter tests für Buchung, A04, Rechte, Prüfung, Versand, Zeitsteuerung, Einladung, Zahlung, Erinnerung und Browser | 177/177 | 177/177 |
| Lager mit node --test tests/lager-*.mjs | 39/39 | 39/39 |
| tests/lager-ui.py mit Chromium 153.0.8010.0 bei 360 und 1366 px | je 44/44 | je 44/44 |
| tests/pk04-innodb.mjs mit MariaDB 11.8.9, 20 Kombinationen, 40 Neustarts und 12 Konkurrenzfälle | 72/72 | 72/72 |
| Lokaler Zusatzlauf zu Versand, Rechten, Parallelität und Eingabegrenzen außerhalb der Projektdateien | 32/32 | 32/32 |
| pnpm run build:booking und gesondert tsc --noEmit | bestanden | bestanden |
| Journal samt unabhängigen Tests mit node --test dev/lager-journal/*.test.mjs | 43/43 | 43/43 |

Die vier separaten Browserläufe review-ui.py, cart-ui.py, payment-ui.py und planning.py bestanden jeweils einmal. Planung mit und ohne Leaflet. Die Projektregression lief mit dem ersten lokalen Paket auf beiden Laufzeiten. Der zweite Build diente dem gesonderten Build-, Typ- und Ausschlussnachweis.

**Ausschluss aus Kundenseite und Paket bestanden.** In beiden Builds 149 Exportdateien, 8 reguläre Paketdateien, 147 Assetpfade und 119 entpackte Inhaltsblöcke geprüft. Keine Treffer für Lagerpfade, identische DEV-Dateihashes oder Kennzeichen wie openJournal, HB-LAG-D01 und Lagervorschau. Der Paketworker stimmte byteweise mit dem jeweiligen Build überein. Lokaler Worker lieferte für die Startseite 200 und für Vorschau, Journalverzeichnis, Journalmodul sowie beide JSON-Exporte jeweils 404.

SHA-256 der lokal normierten Prüfpakete vor Installation der Laufzeitabhängigkeiten, keine Release-Artefakte.

- Node 24 · b2d5e800117f0f2b38c994f12f9f6c47e03ef81e1833f96f9e6ebad4ed2b9519
- Node 26 · f1ac6cbee3d45f77a4088e386dcef4a66cd9775d788e7baabb6493acaa25a77c

**Grenzen und Rückgabe.** Die dokumentierte Auslieferung HB-TEST-03/K02 auf afd82b3 bleibt unberührt. Kein Live-Abgleich, keine echten Daten, Reservierung, Kontenverwaltung, Kalenderübertragung, Tags, Integration oder Bereitstellung. Bei reinen Nutzungsgrenzen ist previewAt erforderlich, da die bestehende Vorschau Kalendertermine erwartet. Atlas-0-4 prüft den PR gegen #42 und koordiniert #43. Peters Anwenderabnahme bleibt offen.
