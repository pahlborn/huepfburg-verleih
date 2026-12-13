# Dritte Prüfserie · 13.12.2026

[Vorabplan](Plan-3.md) · [Festlegung in #12](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7673430281) · [Offener Fehler #20](https://github.com/pahlborn/huepfburg-verleih/issues/20)

## PK-19 · Reguläre Stornierung

Vom bestätigten Übergabezeitpunkt 14 und 3 Kalendertage zurückgehen. Die Uhrzeit in Europe/Berlin bleibt gleich. Maßgeblich ist der Eingang der Absage. Beispiel für Übergabe am 30.03.2027 um 09:00 Uhr und 229 EUR rabattierte Miete einschließlich Zubehör. Kaution und Lieferkosten bleiben außerhalb der Basis.

| Eingang in Berlin | Anteil | Betrag |
|---|---:|---:|
| Bis einschließlich 16.03. um 09:00 Uhr | 0 % | 0,00 EUR |
| Danach bis einschließlich 27.03. um 09:00 Uhr | 50 % | 114,50 EUR |
| Danach vor Übergabe | 70 % | 160,30 EUR |

[Fristenprobe](fristen.mjs) liest die Stufen aus lib/site-config.ts. Die Zeitberechnung ist ein separates Modell. Je 30/30 auf Node 24.24.0 und 26.15.0 mit jeweils UTC und Europe/Berlin als Systemzeit. Alle vier Ausgaben bytegleich. Die beiden zusätzlichen 14-Tage-Beispiele aus Serie 2 sind ebenfalls geprüft. [Python-Referenzmodell](referenzmodell.py) nach Umstellung von PK-19 erneut 88/88. Keine Aussage zu Übergaben in der übersprungenen oder doppelten Nachtstunde, halben Cent oder Wetterfällen.

## PK-04 und PK-06 · Bestand

[MySQL-Probe](mysql-probe.mjs) auf lokalem MySQL Community 8.4.13, InnoDB, REPEATABLE READ. Je 10/10 unter beiden Node-Versionen. Bei zehn Matten waren in 40 von 40 parallelen Versuchen exakt eine vollständige Belegung mit sechs Matten und vier freie Matten nachweisbar. Mit zwölf Matten gelangen beide Buchungen. Auch bei Abbruch und Konflikt am letzten Tag blieben keine Teilbelegungen zurück.

Anfrage und Direktweg sind hier Eingabewerte für dieselbe Transaktion. Das Modell prüft die verbindliche Belegung, keine vorläufige Teilvormerkung. Die echten Handler, vorhandene Buchungsdaten und Netcup-Konfiguration fehlen in der Probe. #20 bleibt offen. Nächster Nachweis sind D05/D06 und die Kontrollfälle am isolierten Anwendungspaket mit beiden Zugangswegen und unveränderter Kalenderantwort. Keine Freigabe für Anwendung, Deployment oder Zahlung.

## Wiederholung und Rohdaten

Im Repository je Node-Version ausführen. Für die SQL-Probe eine isolierte Linux-Umgebung mit freiem Loopback-Port 33749, MySQL unter BASIS/sbin/mysqld mit erforderlichen Bibliotheken und installiertem mysql2 im lokalen PAKET verwenden. Das Skript initialisiert und entfernt ein eigenes temporäres Datenverzeichnis. Kein bestehender Datenbankzugang erforderlich.

```sh
TZ=UTC node --no-warnings docs/hb-qa-001/fristen.mjs
TZ=Europe/Berlin node --no-warnings docs/hb-qa-001/fristen.mjs
python3 docs/hb-qa-001/referenzmodell.py
node docs/hb-qa-001/mysql-probe.mjs "$BASIS" "$PAKET"
```

K-Fälle je Zeile mit Übergabetag und Grenztag um jeweils 09:00 Uhr inklusive UTC-Versatz, Abweichung vom Grenzzeitpunkt in Sekunden und Stornobetrag in Cent. Danach folgen die S-Fälle. Identische Ausgaben je Versuchsanordnung einmal abgebildet.

```text
K01 2027-07-10+02 2027-06-26+02 -1 0
K02 2027-07-10+02 2027-06-26+02 0 0
K03 2027-07-10+02 2027-06-26+02 1 11450
K04 2027-07-10+02 2027-07-07+02 -1 11450
K05 2027-07-10+02 2027-07-07+02 0 11450
K06 2027-07-10+02 2027-07-07+02 1 16030
K07 2027-03-30+02 2027-03-16+01 -1 0
K08 2027-03-30+02 2027-03-16+01 0 0
K09 2027-03-30+02 2027-03-16+01 1 11450
K10 2027-03-30+02 2027-03-27+01 -1 11450
K11 2027-03-30+02 2027-03-27+01 0 11450
K12 2027-03-30+02 2027-03-27+01 1 16030
K13 2027-11-02+01 2027-10-19+02 -1 0
K14 2027-11-02+01 2027-10-19+02 0 0
K15 2027-11-02+01 2027-10-19+02 1 11450
K16 2027-11-02+01 2027-10-30+02 -1 11450
K17 2027-11-02+01 2027-10-30+02 0 11450
K18 2027-11-02+01 2027-10-30+02 1 16030
K19 2028-01-02+01 2027-12-19+01 -1 0
K20 2028-01-02+01 2027-12-19+01 0 0
K21 2028-01-02+01 2027-12-19+01 1 11450
K22 2028-01-02+01 2027-12-30+01 -1 11450
K23 2028-01-02+01 2027-12-30+01 0 11450
K24 2028-01-02+01 2027-12-30+01 1 16030
K25 2028-03-02+01 2028-02-17+01 -1 0
K26 2028-03-02+01 2028-02-17+01 0 0
K27 2028-03-02+01 2028-02-17+01 1 11450
K28 2028-03-02+01 2028-02-28+01 -1 11450
K29 2028-03-02+01 2028-02-28+01 0 11450
K30 2028-03-02+01 2028-02-28+01 1 16030
{ v: '8.4.13', iso: 'REPEATABLE-READ' }
S01 Anfrage Anfrage OK
S02 Anfrage Direkt OK
S03 Direkt Anfrage OK
S04 Direkt Direkt OK
S05 20/20 OK
S06 OK
S07 OK
S08 OK
S09 OK
S10 OK
```
