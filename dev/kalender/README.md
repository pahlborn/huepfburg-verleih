# Dispositionskalender für Vermieter

[HB-DEV-017 · EP-03](https://github.com/pahlborn/huepfburg-verleih/issues/56) · R01 · 16.12.2026 · Lokale Entwicklungsversion

Verwende ausschließlich erfundene Daten. Kalender und Lager arbeiten mit demselben lokalen Bestand. Gespeicherte Änderungen bleiben nach dem Neustart erhalten. Es gibt keinen externen Versand, keine Zahlungen und keinen Abgleich mit dem Google-Kalender.

## Starten

Verwende Node.js 24 oder 26 und esbuild. Führe diesen Befehl im Projektstamm aus. Ersetze die Pfade durch den Speicherort von esbuild und die lokale Testdatenbank.

```sh
ESBUILD=/pfad/esbuild LAGER_ROLE=owner node dev/kalender/server.mjs /pfad/zur/datenbank.sqlite 8788
```

Öffne [den Kalender](http://127.0.0.1:8788/) im Browser. Lass das Terminal geöffnet. Mit **Strg+C** beendest du den Dienst. Verwende beim nächsten Start dieselbe Datenbankdatei. Für den Lesemodus starte den Dienst mit `LAGER_ROLE=read`. Die Rollen dienen der lokalen Prüfung. Eine Anmeldung ist nicht eingerichtet.

## Einen Tag finden

Die Pfeile am Wochenplan wechseln die Woche, die Pfeile am **Tagesablauf** den Tag. Mit dem Datumsfeld springst du direkt zum gewünschten Termin. **Heute** führt zum aktuellen Tag des lokalen Dienstes. Unter **Alle Vorgänge dieser Woche** findest du die Vorgänge für den angezeigten Zeitraum. **Offene Punkte** zeigt unter anderem Engpässe und ausstehende Rückgaben.

## Eine Anfrage bearbeiten

**Online** · Öffne die Anfrage im Kalender. Vergleiche Referenz, Prüffrist, Übergaben und Material mit dem ursprünglichen Vorgang. Lege dafür keine neue Anfrage an.

**Telefon** · Wähle **Telefonanfrage** oder das **+** bei der gewünschten Burg. Prüfe Datum und Uhrzeiten unter **Zeiten anpassen**. Markiere **Lieferung** und **Abholung beim Kunden** jeweils nur für die vereinbarte Fahrt. Das Zubehör kann zunächst offenbleiben. **Vorschau** prüft den Termin. Erst mit **Vormerken** hältst du die Burg für die Anfrage frei.

**Zubehör** · Öffne dieselbe Referenz und wähle **Zubehör bearbeiten**. Markiere für das Mattenbeispiel **Set 1 mit Fallschutzmatten**. Trage die Anzahl ein, die du jetzt vormerken willst. Brauchst du sechs Matten und merkst vier vor, fehlen noch zwei. Wiederholtes Speichern derselben Menge belegt keine weiteren Matten. Änderst du die Vormerkung auf drei, wird eine frei. Prüfe vor einer Erhöhung erneut die Verfügbarkeit.

**Engpass** · Eigene Matten des Kunden zählen erst mit Eignungsnachweis für Burg und Standort. Bestelltes Material zählt erst nach Eingang, Kontrolle und Freigabe. Ein Ersatzvorschlag hält kein Gerät frei. Ist es bei der Bestätigung inzwischen belegt, bleibt der Engpass offen. Bestätigter Ersatz gilt nur für diesen Einsatz.

**Entscheidung** · Prüfe vor der Zusage, ob das gesamte benötigte Material abgedeckt ist. Die Prüffrist betrifft deine Entscheidung. Bei Fristablauf bleibt die Entscheidung offen und das Material vorgemerkt.

**Lager** · Öffne **Lagerverwaltung** direkt aus einem Vorgang. Mit **Zurück zum Vorgang** gelangst du wieder zu derselben Referenz. Prüfe die verbindliche Belegung im Kalender.

## Zeiten und Sperren prüfen

Alle Zeiten gelten für Berlin. Plane für Selbstabholung und Rückgabe am Lager die genaue Uhrzeit ein. Für Lieferung und Abholung beim Kunden gilt jeweils ein Zweistundenfenster. Die Burg ist vom Packbeginn bis zur erneuten Einsatzbereitschaft belegt. Berücksichtige auch verspätete Rückgaben, Reinigung, Trocknung und Defekte.

- Eine **Vollsperre** verhindert neue Mieten, deren Mietzeit in die Sperre fällt.
- Bei einer **Übergabesperre** kann eine Miete über den gesperrten Zeitraum laufen, wenn sämtliche Übergaben außerhalb liegen. Kläre Konflikte mit vorhandenen Buchungen einzeln.
- Prüfe bei einer **Anschlussvermietung am Wochenende** die Rückgabe am Samstag zwischen 18 und 20 Uhr, den Beginn der Feier am Sonntag frühestens um 10 Uhr sowie Aufbereitung, Personal und Transport. Die zweite Übergabe darf erst am Sonntag stattfinden.
- Scheitert eine **Umbuchung**, bleiben der bisherige Termin und die zugeordneten Artikel erhalten.

## Ausgeben und zurücknehmen

Öffne in der Buchung **Ausgabe** oder **Rückgabe**. Nutze **Alle auswählen** oder markiere einzelne Artikel. Passe die vorbelegte Menge nur für Teilmengen an. Bestätige die Auswahl einmal für alle markierten Positionen. Abbrechen ändert nichts.

| Beispiel mit sechs Matten | Noch auszugeben | Noch draußen | Zurück |
|---|---:|---:|---:|
| Vor der Ausgabe | 6 | 0 | 0 |
| Vier ausgegeben | 2 | 4 | 0 |
| Drei zurückgenommen | 2 | 1 | 3 |

Bei der Rückgabe zählen die tatsächlich ausgegebenen Exemplare einschließlich Ersatz. Dokumentiere unter **Kontrolle** die Reinigung, Trocknung und Prüfung der zurückgegebenen Artikel. Wähle anschließend **Freigabe** für die wieder einsatzbereiten Artikel. Ausgabe und Rücknahme verändern den Gesamtbestand nicht.

## Wenn etwas schiefgeht

- **Stand geändert** · Lade den aktuellen Vorgang und prüfe deine Auswahl erneut. Eine andere Person kann zwischenzeitlich Artikel oder Mengen geändert haben.
- **Speicherung ungewiss** · Lass den Dialog offen. Stelle die Verbindung wieder her und prüfe die Referenz. **Stand abgleichen** sendet denselben Auftrag erneut. War er noch nicht gespeichert, wird er jetzt ausgeführt. Lege dafür keinen neuen Vorgang an.
- **Daten nicht geladen** · Prüfe, ob der lokale Dienst läuft. Aus einer fehlgeschlagenen Abfrage lässt sich keine Verfügbarkeit ableiten.

Weitere Hinweise findest du in der [Lageranleitung](../../docs/ep-03/hb-dev-013/handbuch.md). Das frühere [Offline-Beispiel](../dispo/README.md) verwendet eigene Testfälle. Seine Eingaben werden nicht in den Kalender übernommen.
