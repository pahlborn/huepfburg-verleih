# TEL-01 · Wann bitten wir um einen Anruf?

HB-DEV-019 · EP-03 mit PK-07 · 17.12.2026 · [F01 in #63](https://github.com/pahlborn/huepfburg-verleih/issues/63) · [Vorbefund in #36](https://github.com/pahlborn/huepfburg-verleih/issues/36#issuecomment-7777134866) · [Prüfstand vor der Änderung](https://github.com/pahlborn/huepfburg-verleih/blob/0f64aef0bc4ce7832746336ec2c54619b4e4bf32/dev/kalender/tel01/README.md).

Die Kundin oder der Kunde soll auf der Eingangsseite und in den Nachrichten denselben nächsten Schritt erkennen. Eine Wunschzeit ist keine Zusage. Die Uhrzeiten für Selbstabholung und Rückgabe bzw. die Zeitfenster für Lieferung und Abholung beim Kunden sind noch abzustimmen.

## Welche Nachricht gilt?

Die Eingangsseite verwendet die Anrufbitte aus der Bestellantwort (`callRequested`). Sie hängt vom laufenden Prüfverfahren ab. Der Browser rechnet weder Fristen noch den Materialbedarf nach. Eine übermittelte Telefonnummer steht direkt bei der Bitte. Seit [HB-DEV-021](https://github.com/pahlborn/huepfburg-verleih/issues/67) läuft für eine unverbindliche Anfrage keine Reservierungsfrist. Der Kunde erhält den Hinweis auf die ausstehende Prüfung und den weiterhin buchbaren Termin. Auch eine eigene Absicherung auf Hartfläche bleibt auf diesem Weg. Bei weniger als drei Kalendertagen bis zur gewünschten Übergabe bitten Seite und Eingangsnachricht um einen Anruf. Diese Bitte löst keine Vormerkung aus. Die lokale Nachricht liegt im DEV-Ausgang.

Die Eingangsbestätigung nennt den Wunsch und die offene Abstimmung. Bei einer kurzfristigen Rückfrage folgt wie bisher eine eigene Nachricht mit der Anrufbitte. Verzögert sich die Prüfung, erinnert die Folgemail bei einer solchen Rückfrage an den Anruf. Wer sie bereits geklärt hat, braucht nicht erneut anzurufen. Ohne Anrufbedarf bleibt die Information erhalten, dass gerade nichts zu tun ist.

## Sollfälle für die lokale Prüfung

Beispiel mit Selbstabholung der Mini-Zirkus am 10. Juni 2027, Eingang am 8. Juni 2027 um 10 Uhr in Berlin. Übergabestunde 10, zwei Stunden Vorbereitung. Für die Folgemail beträgt die Prüffrist in diesem Beispiel 24 Stunden.

| Untergrund und Wunsch | Anruf bei Eingang auf Seite und per Mail | Anrufhinweis nach 24 Stunden |
|---|---|---|
| Anderer Untergrund, vormittags | Ja | Keine Folgemail |
| Rasen, nach telefonischer Absprache | Ja | Ja |
| Rasen, vormittags | Nein | Nein |
| Hartfläche ohne Set 2, vormittags | Ja | Keine Folgemail |
| Hartfläche mit Set 2, vormittags | Ja | Keine Folgemail |

Für reguläre Vormerkungen und Altvorgänge bleibt die Frist bei drei Kalendertagen. Die Uhrprobe vergleicht beide Fristen und prüft das Verhalten an der Vorbereitungsgrenze. Am Beispieltermin hat die Vorbereitung Vorrang vor der regulären Verlängerung. Die Gegenprobe mit Set 2 betrifft ausschließlich den Kundenhinweis im isolierten Bestellmodul. Sie erteilt keine Freigabe zur Materialbindung. Im gemeinsamen Dispositionsdienst bleibt die automatische Bindung bei ungeklärtem Ballastbedarf gesperrt.

## Reproduktion

Je Laufzeit im Projektstamm nach dem Bau der Kundenseite und der Installation der Paketabhängigkeiten ausführen. `PAKET` bezeichnet den absoluten Pfad zum entpackten Testpaket desselben Builds, `CHROMIUM` den absoluten Browserpfad. Playwright wird für Node.js und Python benötigt.

~~~sh
set -eu
export CHROMIUM
export V="$(mktemp -d)"
echo "$V"
node dev/kalender/tel01/clock.mjs
python dev/kalender/tel01/probe.py "$PAKET"
for t in tel16 a04 a04-rights review-clock review-delivery
do
  node "tests/$t.mjs" "$PAKET"
done
~~~

Die Browserprobe prüft bei 360 und 1366 Pixeln den unveränderten Formularinhalt gegen den gebauten Bestellhandler. Für jeden Fall vergleicht sie Referenz, Prüfstatus, Anrufbitte, Nummer und Folgemail. Die Prüffälle in `tests/tel16.mjs` ergänzen den Weg ohne konfigurierte Rufnummer und prüfen den wiederholten Fristlauf. Die Bildschirmfotos in `V` enthalten synthetische Referenzen. Terminleser, Speicherung, Kalender, Zahlungsadapter und Mailtransport sind lokale Testkomponenten. Es gibt keine externe Zustellung oder Zahlung.
