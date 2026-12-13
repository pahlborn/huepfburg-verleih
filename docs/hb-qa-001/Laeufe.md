# DEV · Isolierte Zusatzprüfung A · 13.12.2026

Historischer Lauf auf Stand bd58340. Für PK-19 gilt inzwischen die [dritte Prüfserie](Serie-3.md) mit Berliner Kalendertagen.
Plan vorab um 13:00:18 CET. Erster Lauf um 13:00:53 CET. Commit 1681c3dbf9da74abb600484f5d428ce7a721e05e, unverändertes Paket des Prüfblocks R. Worker SHA-256 945fd69d70dbffbb8579f4e777a35ce8c31c1c9e9f844cf4453a0d9586882e26. Je 6 von 7 Ausführungen im ersten vollständigen Lauf unter Node 24.24.0 und 26.15.0 bestanden. Es handelt sich um dieselben sieben Fälle je Laufzeit. Getestet wurden Paket-Handler mit SQLite im Speicher, lokal simuliertem Google-Kalender, Mollie und Mailtransport. Keine realen Vorgänge.

| Fall | Eingabe und Prüfkriterium | Ergebnis beider erster Läufe |
|---|---|---|
| PK-02-P | Anfrage, 169 EUR, nur eine Referenz, eine Reservierung, Eingang an beide Empfänger, keine Zahlung | Bestanden |
| PK-02-N | Antwort verwerfen und denselben POST wiederholen. Keine doppelte Reservierung, kein weiterer SMTP-Aufruf | Bestanden |
| PK-03-N | SMTP 451 nur beim Vermieter. Fehler dauerhaft zuordnen und bei manuellem Wiederanstoß nur Vermietermail unter derselben Message-ID erneut senden | Bestanden für diesen manuellen Ablauf. Datenbankstatus „Vor Übergabe abgewiesen“, nur Versandstatus der Kundenmail in der Antwort. Keine automatische Nachverfolgung belegt. |
| PK-04-N.1 | Direktaufruf zuerst gestartet, konkurrierende Anfrage, reguläres Lesen. Wiederholung des Verlierers muss HTTP 409 liefern | Bestanden. Ein Checkout, ein Termin |
| PK-04-N.2 | Anfrage zuerst gestartet, konkurrierender Direktaufruf, reguläres Lesen. Wiederholung des Verlierers muss HTTP 409 liefern | Bestanden. Zwei Eingangsmails, ein Termin |
| PK-04-N.3 | Direktaufruf gewinnt, veraltete leere Kalenderliste bei erneutem Anfrageversuch | Bestanden. HTTP 409, ein Checkout, ein Termin |
| PK-04-N.4 | Anfrage gewinnt, veraltete leere Kalenderliste bei erneutem Direktversuch | **Fehler**. Erst 200/409, dann 200 statt 409. Zwei reservierte Aufträge und zwei Kalenderereignisse derselben Burg am selben Tag, ein direkter Checkout und zwei Anfrage-Mails. |

Bei Parallelität kann der Sieger von der Startreihenfolge abweichen. Maßgeblich ist im Log die Kombination directWon=false und stale=true. Drei zusätzliche isolierte Aufrufe unter Node 24 ergaben bei einmaligem Anfragesieg denselben Fehler und bei zwei Direktsiegen den erwarteten Konflikt. Das Ergebnis belegt eine fehlende Sperre unter simulierter veralteter Kalenderantwort. Es belegt keine Verzögerung bei Google und keine zweite abgeschlossene Zahlung.

Belegstellen im Commit: worker/service.js L92–104 sperrt je Burg während der Reservierung. worker/google-calendar.js L72–80 setzt die zusätzliche Sperre nur für den Direktweg in TEST, L144–161 prüft und schreibt den Kalender. worker/service.js L86–90 beantwortet Anfragen mit dem Status der Kundenmail. deploy/netcup/payment-runtime.mjs L8–19 verarbeitet die Zahlungswarteschlange. Automatische Eskalation beim Ausfall der Vermietermail bleibt offen.

Vor Freigabe den identischen Konkurrenzversuch in beiden Gewinnrichtungen unabhängig vom Kalenderlesestand absichern und erneut prüfen. Kein Eingriff erfolgt.

## D · Geordnete Zweitversuche

Plan D · Unverändertes Paket 1681c3d, frische synthetische Fixture je Fall. Vor Ausführung festgeschrieben.
PK-04-N.D01–08 · Erst Auftrag 1 vollständig speichern, dann zweite Referenz für identische Burg und identischen Zeitraum. Alle vier geordneten Paare aus Anfrage und Direktweg, jeweils mit aktuellem und künstlich leerem Kalenderlesestand. Erste Antwort 200, zweite 409, eine Reservierung und ein Ereignis. Zweiter Vorgang hat keine neue Mail oder Zahlung.
PK-04-P.D09 · Zwei unabhängige Anfragen an aufeinanderfolgenden Tagen 30 und 31, beide 200 und zwei Ereignisse. Technische Abgrenzung, keine fachliche Logistikfreigabe.
PK-01-N.D10 · Ausfall der Kalenderliste mit 503, keine Zahlung oder Reservierung.
PK-05-N.D11 · 1 Cent unter vereinbartem Preis. Abweisung vor Seiteneffekten.
PK-03-P.D12 · Eine Anfrage ergibt genau zwei Eingangsmails mit gleicher Referenz.
PK-31-N.D13 · Fehlende Testkalender-ID. Abweisung vor Zahlung, Versand und Kalenderanlage.

### Node 24.24.0

~~~
✔ PK-04-N.D01 Anfrage → Anfrage leer=false (218.1911ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 0, 2
✔ PK-04-N.D02 Anfrage → Direkt leer=false (14.53392ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 0, 2
✔ PK-04-N.D03 Direkt → Anfrage leer=false (14.159453ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✔ PK-04-N.D04 Direkt → Direkt leer=false (11.685528ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✖ PK-04-N.D05 Anfrage → Anfrage leer=true (12.208488ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 200, 2, 2, 0, 4
✖ PK-04-N.D06 Anfrage → Direkt leer=true (10.467454ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 200, 2, 2, 1, 2
✔ PK-04-N.D07 Direkt → Anfrage leer=true (8.212105ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✔ PK-04-N.D08 Direkt → Direkt leer=true (9.253566ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✔ PK-04-P.D09 getrennte Tage (12.655588ms)
Kalender lesen: Google-Kalender nicht erreichbar
✔ PK-01-N.D10 Kalenderfehler (6.92989ms)
✔ PK-05-N.D11 falscher Preis (7.021505ms)
✔ PK-03-P.D12 zwei Eingangsmitteilungen (7.815455ms)
✔ PK-31-N.D13 keine Testkalender-ID (6.278254ms)
ℹ tests 13
ℹ suites 0
ℹ pass 11
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
~~~

### Node 26.15.0

~~~
✔ PK-04-N.D01 Anfrage → Anfrage leer=false (222.173418ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 0, 2
✔ PK-04-N.D02 Anfrage → Direkt leer=false (18.150565ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 0, 2
✔ PK-04-N.D03 Direkt → Anfrage leer=false (28.482309ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✔ PK-04-N.D04 Direkt → Direkt leer=false (43.000045ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✖ PK-04-N.D05 Anfrage → Anfrage leer=true (15.776015ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 200, 2, 2, 0, 4
✖ PK-04-N.D06 Anfrage → Direkt leer=true (16.415957ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 200, 2, 2, 1, 2
✔ PK-04-N.D07 Direkt → Anfrage leer=true (14.146766ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✔ PK-04-N.D08 Direkt → Direkt leer=true (17.665201ms)
ℹ HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = 409, 1, 1, 1, 0
✔ PK-04-P.D09 getrennte Tage (12.972281ms)
Kalender lesen: Google-Kalender nicht erreichbar
✔ PK-01-N.D10 Kalenderfehler (5.276821ms)
✔ PK-05-N.D11 falscher Preis (8.304967ms)
✔ PK-03-P.D12 zwei Eingangsmitteilungen (11.007224ms)
✔ PK-31-N.D13 keine Testkalender-ID (5.148729ms)
ℹ tests 13
ℹ suites 0
ℹ pass 11
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
~~~

# Prüfblock R · lokale Regression

DEV · 13.12.2026 · Europe/Berlin · Plan vor Ausführung 12:59:03, Abschluss gegen 13:01 Uhr. Referenz ist der geprüfte Checkout von GitHub main.
1681c3dbf9da74abb600484f5d428ce7a721e05e

Plan R vor Lauf anhand der unten gehashten Testquellen fixiert. Kein Quellcode, Test oder Versionsstand im Projekt geändert. Kein Deployment. Ausgeführt mit synthetischen Testdaten, SQLite im Speicher, simuliertem Google, Mollie und SMTP. Reale Datenbank, Dienste, Zustellung, Zahlungsberechtigung, Stornogebühr und Erstattung sind nicht belegt.

## B01–B03 · bestanden
Frozen Install mit pnpm 12.3.4, Next.js-Export und Worker, separate Typprüfung tsc --noEmit --incremental false, Paketierung und npm ci --omit=dev mit npm 11.21.3 unter Node 24.24.0 erfolgreich. Prüfsummen SHA-256 dieses Prüflaufs vor npm ci
~~~
63be4dbfedbdf280f537a824504148a01025fd6c5fa4e5f14512269fd7190718  hbr.tar
945fd69d70dbffbb8579f4e777a35ce8c31c1c9e9f844cf4453a0d9586882e26  hbr-package/booking-site.mjs
~~~
## B04 · tests/booking.mjs
Je 40/40 identische synthetische Pakettests unter Node 24.24.0 und 26.15.0 bestanden, 0 übersprungen. Die TC-Kennungen der 42-fälligen Ausgangsmatrix überlappen sich. Das Paket deckt Teilaspekte ab, kein Nachweis von 42 bestandenen Prozessfällen. Die 41. Prüfung aus der Diagnose in PR #15 ist nicht Teil dieses geprüften main.
~~~
✔ Paket · Preis, Belegung, Reservierung, Checkout und Bestätigung
✔ Netcup-Startdatei verlangt MySQL mit Zertifikats- und Hostnamenprüfung
✔ TC-003/004 · parallele Buchungen und erneute Prüfung nach Belegung
✔ TC-005 · Eingang der Anfrage ohne Direktzahlung
✔ TC-009/012 · offener Gesamtstatus trotz Fehlversuch, danach bezahlt
✔ TC-014/015/035 · pending sperrt zweiten Start bis paid
✔ TC-014/015/035 · pending sperrt zweiten Start bis expired
✔ TC-014/015/035 · timeout sperrt zweiten Start bis paid
✔ TC-014/015/035 · authorized sperrt zweiten Start bis paid
✔ TC-014/015/035 · authorized sperrt zweiten Start bis canceled
✔ TC-014/015/035 · unexpected sperrt zweiten Start bis paid
✔ TC-011/013/019/020/021/029/036 · failed, Neubuchung, spätes Ereignis
✔ TC-011/013/019/020/021/029/036 · canceled, Neubuchung, spätes Ereignis
✔ TC-011/013/019/020/021/029/036 · expired, Neubuchung, spätes Ereignis
✔ TC-016 · nur Webhook ohne Browserrückkehr, dann Statusaufruf
✔ TC-027 · zwei Webhooks und Rückkehr gleichzeitig
✔ TC-028 · Ausfall nach Zahlungsanlage bei Speicherung von test/checkout/
✔ TC-028 · Ausfall nach Zahlungsanlage bei Speicherung von test/mollie/
✔ TC-028 · Webhook allein ordnet die Zahlung nach fehlgeschlagenem Checkout-Insert zu
✔ TC-028 · Idempotenzgrenze 59 Minuten, Versatz -1 ms
✔ TC-028 · Idempotenzgrenze 59 Minuten, Versatz 0 ms
✔ TC-028 · Idempotenzgrenze 59 Minuten, Versatz 1 ms
✔ TC-030 · Abweichung bei Betrag verhindert Bestätigung
✔ TC-030 · Abweichung bei Währung verhindert Bestätigung
✔ TC-030 · Abweichung bei Referenz verhindert Bestätigung
✔ TC-030 · Abweichung bei Modus verhindert Bestätigung
✔ TC-031 · Kalenderänderung bei paid vorübergehend nicht möglich
✔ TC-031 · bezahlte Reservierung im Kalender verschwunden, dann wiederhergestellt
✔ TC-031 · bezahlte Reservierung im Kalender transparent, dann wiederhergestellt
✔ TC-031 · bezahlte Reservierung im Kalender andere Burg, dann wiederhergestellt
✔ TC-021/031 · paid nach DELETE mit HTTP 503
✔ TC-021/031 · paid nach DELETE mit verlorener Antwort
✔ TC-032/033 · nur abgelehnten SMTP-Auftrag wiederholen (EDNS)
✔ TC-032/033 · nur abgelehnten SMTP-Auftrag wiederholen (EMESSAGE)
✔ TC-034 · fehlende SMTP-Antwort nach Übergabe (ETIMEDOUT DATA)
✔ TC-034 · fehlende SMTP-Antwort nach Übergabe (ETIMEDOUT CONN)
✔ TC-034 · fehlende SMTP-Antwort nach Übergabe (ECONNECTION CONN)
✔ TC-021/031 · interne Freigabe scheitert, danach expired
✔ TC-021/031 · interne Freigabe scheitert, danach paid
✔ Testkalender · ungültige oder gemischte Konfiguration blockiert vor jedem externen Aufruf
~~~
## B05 · tests/payment-ui.py
Chromium 141.0.7390.0, 390 px, statischer Export mit lokal vorgegebenen Zahlungsstatus. Alle acht Anzeigen und Linkregeln bestanden.
~~~
open OK
pending OK
authorized OK
unknown OK
failed OK
canceled OK
expired OK
paid OK
~~~
## B06 · tests/cart-ui.py
Originaltest zweimal fehlgeschlagen. Bei 1440 px, Zeile 87 ist unmittelbar nach Tab auf die Entfernen-Schaltfläche eine Outline von mindestens 2 px gefordert. Bei diesem Lauf brach der Test vor den mobilen Fällen ab.

### B06-D · Zusatzdiagnose
Separate Kopie außerhalb des Repositorys mit Messung direkt und nach 350 ms. Beide Male :focus-visible aktiv, initial 0 px, später 3 px. Die ursprüngliche Assertion nach Wartezeit und die folgenden Schritte bei 1440, 390 und 320 px bestanden. Separat auf 390 und 320 px gestartete unveränderte mobile Testfunktion bestand ebenso. Originalstatus bleibt fehlgeschlagen. Empfehlung für spätere Prüfung ist eine zustandsbasierte, zeitlich begrenzte Assertion und der Abgleich auf sofortige Fokussichtbarkeit.

## Testquellen des Laufs
~~~
febbe601cff81a44b8691fca56c96c4d4c98541b718f68359806243d793cf17f  tests/booking.mjs
c71c9dc81c53961ce82a552168921d32b1d1b4a1c864ca7e3e53a690a9eb455d  tests/payment-ui.py
b984880e96b169d86c14c96e8c84db2e71a8a57a5c0e2cf27cec9a246221e13a  tests/cart-ui.py
~~~

## M · Vereinfachte Referenzregeln

In Cent und Sekunden. Die Modellnummern sind zusätzliche Beispiele, kein Integrationstest. Zahlungen sind fiktive Zustandswechsel. Die Modellprüfung hat keine Netzwerkschnittstelle.

|ID|Eingabe|Soll|Ist|Modell|
|---|---|---|---|---|
| PK-01-P.M1 | free | select | select | OK |
| PK-01-N.M1 | unreachable | stop | stop | OK |
| PK-02-P.M1 | submit | 1 hold | 1 hold | OK |
| PK-02-N.M1 | submit submit | 1 hold | 1 hold | OK |
| PK-03-P.M1 | submit | client owner | client owner | OK |
| PK-03-N.M1 | submit reject retry | client owner | client owner | OK |
| PK-04-P.M1 | submit new | 2 | 2 | OK |
| PK-04-N.M1 | submit conflict | 1 | 1 | OK |
| PK-05-P.M1 | 19900 3000 4000 15000 41900 | accept | accept | OK |
| PK-05-N.M1 | 19900 3000 4000 15000 41899 | stop | stop | OK |
| PK-06-P.M1 | 6 6 | reserve | reserve | OK |
| PK-06-N.M1 | 6 4 | review 2 | review 2 | OK |
| PK-07-P.M1 | submit | hold | hold | OK |
| PK-07-N.M1 | submit expire | notice | notice | OK |
| PK-08-P.M1 | submit approve | link | link | OK |
| PK-08-N.M1 | submit reject approve | released | released | OK |
| PK-09-P.M1 | submit approve open | 1 | 1 | OK |
| PK-09-N.M1 | submit approve expire open | 0 | 0 | OK |
| PK-10-P.M1 | direct | setup | setup | OK |
| PK-10-N.M1 | unsupported | stop | stop | OK |
| PK-11-P.M1 | direct accept | mandate/0 | mandate/0 | OK |
| PK-11-N.M1 | direct decline | no contract | no contract | OK |
| PK-12-P.M1 | paypal accept | mandate/0 | mandate/0 | OK |
| PK-12-N.M1 | paypal decline | no contract | no contract | OK |
| PK-13-P.M1 | accept confirm | confirmed/0 | confirmed/0 | OK |
| PK-13-N.M1 | confirm | blocked | blocked | OK |
| PK-14-P.M1 | A B | B | B | OK |
| PK-14-N.M1 | A A | review | review | OK |
| PK-15-P.M1 | valid | silent | silent | OK |
| PK-15-N.M1 | invalid | internal | internal | OK |
| PK-16-P.M1 | confirmed 5 0 | 1 | 1 | OK |
| PK-16-N.M1 | cancelled 5 0 | 0 | 0 | OK |
| PK-17-P.M1 | invalid | optional | optional | OK |
| PK-17-N.M1 | unknown | none | none | OK |
| PK-18-P.M1 | free | new | new | OK |
| PK-18-N.M1 | busy | original | original | OK |
| PK-19-P.M1 | 1209600 19900 | 0 | 0 | OK |
| PK-19-N.M1 | 1209599 19900 | 9950 | 9950 | OK |
| PK-19-P.M2 | 259200 19900 | 9950 | 9950 | OK |
| PK-19-N.M2 | 259199 19900 | 13930 | 13930 | OK |
| PK-20-P.M1 | 3000 4000 0 | 3000 | 3000 | OK |
| PK-20-N.M1 | 6500 4000 1000 | 4000 | 4000 | OK |
| PK-21-P.M1 | available 9950 0 | 9950 | 9950 | OK |
| PK-21-N.M1 | unknown 9950 0 | review | review | OK |
| PK-22-P.M1 | verified 19900 1500 9000 | 9400 | 9400 | OK |
| PK-22-N.M1 | unknown 19900 0 0 | review | review | OK |
| PK-23-P.M1 | cash | cash | cash | OK |
| PK-23-N.M1 | start cash | pending | pending | OK |
| PK-24-P.M1 | start paid | paid | paid | OK |
| PK-24-N.M1 | start fail | unpaid | unpaid | OK |
| PK-25-P.M1 | start paid paid | 1 | 1 | OK |
| PK-25-N.M1 | start wrong | 0 | 0 | OK |
| PK-26-P.M1 | ok | done | done | OK |
| PK-26-N.M1 | unknown | review | review | OK |
| PK-27-P.M1 | inspected | free | free | OK |
| PK-27-N.M1 | wet | hold | hold | OK |
| PK-28-P.M1 | 15000 0 | 15000 | 15000 | OK |
| PK-28-N.M1 | 15000 17000 | review | review | OK |
| PK-29-P.M1 | verified | pay | pay | OK |
| PK-29-N.M1 | missing | review | review | OK |
| PK-30-P.M1 | refunded | done | done | OK |
| PK-30-N.M1 | pending | review | review | OK |
| PK-31-P.M1 | test test test | allow | allow | OK |
| PK-31-N.M1 | test live test | stop | stop | OK |
| PK-32-P.M1 | owner current | allow | allow | OK |
| PK-32-N.M1 | helper stale | stop | stop | OK |
| PK-09-P.M2 | submit approve open open | 1 | 1 | OK |
| PK-09-N.M2 | submit reject open | 0 | 0 | OK |
| PK-16-P.M2 | confirmed 5 0 | 1 | 1 | OK |
| PK-16-N.M2 | confirmed 5 1 | 0 | 0 | OK |
| PK-17-P.M2 | invalid | optional | optional | OK |
| PK-17-N.M2 | valid | none | none | OK |
| PK-20-P.M2 | 3000 4000 1000 | 2000 | 2000 | OK |
| PK-20-N.M2 | 0 4000 0 | 0 | 0 | OK |
| PK-21-P.M2 | available 9950 19900 | -9950 | -9950 | OK |
| PK-21-N.M2 | missing 9950 0 | invoice | invoice | OK |
| PK-23-P.M2 | cash start | cash | cash | OK |
| PK-23-N.M2 | start paid cash | paid | paid | OK |
| PK-24-P.M2 | start fail cash | cash | cash | OK |
| PK-24-N.M2 | start authorized | pending | pending | OK |
| PK-25-P.M2 | start paid old | 1 | 1 | OK |
| PK-25-N.M2 | start timeout start | 0 | 0 | OK |
| PK-28-P.M2 | 15000 3000 | 12000 | 12000 | OK |
| PK-28-N.M2 | 15000 -500 | review | review | OK |
| PK-30-P.M2 | refunded | done | done | OK |
| PK-30-N.M2 | failed | review | review | OK |
| PK-32-P.M2 | owner current | allow | allow | OK |
| PK-32-N.M2 | owner stale | stop | stop | OK |
