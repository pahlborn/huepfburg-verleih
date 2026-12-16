# Vorprüfung 2 · Doppelreservierung, Kasse und Fristen

Historischer Lauf auf Stand bd58340. Für PK-19 gilt inzwischen die [dritte Prüfserie](Serie-3.md) mit Berliner Kalendertagen.

**Ergebnis vom 13.12.2026 · Keine Anwendungsfreigabe.** [Prüfplan](Pruefplan-2.md) und [Zahlungsplan](zahlung/Plan.md) beschreiben die Kriterien. Der Stand in main bleibt unverändert. Die zwei Fehler aus [#20](https://github.com/pahlborn/huepfburg-verleih/issues/20) sind in der Anwendung weiter reproduzierbar.

## 1 · Belegung unabhängig vom Kalenderlesestand prüfen

| Lauf je Version | Node 24.24.0 | Node 26.15.0 |
|---|---|---|
| Unverändertes DEV-Paket mit D01–D13 | 11/13, D05 und D06 fehlgeschlagen | 11/13, D05 und D06 fehlgeschlagen |
| Derselbe Aufruf über vorgelagerte SQLite-Probe | 13/13 | 13/13 |
| G07, zwei Startreihenfolgen mit der Paket-Fixture | 2/2 | 2/2 |
| G01–06 und G09 mit isoliertem Speicher | 7/7 | 7/7 |
| G08, zwei Prozesse mit unabhängigen Verbindungen | 20/20 Runden | 20/20 Runden |

**Aussage.** Eine atomar angelegte lokale Vormerkung kann in diesen Versuchen verhindern, dass die zweite Buchung bei veralteter Kalenderlesung überhaupt angelegt wird. Der 409 im Gegenversuch stammt vom vorgeschalteten Prototyp. Der produktive Handler wurde nicht geändert. Die Ergebnisse enthalten keine tatsächlichen Google- oder MySQL-Zugriffe.

Die Probe legt pro Versuch vor dem Aufruf eine Sperre an. Bei unklarer Rückmeldung bleibt sie bestehen. G04 demonstriert, dass die Sperre nach Schließen und Öffnen der Datenbank noch wirksam ist. Das ist keine vollständige Wiederherstellungslogik. G02 bestätigt nur die einmalige Wirkung, keine vollständige Rekonstruktion einer ursprünglichen HTTP-Antwort. Die Tests G01–06, G08 und G09 verwenden vereinfachte Aufträge. SQLite serialisiert die Schreiber. Die Sperrwirkung eines MySQL-Betriebs mit mehreren gleichzeitigen Anfragen ist separat zu beweisen.

**Vor einer Umsetzung erforderlich**

1. In einem getrennten MySQL-Versuch dieselben Konflikte und die gleichzeitige Reservierung aller benötigten Zubehörmengen nachstellen. Erst serverseitig validieren. Pro mehrtägiger Buchung müssen alle benötigten Bestände zusammen gesichert werden. Die Probe prüft nur Burgen für inklusive Datumsintervalle.
2. Bestehende Buchungen, Wartungsblöcke und offene Anfragen vor einem Wechsel abgleichen. Eine leere lokale Tabelle darf keine bereits vermietete Burg freigeben.
3. Sperre und Bearbeitungsauftrag dauerhaft zusammen sichern. Netzwerkzugriffe außerhalb der kurzen Transaktion. Bei Absturz, abgelaufener Frist oder unklarem Zahlungsstatus internen Abgleich mit Zuständigkeit und Erinnerung vorsehen. Keine unbegrenzte unbemerkte Blockade. Freigabe nur mit passender Referenz und geprüftem Zustand.
4. Erneute Ausführung mit identischer Referenz muss in der Anwendung den ursprünglichen Vorgang liefern. Status 400 ist nur in D11 eindeutig folgenlos. Ein HTTP-Code allein rechtfertigt im Betrieb keine Freigabe.
5. [#20](https://github.com/pahlborn/huepfburg-verleih/issues/20) bleibt bis zum Nachweis im tatsächlich betroffenen System offen.

## 2 · Zahlungszustände

Die [13 lokalen Zahlungsfälle](zahlung/Ergebnis.md) sind bestanden, darunter 50 gleichzeitige Versuche von Barzahlung und digitalem Einzug. Im Modell entstand je Runde genau eine lokale Verbuchung. Drei übereinstimmende verspätete Erfolgsmeldungen nach Barzahlung erzeugten zusammen genau einen offenen Klärungsfall. Eine tatsächliche Doppelbelastung beim Anbieter kann nur durch den Anbieterabgleich geklärt werden. Hier erfolgte weder eine echte Belastung noch eine automatische Rückzahlung.

Die nächste externe Teststufe erfordert die passenden TEST-Voraussetzungen in [#5](https://github.com/pahlborn/huepfburg-verleih/issues/5) und [#19](https://github.com/pahlborn/huepfburg-verleih/issues/19). Ein lokaler Mandatsstatus sagt nichts über die Unterstützung durch ein Händlerkonto aus.

## 3 · Stornofristen

T01–T06 lesen die Werte aus lib/site-config.ts und wenden sie im Prüfskript auf 229 EUR Mietbasis an. Bei konstantem UTC-Versatz stimmen alle sechs Ergebnisse. An der 14-Tage-Grenze entstehen eine Sekunde vor, genau auf und eine Sekunde nach dem Stichtag 0,00 / 0,00 / 114,50 EUR. An der 3-Tage-Grenze sind es 114,50 / 114,50 / 160,30 EUR.

| Beispiel mit Übergabe und Absage jeweils um 09 Uhr in Europe/Berlin | Dauer | Rechnung nach vollen Stunden | Rechnung nach gleicher Ortszeit 14 Tage zuvor |
|---|---:|---:|---:|
| 20.03. bis 03.04.2027 | 335 Stunden | 114,50 EUR | 0 EUR |
| 23.10. bis 06.11.2027 | 337 Stunden | 0 EUR | 0 EUR |

Die Staffel bleibt unverändert. Empfehlung zur Auslegung der in Tagen benannten Fristen ist die gleiche lokale Uhrzeit. Vor Automatisierung ist die Zeitbasis ausdrücklich festzulegen. Das Beispiel prüft weder eine produktive Stornofunktion noch die Wetterregel.

## 4 · Wiederholung

Aus dem Repository-Stamm. Das lokale Paket muss bereits nach Projektanleitung aus dem unveränderten Stand 1681c3d erstellt und eingerichtet sein. Das Testprogramm setzt dieselbe Fixture-Version voraus. Das Ergebnis der Kontrollgruppe ist absichtlich rot. Die Auswertung erwartet genau diese beiden Fehler für den Vorher-Nachher-Vergleich. Nach einem späteren Fix muss ein eigenständiger grüner Regressionstest das geänderte Produkt prüfen.

```sh
node --no-warnings docs/hb-qa-001/belegungsprobe.mjs /pfad/zum/lokalen-paket
TZ=Europe/Berlin node --no-warnings docs/hb-qa-001/fristen.mjs
python3 docs/hb-qa-001/zahlung/probe.py
CHROMIUM=/pfad/zu/chromium python3 docs/hb-qa-001/fokustest.py
```

Worker SHA-256 im Gegenversuch 945fd69d70dbffbb8579f4e777a35ce8c31c1c9e9f844cf4453a0d9586882e26. Der erste Hilfsaufruf des Belegungsversuchs übergab das Paketverzeichnis fälschlich als Testdatei, danach enthielt die IPC-Auswertung zusätzliche leere Werte. Beide Probleme wurden nur im Testtreiber korrigiert. Die Sollkriterien blieben unverändert.

## 5 · Protokoll D und G

Identische Ausgabe beider Laufzeiten.

```text
Kontrolle ok 1 - PK-04-N.D01 Anfrage → Anfrage leer=false
ok 2 - PK-04-N.D02 Anfrage → Direkt leer=false
ok 3 - PK-04-N.D03 Direkt → Anfrage leer=false
ok 4 - PK-04-N.D04 Direkt → Direkt leer=false
not ok 5 - PK-04-N.D05 Anfrage → Anfrage leer=true
not ok 6 - PK-04-N.D06 Anfrage → Direkt leer=true
ok 7 - PK-04-N.D07 Direkt → Anfrage leer=true
ok 8 - PK-04-N.D08 Direkt → Direkt leer=true
ok 9 - PK-04-P.D09 getrennte Tage
ok 10 - PK-01-N.D10 Kalenderfehler
ok 11 - PK-05-N.D11 falscher Preis
ok 12 - PK-03-P.D12 zwei Eingangsmitteilungen
ok 13 - PK-31-N.D13 keine Testkalender-ID
Versuch ok 1 - G07 Start direkt=true
ok 2 - G07 Start direkt=false
ok 3 - PK-04-N.D01 Anfrage → Anfrage leer=false
ok 4 - PK-04-N.D02 Anfrage → Direkt leer=false
ok 5 - PK-04-N.D03 Direkt → Anfrage leer=false
ok 6 - PK-04-N.D04 Direkt → Direkt leer=false
ok 7 - PK-04-N.D05 Anfrage → Anfrage leer=true
ok 8 - PK-04-N.D06 Anfrage → Direkt leer=true
ok 9 - PK-04-N.D07 Direkt → Anfrage leer=true
ok 10 - PK-04-N.D08 Direkt → Direkt leer=true
ok 11 - PK-04-P.D09 getrennte Tage
ok 12 - PK-01-N.D10 Kalenderfehler
ok 13 - PK-05-N.D11 falscher Preis
ok 14 - PK-03-P.D12 zwei Eingangsmitteilungen
ok 15 - PK-31-N.D13 keine Testkalender-ID
G01 OK
G02 OK
G03 OK
G04 OK
G05 OK
G06 OK
G08 OK 20/20
G09 OK
```

## 6 · Warenkorb

W01 scheiterte erneut bei 1440 px in tests/cart-ui.py, Zeile 87. Bei W02 wurde im ersten geladenen Warenkorb nur im Testbrowser die Liste der animierten Eigenschaften für Warenkorbschaltflächen auf Text- und Hintergrundfarbe beschränkt. Keine erweiterte Wartezeit, unveränderte Mindestbreite 2 px. Drei Läufe mit jeweils 1440, 390 und 320 px vollständig bestanden. Die eigentliche Fokusprüfung findet auf dem Desktop statt. Mobil prüft der Lauf die Touchbedienung. Der erste Aufruf der Hilfskopie wurde vor W02 wegen mehrerer Navigationsstellen korrigiert. Der Originaltest bleibt rot. Empfehlung für spätere Umsetzung ist die gezielte Einschränkung der Transition an der betroffenen Schaltfläche mit anschließender Wiederholung des unveränderten Tests.
