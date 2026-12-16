# TEL-01 · Vorbefund zu HB-DEV-017

Sentinel · 16.12.2026 · EP-03 · #36 und #56 · bestehender Kundenweg auf f94e8b6a59cd9b539404d302e0350a22b68ed628, vor Änderungen in #55/#56.

**Befund bestätigt.** Die Bestellantwort fordert bei anderem Untergrund und bei Rasen mit „Nach telefonischer Absprache“ zum Anruf auf. Die Eingangsseite zeigt diese Aufforderung in beiden Fällen nicht. Der lokale Versand erhält sie. Bei einer auf 24 Stunden verkürzten Prüffrist sendet der Dienst nach einem Tag auch bei ausstehendem Anruf „Sie müssen nichts weiter tun.“ Dieser zweite Befund betrifft zusätzlich die Eigenabsicherung. Bei der Standardfrist von drei Tagen tritt im Beispiel die Vorbereitungsgrenze früher ein. Die 24-Stunden-Mail ist daher kein Nachweis eines Fehlers unter Standardkonfiguration.

| Abholung Mini-Zirkus · 10. Juni 2027 | Anruf in Antwort und lokaler Mail | Angezeigt |
|---|---|---|
| Anderer Untergrund, vormittags | Ja | Nein |
| Rasen, nach Absprache | Ja | Nein |
| Rasen, vormittags | Nein | Nein |
| Hartfläche ohne Set 2, vormittags | Ja | Ja |
| Hartfläche mit Set 2, vormittags | Nein | Nein |

Die Oberfläche prüft zusätzlich zur Anrufanforderung das Merkmal der Eigenabsicherung in components/booking/booking-panel.tsx. Das Uhrmodul worker/review-clock.js erzeugt den Entwarnungstext pauschal bei Verlängerung. Die fachliche Entscheidung über die gewünschte Korrektur liegt bei der Projektleitung.

## Reproduktion

In beiden gebauten Projektstämmen ausführen. Pfade anpassen. Node 24.24.0 und 26.15.0, Chromium 153.0.8010.0, Playwright 1.62.0. Der Export out und das installierte Testpaket gehören zum selben Build.

~~~sh
V=$(node -p 'process.versions.node.split(".")[0]')
mkdir -p "$D/$V"
node "$D/clock.mjs"
CHROMIUM="$BROWSER" V="$V" python "$D/probe.py" "$PAKET"
for t in a04 a04-rights review-clock
do
  node "tests/$t.mjs" "$PAKET"
done
~~~

D ist das Verzeichnis der drei Prüfdateien. BROWSER ist der Chromium-Pfad und PAKET das entpackte Testpaket. Die Anfrage wird am 8. Juni 2027 um 10 Uhr Berlin mit Übergabestunde 10, zwei Stunden Vorbereitung und 24 Stunden Prüffrist ausgelöst. Die isolierte Uhrprobe vergleicht 24 Stunden mit der Standardfrist. Der Browser übergibt den unveränderten Formularinhalt an den paketierten Bestellhandler über tests/fixture.mjs. Dessen tatsächliche Antwort geht an die Seite. Nach 24 Stunden ruft der Test review-tick auf. Der Terminlesezugriff ist simuliert. SQLite im Speicher, Kalender, Zahlungsadapter und Mailtransport sind lokale Testkomponenten. Keine externe Zustellung, keine reale Zahlung. Je Fall eigene Datenbank. Die Bildschirmfotos enthalten zufällige synthetische Referenzen.

Je Laufzeit 5 Fälle bei 360 und 1366 px, 10 Uhrvarianten und zusätzlich 31/31 bestehende Tests in a04, a04-rights und review-clock. In allen fünf Varianten blieb die Anfrage offen, die Bestellantwort lieferte dieselbe Referenz wie die Bestätigung, es gab keinen Zahlungsstart. Bei Entnahme von Set 2 wechselte die Zahlungsart auf Anfrage, der direkte Weg war gesperrt. Die bestehenden Tests prüfen auch den direkten Altaufruf. Die Browserprobe protokolliert Abweichungen zwischen Antwort, Anzeige und Mail als Beobachtung. Ihr Exitcode allein ist kein Abnahmeurteil.
