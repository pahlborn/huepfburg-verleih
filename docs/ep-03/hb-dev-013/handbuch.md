# Lagerverwaltung für Vermieter

**Lokale Entwicklungsversion** · Verwende nur erfundene Daten. Die Anwendung speichert bestätigte Änderungen auf deinem Rechner. Sie verschickt keine Nachrichten und reserviert kein Material.

## Das Lager öffnen

Entpacke das Paket und öffne in diesem Ordner ein Terminal. Du brauchst Node.js 24 oder 26. Wähle einen der beiden Starts.

| Start | Befehl | Datei im aktuellen Ordner |
|---|---|---|
| Mit Beispieldaten | `node start.mjs beispiel` | `lager-beispiel.sqlite` |
| Eigenes Testlager, beim ersten Start leer | `node start.mjs leer` | `lager-leer.sqlite` |

Öffne die angezeigte Adresse im Browser. Standardmäßig ist das [127.0.0.1:8787](http://127.0.0.1:8787/). Ist der Port belegt, kannst du zum Beispiel `node start.mjs leer 8788` verwenden. Lass das Terminal während der Arbeit geöffnet.

Mit **Strg+C** beendest du den Dienst im Terminal. Starte ihn später aus demselben Ordner mit demselben Befehl. „leer“ bezeichnet die eigene Datei und löscht keine vorhandenen Einträge. Die einzelne HTML-Datei des früheren Klickdummys R02 speichert keine Änderungen.

| Anzeige | Was du tun kannst |
|---|---|
| Noch keine Artikel | Am gewählten Stichtag ist das Lager leer. Wähle **Artikel anlegen**. |
| Keine Treffer | Wähle **Alle Artikel zeigen** und prüfe den Stichtag. |
| Das Lager konnte nicht geladen werden | Prüfe, ob der lokale Lagerdienst läuft. Lade die Daten erneut. Der Bestand lässt sich aus dieser Meldung nicht ablesen. |

## Artikel und Bestände erfassen

1. Gib dem Artikel einen Namen und eine eigene Artikelnummer. Wähle die Einheit und entscheide, ob du einzelne Exemplare oder eine Menge verwaltest.
2. Prüfe deine Angaben in der Vorschau und speichere den Artikel.
3. Erfasse den Bestand getrennt. Wähle **Bewegung erfassen** und **Zugang**, wenn Material eingetroffen ist. Gib Datum, Menge und Grund an. Bei Einzelstücken braucht jedes Exemplar eine eigene Inventarnummer.
4. Ist sicher, dass du kein Stück besitzt, wähle **Nullbestand bestätigen**. Solange du den Bestand noch nicht erfasst hast, bleibt er unbekannt.

Ein Zugang, den du nur ankündigst, erhöht die verfügbare Menge noch nicht. Auch ein Sollbestand löst keinen Zugang aus.

**Einzelstücke finden.** Über die Artikelnummer findest du den Artikel, über die Inventarnummer ein bestimmtes Exemplar. Änderst du die Inventarnummer, bleibt der Verlauf mit dem Exemplar verbunden. Für ein weiteres Einzelstück wählst du einen Zugang mit neuer Inventarnummer. Eine Korrektur um +1 würde das vorhandene Exemplar verdoppeln.

**Mengen verteilen.** Gib unter **Lagerplätze ändern** für jeden Platz die dort liegende Menge an. Von elf Matten können zum Beispiel sechs in der Garage und fünf im Anhänger liegen. Muss eine dieser Matten zur Reparatur, trenne zuerst ein Stück als Teilmenge ab. Ändere dann nur den Zustand dieser Teilmenge.

## Speichern und wiederöffnen

Wähle **Änderungen prüfen**. Prüfe in der Vorschau vor allem Datum, Vorzeichen und betroffene Position. **Abbrechen** verwirft den Entwurf. Nach **Speichern** warte auf die Bestätigung.

So kannst du den Verlauf mit einem neuen Mengenartikel ausprobieren. Wähle für den Zugang das Datum der Artikelanlage. Erfasse die beiden weiteren Bewegungen an den Folgetagen. Wähle jeweils einen Stichtag, der die Bewegung einschließt.

| Tag | Bewegung | Grund | Bestand nach Bestätigung |
|---|---|---|---|
| 1 | Zugang von 12 Stück | Einkauf | 12 |
| 2 | Abgang von 2 Stück | Entsorgung | 10 |
| 3 | Korrektur um +1 | Beim Abgang wurde ein Stück zu viel erfasst | 11 |

Beende den Lagerdienst und starte ihn mit derselben Datei erneut. Öffne die Anwendung in einem neuen Browserfenster. Suche den Artikel und prüfe Stichtag und Verlauf. Du solltest drei Bewegungen und elf Stück sehen. Zeigt die Anwendung einen früheren Stand, prüfe zuerst das Datum und die gewählte Datei.

### Wenn die Bestätigung fehlt

Eine unterbrochene Verbindung kann die Antwort verhindern, obwohl die Änderung schon gespeichert ist. Lass die Eingabe geöffnet. Wähle **Stand prüfen** und vergleiche die angezeigten Mengen mit deiner Änderung. Wähle anschließend **Vorgang erneut senden**. Damit erhältst du die Bestätigung auch dann, wenn die erste Übermittlung bereits erfolgreich war. Lege keine zweite Bewegung an. Die Wiederholung der Korrektur im Beispiel lässt den Bestand bei elf Stück.
Falls die erneute Bestätigung scheitert, kannst du nach dem Abgleich **Gelesenen Stand übernehmen** wählen. Dabei wird nichts erneut gesendet. Die letzte Änderung bleibt unbestätigt. Prüfe den Verlauf, bevor du weiterarbeitest.

### Wenn die Anwendung die Änderung ablehnt

- **Zu hoher Abgang.** Prüfe die Menge auf der gewählten Position und das Datum. Eine andere Teilmenge kann auf einem anderen Platz liegen.
- **Fehlende Schreibberechtigung.** Die Änderung wurde abgewiesen. Kläre, ob du für diese Aufgabe Schreibzugriff hast.
- **Ungültige Eingabe.** Korrigiere das angegebene Feld und prüfe die Vorschau erneut.

## Mengen und Warnungen verstehen

Öffne **Zeitraum und Bestandsstichtag**, wähle die Daten und bestätige mit **Anzeigen**. Wähle dann unter **Beispiel für den Mietzeitraum** eine Belegung oder **Eigenen Bedarf prüfen**. Mit **Bedarf prüfen** siehst du die Auswirkungen auf die Verfügbarkeit. Diese Vorschau löst keine Buchung aus.

| Anzeige | Bedeutung |
|---|---|
| Gesamtbestand | Erfasste Menge einschließlich vermieteter Stücke. Auch ein defektes Stück kann zum Bestand gehören. |
| Sollbestand | Dein Planwert. Sechs Matten, zwei Westen und ein Windmesser als Soll verändern weder die tatsächliche Menge noch den Mindestbestand. |
| Einsatzbereit | Technisch verwendbare Stücke mit erfüllten Prüfanforderungen. Auch einsatzbereite vermietete Stücke zählen mit. |
| Mindestbestand | Optionale Warnschwelle für die einsatzbereite Menge. Bei genau erreichter Schwelle oder ohne Schwelle erscheint keine Mindestwarnung. |
| Mindestens frei | Die kleinste freie Menge während des gewählten Mietzeitraums. Null freie Stücke können bedeuten, dass der gesamte Bedarf genau gedeckt ist. |
| Größte Fehlmenge | Die höchste Zahl fehlender Stücke im Zeitraum. Die Karte zeigt den ersten Engpass. Ein späterer Engpass kann größer sein. |

**Beispiel für eine Mindestwarnung.** Wähle **Mindestbestand · 5 vermietet** und öffne nach der Bedarfsprüfung die Reservematte (Z-09). Sieben Matten liegen im Lager, fünf sind vermietet. Alle zwölf sind einsatzbereit. Bei einem Mindestbestand von zwölf gibt es keine Warnung. Setze unter **Zustand ändern** die Teilmenge mit einem Stück auf **Defekt**. Nun sind nur noch elf einsatzbereit. Die Warnung erscheint auch ohne Engpass. Sie verschwindet, sobald wieder zwölf Matten einsatzbereit sind.

**Beispiel für einen Engpass.** Vergleiche **R1 · Ohne Ausfall** und **R6 · Mit Ausfall**. Am 10. Juni 2027 benötigen Mini-Zirkus und Partyburg zusammen elf Matten. In R1 sind von 9 bis 14 Uhr alle elf belegt. In R6 fällt zusätzlich von 11 bis 14 Uhr eine Matte aus. Öffne den Engpass, um Belegung und Defekt getrennt zu sehen. Bei der Rückkehr zur Liste bleibt deine Suche erhalten.

## Prüftermine und Nutzung

Der **Bestandsstichtag** bestimmt, welche Prüfungen bereits gelten. Eine am 11. Juni erfasste Prüfung mit Prüfdatum 11. Juni ersetzt den früheren Nachweis für den 10. Juni nicht. Die **Verfügbarkeit** berücksichtigt den jeweiligen Stand während des Mietzeitraums. Zeiten gelten in Berlin. Das Ende des Zeitraums zählt nicht mehr mit.

- **Ungeklärt** bedeutet, dass die Prüfpflicht noch offen ist. **Prüffrei** bedeutet, dass ausdrücklich keine regelmäßige Prüfung vorgeschrieben ist.
- Bei einer Zeitregel wählst du Tage oder Monate. Für Einzelstücke kannst du zusätzlich oder ausschließlich die Zahl der Vermietungen oder Miettage begrenzen. Bei zwei Grenzen gilt die zuerst erreichte.
- Wähle beim betroffenen Artikel **Nutzung erfassen**. Trage für das Exemplar den ersten und letzten Miettag ein. Eine Nutzung zählt nur bei tatsächlicher Ausgabe. Bei einer Grenze von zwei Vermietungen kann ein geprüftes Gerät nach der zweiten Vermietung erst nach erneuter bestandener Prüfung wieder frei werden.
- Ein fester Turnus setzt ein dafür zugelassenes Prüfverfahren voraus. Andernfalls bestimmt der tatsächliche Prüftag den nächsten Termin. Erinnerungsabstände gibst du in Tagen vor der Fälligkeit an. Die Hinweise gelten nur lokal.
- Eine bestandene Prüfung behebt keinen Defekt. Umgekehrt kann ein funktionsfähiges Gerät wegen einer fälligen Prüfung gesperrt sein. Ausgemusterte Exemplare behalten ihren Prüfverlauf und erscheinen nicht mehr im aktiven Prüfbedarf.

## Stand und Quellen

HB-DEV-013 · Handbuch R01 · 16.12.2026 · LEXA · EP-03 / HB-LAG-Z01 und HB-LAG-US04 R01 · zur Prüfung

Erste gemeinsame Bedienanleitung gemäß [Auftragsgrundlage R02](https://github.com/pahlborn/huepfburg-verleih/blob/b3f636ff65bb268279d5f220d7e750fa550a77f4/docs/ep-03/lagerpflege-auftrag-r02.md). Die [Anleitung des Klickdummys R02](../../../dev/lager-ui/README.md) beschreibt flüchtige Eingaben und simulierte Bewegungen. Die [Journalanleitung R02](../hb-dev-010/README.md) beschreibt die technische Speicherung und Prüfregeln. Hier werden beide Abläufe für die lokale Pflege zusammengeführt. Die [Kundenfragen](../../../lib/faq.ts) behandeln den Mietvorgang und bleiben unverändert. [Prüfung und Abnahme in #47](https://github.com/pahlborn/huepfburg-verleih/issues/47).
