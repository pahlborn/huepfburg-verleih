# PK-04 · Schutz vor Doppelbelegung · HB-DEV

**Ziel V1.0.0 · EP-02 · [Auftrag #20](https://github.com/pahlborn/huepfburg-verleih/issues/20#issuecomment-7723655404) · Atlas1-A · 15.12.2026, 05:39–05:46 Europe/Berlin**

**Ergebnis** · Auf beiden Laufzeiten je 90/90 Pakettests, 20/20 erzwungene InnoDB-Konkurrenzfälle und 40/40 Zugriffe nach Prozesswechsel bestanden. Build, separate Typprüfung und lokale Browserprüfungen erfolgreich. Fachliche Abnahme durch Atlas0 offen. Kein Release, kein Tag und keine Bereitstellung.

## Prüfkopf

| Merkmal | Tatsächlich verwendet |
|---|---|
| Ausgang | [main 516581375cb2fbd4f949e52a17fb3ec77cc5a812](https://github.com/pahlborn/huepfburg-verleih/commit/516581375cb2fbd4f949e52a17fb3ec77cc5a812) · unveränderter Worker SHA-256 `660fdaf8f6752558544b81bf2d1b78888171b009cdb57a2d37a4821db5d6538c` |
| Prüfcommit | [da05beba5a95dbacf6c9b70aba75a0045f118f3a](https://github.com/pahlborn/huepfburg-verleih/commit/da05beba5a95dbacf6c9b70aba75a0045f118f3a) · Branch `fix/hb-pk04-20` · Paketversion 0.1.0. Nachtrag nur README und Protokoll. |
| Prüfartefakte SHA-256 | TAR vor npm ci · `9699e63be0c9df613aa6d0260b595e7d4310a80844113fe3e4128c94954e4937` · booking-site.mjs · `f76bc4d86b1116440b0983e55b2c91e66af012316b0f40ee03658122cccf8893` |
| Installation | Linux x86_64, isolierter Export aus dem Quellbaum des Prüfcommits, Node 24.24.0 für Build, npm 11.21.3, pnpm 12.3.4, Next.js 16.3.3, TypeScript 5.7.3. Beim ersten Fehlernachweis verwendete der lokale pnpm-Launcher 11.25.0 mit eingefrorenem Lockfile. |
| Konfiguration | Stand der Testdateien im Prüfcommit. Synthetische Eingaben, Testmodus, lokale HTTP-Aufrufe über den exportierten Worker. Google, Mollie und SMTP simuliert. Keine Hostkonfiguration. Keine Änderung an TEST oder PROD. |
| Speicher | [Netcup-Adapter](../../../deploy/netcup/storage.cjs) über SQLite 3.54.1 mit SQL-Anpassung sowie mysql2 3.26.6 gegen temporäre MariaDB 11.8.9, InnoDB, unverändertes schema.sql, lokaler Einmalzugang, libaio. Nodemailer 10.6.6 mit simuliertem Transport. |
| Browser | Python 3.12.16, Playwright 1.62.0, Chromium 158.0.8127.0. Planungsseiten mit und ohne lokal bereitgestelltes Leaflet 1.9.4. |
| Bezug | [#17](https://github.com/pahlborn/huepfburg-verleih/issues/17), [#18](https://github.com/pahlborn/huepfburg-verleih/issues/18), [#21 · D05/D06](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/Zusatztests.md), [#28 · TC-003 und Vorschlag TC-044](https://github.com/pahlborn/huepfburg-verleih/blob/5c10ae7d4b5909dc1fdb6417a0ef5237807d0e02/docs/ep-02/testkatalog.md). Kein vollständiger EP-02-Abnahmelauf. |

## D05 und D06 vor und nach der Änderung

[Erster Nachweis vor Implementierung](https://github.com/pahlborn/huepfburg-verleih/issues/20#issuecomment-7723748742) und Wiederholung mit der endgültigen Testdatei gegen beide Pakete. Die zweite Referenz erhält eine leere Kalenderliste. Werte bezeichnen HTTP-Status der zweiten Bestellung und Gesamtzahlen je Szenario. Node 24.24.0 und 26.15.0 ergaben dieselben Werte.

| Fall | Paket | HTTP | Reserviert | Termine | Mails | Checkouts | Ergebnis |
|---|---|---:|---:|---:|---:|---:|---|
| D05 Anfrage → Anfrage | 5165813 | 200 | 2 | 2 | 4 | 0 | Fehler |
| D05 Anfrage → Anfrage | da05beb | 409 | 1 | 1 | 2 | 0 | Soll erfüllt |
| D06 Anfrage → Direkt | 5165813 | 200 | 2 | 2 | 2 | 1 | Fehler |
| D06 Anfrage → Direkt | da05beb | 409 | 1 | 1 | 2 | 0 | Soll erfüllt |

## Regression im Paket

[Automatisierte Fälle](../../../tests/booking.mjs) · Je Laufzeit 40 bestehende und 50 neue Tests. Die Zahlen in beiden Ergebnisspalten gelten je Zeile. A bedeutet Anfrage, D Direktbuchung. Bei R01 jeweils versetzt und parallel, jeweils mit aktueller und leerer Liste. Ein Gewinner bedeutet HTTP 200 und ein Termin, bei A zwei Eingangsmails, bei D ein Checkout. Die andere Referenz erhält 409 ohne externe Wirkung.

| Fall | Variante und beobachtetes Verhalten | Node 24 | Node 26 |
|---|---|---:|---:|
| PK04-R01 | A → A, ein Gewinner | 4/4 | 4/4 |
| PK04-R01 | A → D, ein Gewinner | 4/4 | 4/4 |
| PK04-R01 | D → A, ein Gewinner | 4/4 | 4/4 |
| PK04-R01 | D → D, ein Gewinner | 4/4 | 4/4 |
| PK04-R02 | A → D und D → A. Drei Miettage, Berührung am ersten und letzten Miettag, eingeschlossener Tag und umfassender Zeitraum blockiert. Beide Nachbartage und andere Burg frei. | 2/2 | 2/2 |
| PK04-R03 | A/D nach Antwortverlust, Modulneustart und leerer Liste. Identische Referenz, geänderte Nutzdaten mit gleichem Schlüssel 409. | 2/2 | 2/2 |
| PK04-R03 | A/D, gleicher Schlüssel parallel. Genau eine Anlage. Laufende Wiederholung darf 503 liefern, anschließende Wiederholung 200. | 2/2 | 2/2 |
| PK04-R04 | A/D, Speicherausfall beim Einfügen der Belegung. Keine externe Anlage, Wiederanlauf erfolgreich. | 2/2 | 2/2 |
| PK04-R04 | A/D, Kalenderlesefehler ohne Zusage, nach Wiederanlauf erfolgreich. | 2/2 | 2/2 |
| PK04-R04 | A/D, Antwort nach Kalender-POST verloren. Andere Referenz blockiert, eigener Versuch setzt ohne Duplikat fort. | 2/2 | 2/2 |
| PK04-R04 | A/D, Statusspeicherung nach Ereignismarker unterbrochen. Direkter Abruf bei leerer Liste prüft eigene und fremde Zuordnung. Erst mit eigener Zuordnung erfolgreich. | 4/4 | 4/4 |
| PK04-R04 | A/D, externe Vollsperre verhindert Anlage. | 2/2 | 2/2 |
| PK04-R04 | Altanfrage mit und ohne bisherige Sperrliste bleibt auch nach neuer Belegung und Neustart geschützt. | 2/2 | 2/2 |
| PK04-R04 | Zusätzliche Sperre, geänderter Sperrtitel mit aktueller oder leerer Liste, transparenter Termin. Erst nach Wiederherstellung fortgesetzt. | 4/4 | 4/4 |
| PK04-R04 | Manuelle Fremd-ID löst keinen Checkout aus. Lokale Bindung bleibt. | 1/1 | 1/1 |
| PK04-R05 | Jeweils zuerst Zahlungsabfrage mit Timeout, Neustart und blockierter Zweitversuch. Danach expired, failed und canceled mit Ersatz per A. Alte Wiederholung und verspätetes paid verändern den Ersatz nicht. | 3/3 | 3/3 |
| PK04-R05 | Dieselben drei Endzustände mit Ersatz per D, jeweils gleiche Schutzwirkung. | 3/3 | 3/3 |
| PK04-R05 | Kalender-GET 404 bei expired. Keine voreilige Freigabe. Nach Wiederherstellung und bestätigter Löschung Neubuchung möglich. | 1/1 | 1/1 |

**Unabhängige Parallelprüfung** · [Mehrprozesstest](../../../tests/pk04-innodb.mjs) mit zwei getrennten Node-Prozessen, mysql2-Pools und erzwungenem Gleichstand nach dem echten SELECT. Erster Lauf ohne vorhandene Zeile, 19 weitere mit gleichem ETag vor dem Schreiben. Kalenderliste immer leer. Je Node-Version A/A, A/D, D/A, D/D jeweils 5/5 mit genau einem Gewinner. Nach Beendigung beider Prozesse prüfte ein dritter Prozess beide Wege gegen alle 20 Termine. Je Laufzeit 40/40 Konflikte ohne externe Wirkung.

**Unabhängige Fehlerprüfung** · Ein weiterer Subagent prüfte zusätzlich je zwei Wege bei Statusausfall und sechs gleichzeitigen Wiederholungen, zusätzliche Sperre, manuelle Fremd-ID und geänderten Sperrtitel. Nach Korrektur 7/7 je Node-Version am Zwischenpaket mit identischem Anwendungscode. Die reguläre Suite am oben bezeichneten Prüfartefakt deckt die Grenzfälle dauerhaft ab, den identischen Parallelstart mit zwei Aufrufen.

**Weitere Prüfungen** · Build, tsc und git diff --check erfolgreich. Warenkorb bei 1440, 390 und 320 px. Zahlungsrückkehr für open, pending, authorized, unknown, failed, canceled, expired und paid. Planung mit sechs Seiten und 36 Menüzielen in beiden Kartenvarianten. Alle genannten Browserprüfungen bestanden.

## Wiederholung

Beide Stände getrennt nach der [Paketbeschreibung](../../../README.md) bauen. Die TAR-Prüfsumme gilt für das konkrete Paket, da neue Builds andere Build-IDs enthalten können. Aus dem Prüfstand mit den jeweiligen Paketverzeichnissen ausführen. Die Variablen NODE24 und NODE26 bezeichnen die beiden Node-Programme. MARIA bezeichnet das lokale MariaDB-Basisverzeichnis. Bei entpackten Debian-Paketen den zugehörigen Bibliothekspfad für den Test setzen.

```sh
pnpm install --frozen-lockfile
NEXT_TELEMETRY_DISABLED=1 pnpm run build:booking
node_modules/.bin/tsc --noEmit
sh deploy/netcup/pack.sh "$PAKET"
(cd "$PAKET" && npm ci --omit=dev --no-audit --no-fund)
for n in "$NODE24" "$NODE26"; do
  # Separater Negativnachweis, genau D05 und D06 müssen am Altstand scheitern.
  "$n" --test-name-pattern='^D0[56]' tests/booking.mjs "$ALTPAKET"
  "$n" tests/booking.mjs "$PAKET"
  "$n" tests/pk04-innodb.mjs "$PAKET" "$MARIA"
done
export CHROMIUM
python tests/cart-ui.py
python tests/payment-ui.py
python tests/planning.py
LEAFLET_DIST="$LEAFLET" python tests/planning.py
```

## Übergang und Rückweg

1. **Geltungsbereich** · Keine SQL-Strukturänderung. Der Primärschlüssel in booking_objects und bedingtes INSERT bzw. UPDATE mit ETag entscheiden atomar über den vollständigen Zeitraum je Burg und Modus. Bei Konkurrenz neu lesen und Überschneidung einschließlich beider Randtage erneut prüfen. Nach zwölf erfolglosen Versuchen sicher abbrechen. Die separate dreiminütige Sperre je Auftrag begrenzt gleichzeitige Wiederholungen. Ihr Ablauf gibt keinen Mietzeitraum frei.
2. **Vor einem später freigegebenen Wechsel** · Alte Schreiber einschließlich Hintergrundabgleich pausieren, laufende Vorgänge beenden oder erfassen. Konsistente Sicherung von Speicher und Softwarestand anlegen. Kalender, bestehende Anfragen, offene Zahlungen und unklare Vorgänge abgleichen. Keine parallelen Alt- und Neuschreiber.
3. **Übernahme** · Aus dem bisherigen Array unter `test/holds/<Burg>` bzw. einer fehlenden Liste wird beim ersten erfolgreichen Schreiben ein Objekt mit `version: 2` und `entries`. Getrennte Schlüssel für Test- und Live-Modus. Vorher berücksichtigt bereits das Lesen vorhandene Belegungen sowie die Aufträge desselben Modus. Neue Aufträge tragen `holdVersion: 2`. Unentschiedene Altaufträge bleiben vorsorglich gebunden, da ein externer Eintrag trotz fehlender Antwort möglich ist. Damit können auch frühere Fehlversuche blockieren. Solche Fälle einzeln klären. Konflikte und unlesbare Daten niemals pauschal löschen.
4. **Fehler und Freigabe** · Erst nach bestätigter Belegung Kalender schreiben. Bei unklarer Antwort denselben Vorgang wieder aufnehmen. Ein Zahlungsabbruch im Browser reicht nicht. Nach verifiziertem Endstatus und nachvollziehbarem Kalenderende nur die eigene Referenz lösen. Ein unklarer 404, etwa nach verlorener Löschantwort, kann bis zur persönlichen Klärung blockieren. Keine neue Ablaufregel für Anfragen. Bereits vergangene Mietzeiträume werden beim Umschreiben aus der aktiven Liste ausgefiltert. Auftragsdaten bleiben erhalten.
5. **Rückweg** · Schreiber stoppen, aktuellen Zustand separat sichern. Ohne Zwischenvorgänge nach Abgleich das zusammengehörige alte Paket und die vorherige Speichersicherung in getrenntem Ziel prüfen. Bei Zwischenvorgängen keine alte Sicherung über den aktuellen Bestand spielen. Die V1-Software erwartet Arrays. In einer Kopie die V2-Listen auf ihre vollständigen entries-Arrays abbilden, einschließlich neu gebundener Anfragen. Aufträge, Marker, Zahlungszuordnungen und Warteschlange erhalten. Referenzen, Zeiträume und externe Änderungen einzeln abgleichen. Die Altversion hat die ursprüngliche Lücke und schützt neue Anfragen nicht zuverlässig. Eingänge gesperrt lassen, bis eine geprüfte Korrektur freigegeben ist.

**Grenzen** · Die lokale Vergabe erfasst konkurrierende Anwendungen mit demselben Speicher. Manuelle Einträge in externen Kalendern können zwischen Abfrage und Schreiben entstehen oder zunächst unsichtbar sein. Es gibt keine verteilte Transaktion mit Google. Der Erstabgleich liest den Auftragsbestand des jeweiligen Modus, bis die Liste für die Burg geschrieben ist. Laufzeit bei großen Altbeständen, reale Migration und Rückspielprobe, konkrete Serverkonfiguration, TLS-Verbindung zum Ziel, externe Webhooks, Postfächer und Zahlungen wurden in diesem DEV-Auftrag nicht geprüft.
