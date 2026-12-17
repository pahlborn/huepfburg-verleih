# HB-DEV-020 · Belastungsbefund aus HB-DEV-018/019 · R01

17.12.2026 · EP-03 · Fachrolle Belastungsdiagnose bei Atlas1-A · [Auftrag #66](https://github.com/pahlborn/huepfburg-verleih/issues/66) · [Ausgangsbefund #62](https://github.com/pahlborn/huepfburg-verleih/issues/62#issuecomment-7796045794). Ziel unverändert. Kann der Betreiber die bestätigte Partyburg nach dem Speichern unter Last korrekt wiederfinden?

Unveränderter Baum `60faa8a4901fbbc43e1514f9a7e32d5192deec18` aus #64 `10a90a5` und #65 `4e56598` über `0f64aef`. Beide lokalen Kopien mit je 409 Git-Blobs abgeglichen. Nur synthetische Daten auf privaten lokalen InnoDB-Instanzen. MariaDB 11.8.9, Node 24.24.0 und 26.15.0, Chromium 153.0.8010.0. Keine Aussage über MySQL 8.4.13.

## Messung und Ergebnis

Externer Preload im Node-Kalenderdienst. Der Beobachter erfasst den HTTP-Eingang bis zum Abschluss der Antwort auf Serverseite, das IN_TRANS-Statusbit des Treibers nach BEGIN und nach COMMIT oder ROLLBACK sowie die Laufzeit des Sperr-SELECT inklusive Transport und Scheduling. Letztere ist eine Obergrenze für die interne Sperrwartezeit. Die Messung selbst erzeugt Zusatzlast. Linux MemAvailable ist eine Schätzung für den gesamten Rechner mit 9,73 GiB. CPU-Zeit und maximaler RSS betreffen die beobachteten Kalenderprozesse, ohne Browser und Datenbank. Zeiten in Europe/Berlin. Dauerangaben in Millisekunden. Werte 0 liegen unter der Auflösung der Uhr.

| Lauf | Beginn | MemAvailable min. GiB | CPU s / RSS max. MiB | Gate p95 / max. | HTTP p95 / max. | HTTP-Kommandos | Ergebnis |
|---|---|---:|---:|---:|---:|---:|---|
| Einzeln 24 | 07:32:23 | 5,45 | 23,9 / 165 | 1 / 2 | 155 / 241 | 223 | bestanden |
| Einzeln 26 | 07:33:20 | 4,90 | 20,9 / 221 | 1 / 2 | 128 / 344 | 223 | bestanden |
| Parallel 1 · 24 | 07:34:25 | 0,83 | 32,8 / 162 | 2 / 31 | 374 / 2383 | 223 | bestanden |
| Parallel 1 · 26 | 07:34:25 | 0,84 | 28,0 / 195 | 3 / 16 | 383 / 1313 | 223 | bestanden |
| Parallel 2 · 24 | 07:36:08 | 0,88 | 36,6 / 159 | 1 / 86 | 424 / 1804 | 223 | bestanden |
| Parallel 2 · 26 | 07:36:08 | 0,88 | 10,1 / 197 | 4 / 12 | 383 / 5123 | 69 | Browserabbruch bei Rückkehr aus dem Lager |

Jeder vollständige Lauf ergab 214 Commits und neun Rollbacks einschließlich sechs Vorschauen und drei erwarteten abgewiesenen Kontrollen. Je sechs Referenzen und lokale Effekte vor und nach Ausgabe, Rückgabe und Freigabe vom Browserlauf per SQL geprüft. Parallel 1 kombinierte beide Browser, Builds und die Fehlerproben. Parallel 2 kombinierte beide Browser mit getrennten race18-Prozessen ab 07:36:24 sowie zwei Builds und retry19 ab 07:36:32. Beide Builds mit Typprüfung, beide Prozesssuiten mit je 8/8 und retry19 bestanden. Keine Zeitgrenze geändert.

### Vierter Vorgang · Partyburg mit Lieferung

Plan und Bestätigung waren in allen sechs Läufen nach dem Commit korrekt lesbar. Die erste Nachfrage zeigte jeweils dieselbe Referenz mit Version 2 und held, danach Version 3 und booked. Unter Parallel 2 waren bei der ersten Abfrage nach Bestätigung nur 0,91 bzw. 0,89 GiB MemAvailable übrig.

| Lauf | Commit bis Beginn des ersten Reads nach Plan / Read-Dauer | Nach Bestätigung / Read-Dauer |
|---|---:|---:|
| Einzeln 24 | 109 / 67 | 89 / 65 |
| Einzeln 26 | 104 / 50 | 90 / 53 |
| Parallel 1 · 24 | 259 / 191 | 918 / 106 |
| Parallel 1 · 26 | 232 / 72 | 102 / 70 |
| Parallel 2 · 24 | 331 / 484 | 278 / 146 |
| Parallel 2 · 26 | 322 / 149 | 259 / 245 |

**Isolierter Befund bei Node 26.** In Parallel 2 endeten 65 Transaktionen mit Commit und vier mit Rollback. Nach erfolgreicher Bestätigung, erneutem Lesen und erfolgreicher Lagerabfrage erwartete [ablauf19_test.py Zeile 206](https://github.com/pahlborn/huepfburg-verleih/blob/4e565986e02f68a6a411145e72438db01bd887dd/dev/kalender/ablauf19_test.py#L206) beim Rücksprung binnen 5000 ms den Dialog. Sichtbar blieb „Kalender wird geladen …“. Der Kalenderaufruf Nr. 69 dauerte bereits serverseitig 5123 ms. Eingang 07:36:47,262, Transaktionsbeginn 47,297, Sperre erhalten 47,298, Worker einschließlich SQL von 47,299 bis 52,367, Commit 52,382 mit inaktivem Transaktionsbit, HTTP 200 abgeschlossen 52,385. Insgesamt 24 SQL-Aufrufe. Die Verzögerung lag überwiegend innerhalb der Ausführungszeit des Workers. Der Anteil von Datenbank, CPU und Scheduling ist damit nicht weiter aufgelöst. Serverabschluss beweist keine Browserzustellung.

**Wiederholung.** Auf demselben Node-26-Quellstand ab 07:37:32 mit zusätzlicher Messung der HTTP-Eingänge im externen Beobachter erneut alle sechs Wege einschließlich Rücksprung, Ausgabe, Rückgabe und SQL-Abgleich erfolgreich. Bei 223 Kommandos HTTP p95 263 ms, Maximum 578 ms, Gate p95 1 ms und Maximum 37 ms. Der Vergleich war kein erneuter identischer Hochlastlauf.

**Isolierter Vorschlag an B.** Beim Rücksprung vor dem Klick die Beobachtung der konkreten Kalenderantwort einrichten. HTTP- und Fachstatus und die Referenz im geladenen Zeitraum prüfen, danach Dialog und Version. Separat die Gesamtlaufzeit ausweisen und langsame Antworten kennzeichnen. Keine pauschale Timererhöhung. Zuvor gemeldetes STORAGE, fehlender Status direkt nach plan und Chromium-Absturz traten in diesen Läufen nicht spontan auf. Die historische Ursache bleibt offen. Keine Lastfreigabe.

### Erzwungene Fehler

Unter Node 24 und 26 nach plan und confirm jeweils die Commit-Antwort gezielt unterdrückt. UNKNOWN wurde zurückgegeben, obwohl die unabhängige SQL-Verbindung die neue Version sah. Anschließend die Leseverbindung absichtlich vor dem ersten Fach-SELECT getrennt. Ergebnis STORAGE. Die Wiederholung mit demselben Schlüssel gab denselben Auftrag zurück. Zehn Tabellen einschließlich Folgeaufträgen, Log und ETags blieben identisch. Bei blockierter Gate-Zeile kam nach 3009 bzw. 3034 ms BUSY. Sechs gleichzeitig wartende Leser wurden in der Prozessliste beobachtet und sahen nach Aufhebung der Sperre denselben gebuchten Stand. Die Injektion zeigt ein mögliches Fehlerbild. Sie erklärt nicht rückwirkend den früheren Fehler.

## Wiederholung

Messskripte aus #66 außerhalb des unveränderten Prüflings halten. Für jede Laufzeit ein eigenes Verzeichnis des Vorgängerbaums nach lokaler InnoDB-Anleitung bauen und die zugehörigen HB_DEV_PACKAGE, HB_MARIADB_BASE, ESBUILD und CHROMIUM setzen. Im Stamm dieser Kopie mit absolutem Pfad zu den Skripten ausführen.

```bash
set -eu
: "${TOOLS:?Verzeichnis der drei Messskripte}"
probe=$(mktemp -d)
HB_TRACE20="$probe/trace.jsonl" NODE_OPTIONS="--import=file://$TOOLS/trace20.mjs" \
  python -u dev/kalender/ablauf19_test.py innodb
node "$TOOLS/trace-report20.mjs" "$probe/trace.jsonl"
node --test "$TOOLS/load20.mjs"
```

Für den zweiten Lastvergleich beide Browserläufe zugleich starten. Nach der zweiten Buchung die Prozesssuiten in getrennten Instanzen starten, nach der dritten Buchung zwei separate Builds und eine weitere unabhängige Antwortverlustprobe. Nicht auf eine feste Speicherauslastung hin auffüllen. Das Ergebnis ist abhängig von der konkreten Konkurrenzlast. Bei Abbruch die bis dahin vorhandene Spur getrennt auswerten. Der Reporter soll bei unvollständiger Fallzahl fehlschlagen. Keine Rohprotokolle mit lokalen Prozesskennungen veröffentlichen.

### Argus · Zeitüberschreitung beim Verbindungsaufbau

Zusätzliche isolierte Gegenprobe mit `node "$TOOLS/stall20.mjs"` im unveränderten Prüfling. Nach einer bestätigten Partyburg mit Lieferung wurde die Node-Ereignisschleife beim Aufbau der nächsten Leseverbindung absichtlich angehalten. Bei 500 ms Pause blieb das Ergebnis unter Node 24/26 korrekt. Bei 3300 ms meldete der Treiber ETIMEDOUT und der Dienst STORAGE nach 3301 bzw. 3302 ms vor der Transaktion. Ohne Pause war dieselbe Version 3 unmittelbar wieder lesbar. Identische Bestätigung, zehn unveränderte Tabellen. Hier ist ein reproduzierbarer Mechanismus belegt. Für den historischen Fehler fehlt diese Treiberspur. Als getrennte Nacharbeit käme eine gezielte Wiederholung ausschließlich des belegbar vor Transaktionsbeginn fehlgeschlagenen Lesezugriffs infrage. Keine Änderung der Vorgänger oder ihrer Zeitgrenzen.
