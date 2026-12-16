# Disposition für Vermieter

**Klickdummy · R01 · 16.12.2026** · [HB-DEV-015 · HB-DIS-US02](https://github.com/pahlborn/huepfburg-verleih/issues/51) · EP-03.02b · Entwurf zur Prüfung

Öffne **Disposition-DEV.html** im Browser. Der Kalender zeigt die Woche vom 7. bis 13. Juni 2027. Auf dem Smartphone wechselst du mit den Pfeilen im Wochenplan den Tag. Du arbeitest mit erfundenen Beispielen. Vormerkung, Ersatzgerät und Übergabe haben jeweils einen eigenen Testbestand. Deshalb kannst du am Freitag sechs Matten ausgeben, auch wenn am Donnerstag nur vier verfügbar sind. **Zurücksetzen** stellt den Anfangszustand wieder her. Pro Durchlauf kannst du eine telefonische Anfrage anlegen. Die Beispiele verändern weder das Lager noch den Google-Kalender. Du löst keine echte Buchung oder Zahlung aus und verschickst keine Nachrichten.

Für die **Leseansicht** hänge `#lesen` an die lokale Dateiadresse an und lade sie neu. Du kannst Vorgänge ansehen. Änderungen sind gesperrt. Das ist eine Simulation ohne Anmeldung.

## Eine telefonische Anfrage vormerken

1. Wähle bei der **Partyburg** den freien Donnerstag, 10. Juni. Prüfe Burg und Datum. Lass **Selbstabholung** ausgewählt und wähle **Vormerken**. Das Zubehör kann offenbleiben.
2. Wähle in derselben Vormerkung **Set ergänzen**. Für das Set brauchst du sechs Fallschutzmatten. Vier sind vorgemerkt, zwei fehlen. Mit **Erneut speichern** bleibt es bei vier. Wähle **Auf 3 reduzieren**. Damit wird eine frei. Wähle **Auf 4 erhöhen**. Referenz und Prüffrist bleiben gleich.
3. Probiere **Eigene Matten** oder **Zugang erwartet**. Eigene Matten zählen erst mit Eignungsnachweis für Burg und Standort. Bestellte Matten zählen erst nach Eingang, Freigabe und erneuter Vormerkung. Setze die Beispiele für die andere Variante zurück und wiederhole die ersten beiden Schritte.
4. Wähle **Frist ohne Entscheidung ablaufen lassen**. Bleibt die Entscheidung nach der regulären Prüffrist von drei Tagen aus, verlängert sich die Vormerkung jeweils um 24 Stunden. Burg und vorgemerkte Matten bleiben für die Anfrage reserviert.

## Zeiten und Konflikte lesen

Alle Zeiten gelten für Berlin. Selbstabholung und Rückgabe am Lager haben eine feste Uhrzeit. Bei Selbstabholung am 10. Juni beginnt das Packen um 08:00 Uhr. Der Kunde holt die Burg um 09:00 Uhr ab. Die Feier beginnt um 10:00 Uhr. Um 19:00 Uhr bringt er die Burg zurück. Nach der Aufbereitung ist sie planmäßig ab 21:00 Uhr wieder frei. Für Lieferung und Abholung beim Kunden gilt jeweils ein Zweistundenfenster. Die Belegung beginnt schon beim Packen. Eine verspätete Rückgabe, Reinigung, Trocknung oder ein Defekt kann den nächsten Einsatz verhindern.

- **Vollsperre** verhindert jede neue Miete, die in den gesperrten Zeitraum reicht.
- **Übergabesperre** lässt eine laufende Miete zu, wenn Ausgabe, Lieferung, Abholung und Rücknahme außerhalb der Sperre liegen. Prüfe Konflikte mit bestehenden Buchungen einzeln. Die Buchungen bleiben bestehen.
- **Clown Standard am 12. und 13. Juni** · Prüfe jede Anschlussvermietung einzeln, egal welcher Tag zuerst gebucht wurde. Voraussetzung sind die vereinbarte Rückgabe am Samstag zwischen 18 und 20 Uhr und der Beginn der Feier am Sonntag frühestens um 10 Uhr. Der zweite Kunde kann die Burg erst am Sonntag übernehmen.
- **Umbuchung** · Scheitert der Wechsel, bleibt die bisherige Buchung samt Material erhalten.

## Ein Ersatzgerät zuordnen

Öffne am Mittwoch, 9. Juni, den **Engpass** bei der **Partyburg**. Parallel ist **Clown Standard** gebucht. Bei zwei gleichzeitigen Einsätzen hat jede Burg ihre eigene Tasche. Das gemeinsame Gebläse reicht nur für einen Einsatz. Wähle **Ersatz vorschlagen**. Das Gerät bleibt zunächst frei. Wähle **Zwischenbelegung simulieren** und dann **Ersatz bestätigen**. Der Engpass bleibt bestehen. Wähle **Zwischenbelegung aufheben** und bestätige den Ersatz erneut. Jetzt gilt die Zuordnung nur für diesen Einsatz.

## Material ausgeben und zurücknehmen

Öffne am Freitag, 11. Juni, die gebuchte **Partyburg**. Wähle **Ausgabe** oder **Rückgabe**. Nutze **Alle auswählen** oder markiere einzelne Artikel. Passe die vorbelegte Menge nur für Teilmengen an. Mit **Ausgabe bestätigen** oder **Rückgabe bestätigen** übernimmst du alle markierten Positionen auf einmal. Abbrechen verändert nichts.

| Beispiel mit sechs gebuchten Matten | Noch auszugeben | Noch draußen |
|---|---:|---:|
| Vor der Ausgabe | 6 | 0 |
| Vier ausgegeben | 2 | 4 |
| Davon drei zurück | 2 | 1 |

Bei der Rückgabe zählen die tatsächlich ausgegebenen Geräte, auch wenn sich die Stückliste inzwischen geändert hat. Das gilt auch für Ersatzgeräte. Der Gesamtbestand bleibt gleich. Wähle nach der Prüfung **Kontrolle abschließen** und anschließend **Freigeben**. Erst dann ist das zurückgegebene Material wieder einsetzbar.

## Klickdummy erzeugen

Im Projektstamm mit Node.js 24 oder 26 ausführen. Die HTML-Datei läuft anschließend ohne Server.

```sh
node dev/dispo/build.mjs /tmp/Disposition-DEV.html
```

## Verwandte Anleitungen

Die [Kurzhilfe im Kalender](hilfe.html) fasst die wichtigsten Schritte zusammen. Die [Lagerverwaltung](../../docs/ep-03/hb-dev-013/handbuch.md) führt ihre Daten separat. Die [Kunden-FAQ](../../lib/faq.ts) zu Übergabe und Rückgabe erklären den Mietablauf aus Kundensicht. Die internen Beispiele gehören ausschließlich in die Vermieteransicht.
