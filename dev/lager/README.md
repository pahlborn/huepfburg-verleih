# Materialbedarf lokal prüfen

HB-DEV-009 · [Auftrag #39](https://github.com/pahlborn/huepfburg-verleih/issues/39) · [Fachliche Abnahmefälle](../../docs/ep-03/abnahme.md)

Im Wurzelverzeichnis des PR mit Node 24 oder 26 starten. Es genügt Node, ohne Paketinstallation oder Zugangsdaten.

```sh
node dev/lager/serve.mjs
```

[Lokale Vorschau öffnen](http://127.0.0.1:4179/). Optional eine freie Portnummer als Argument übergeben. Mit Strg+C beenden. Der Server lauscht nur auf der lokalen IPv4-Adresse, erlaubt ausschließlich GET auf die Vorschau-Dateien und hat keinen Zugang zur Anwendung. Die Beispieldaten im Repository sind fiktiv. Keine realen Vorgänge eintragen.

## Abnahmerundgang

1. **R6** startet mit einem unabhängigen Ausfall. Zwischen 11 und 14 Uhr fehlt eine Matte. Die Referenzen M und P bleiben sichtbar. Rot markiert eine Fehlmenge, Gelb einen Klärungspunkt, Grün einen rechnerisch gedeckten Abschnitt. Maßgeblich sind die Tabellenwerte.
2. **R7** zeigt Ersatz ab 15 Uhr. Das Ende auf 15 Uhr vorziehen. Der Engpass entfällt, da das Ende nicht mitzählt. Mit „Zurücksetzen“ die Ausgangswerte des Beispiels wiederherstellen.
3. **A04 und A04-S2** zeigen die Abwahl und erneute Auswahl. Die offenen Angaben zum Ballast bleiben offen. **A17, A17-E, A17-B und A17-Z** vergleichen vorgeschlagenes und geprüftes Eigenmaterial sowie erwarteten und geprüften Eingang.
4. **LAG-01 bis LAG-07** zeigen verschiedene Artikel, Inventarnummern und Teilmengen. „Artikel und Prüfungen“ aufklappen. In LAG-06 den Prüfstichtag vom 10. auf den 11. und 12. Juni 2027 ändern. Der Stichtag steuert die Restzeit im Detail. Die Verfügbarkeit richtet sich separat nach dem tatsächlichen Einsatzabschnitt.

## Auslegung und Daten

- [Katalog](catalog.mjs) trennt Lagerartikel, Mietangebote und Modellversionen. Artikelnummer und ID sind eindeutig. Neue Artikel mit denselben Regeln werden durch Datensätze ergänzt. Für Änderungen neue Versionen anlegen und alte Zuordnungen erhalten. Die Kombination aus Artikel und gleichem Verwendungszweck zählt einmal mit der größten benötigten Menge. Ausdrücklich zusätzliche Stücke addieren sich. Reine Kompatibilität erzeugt keinen Bedarf.
- [Beispiele](data.mjs) sind unabhängige Momentaufnahmen. Die elf Matten in R1–R7, eingetragenen Prüftermine, Zuordnungen, zwei Westen als Grundausstattung und alle Bestandsmengen dienen nur dem Test. Prüffreiheit der Beispielwesten und sechs Monate für die Beispieltrommel sind keine Betriebsvorgaben. Der Einzelmietpreis ist eine Stammdatenangabe, kein Zuschlag. Es wird kein Verkaufsangebot erzeugt.
- **Bestand** wird aus Zugängen gebildet. Eine leere Liste bedeutet gezählte Null, ein fehlender Eintrag unbekannten Bestand. Die Teil-ID verbindet Bindung, Zustand und Schaden. Unabhängige Schäden bekommen eigene Teilmengen. Mehrere Meldungen derselben Teilmenge sperren höchstens die größte gemeldete Menge. Einzelstücke benötigen je eine eigene ID. Gleichnamige Artikel werden nicht automatisch ausgetauscht. Ein gemeinsamer Pool verwendet dieselbe Artikel-ID.
- [Zeitrechnung](engine.mjs) teilt das Fenster bei jedem Wechsel. Grenzen sind Zeitpunkte in Europe/Berlin. Die Eingabe lehnt nicht existierende und doppeldeutige Ortszeiten ab. Ab dem Fälligkeitstag um 00 Uhr bleibt die Einheit vorsorglich zur Klärung aus der freien Menge herausgerechnet. Eine neue dokumentierte Prüfung ist ein neuer Datenstand. Ein geplantes Reparaturende oder ein erwarteter Zugang genügt nicht.
- **Gebunden** erfasst die bestehenden Referenzen außer der ersetzten eigenen Anfrage. **Ausfall** zählt nur die darüber hinaus gesperrte Menge. **Frei** ist der verbleibende nichtnegative Bestand vor der Anfrage. **Bedarf** ist der zusätzliche Bedarf nach dokumentiertem Eigenanteil. Die Fehlmenge berücksichtigt auch schon bestehende Unterdeckung. Die R-Fälle zeigen einen Belegungsplan ohne weitere Anfrage. Die Beschaffungsfrist wird nur mit beiden Vorlaufwerten berechnet.
- A05 und A17 prüfen nur die dargestellte Rechnung. Keine schreibende Pflege, reale Materialprüfung, Bestandsbewegung, Reservierung, Vergabeentscheidung oder Kommunikation. Die aktive Website bleibt unverändert.

## Automatisierte Prüfung

```sh
node --test tests/lager-*.mjs
CHROMIUM=/pfad/zu/chromium python3 tests/lager-ui.py
```

Die Browserprüfung benötigt Python mit Playwright und Chromium. Sie startet selbst einen temporären lokalen Server und prüft auch den Ausschluss anderer Dateien und schreibender Anfragen.

## Durchgängige Verfügbarkeit bei Einzelverwaltung

In **LAG-04-R1** ist je Abschnitt eine Burg frei. Bis 14 Uhr bindet A die Burg M-01, danach bindet B die Burg M-02. Für die Anfrage von 08 bis 20 Uhr bleibt kein gemeinsames Exemplar. Ende auf 14 Uhr vorziehen, um M-02 für den kürzeren Zeitraum zu sehen. In **LAG-04-R1-F** bleibt M-02 auch für den ganzen Einsatz frei. In **LAG-04-R1-U** fehlt die Zuordnung für B.

„Frei“ zählt pro Zeitabschnitt. Bei Einzelverwaltung zeigen „Zuteilbar“ und „Fehlt“ in jeder Zeile denselben Wert für die Gesamtanfrage. Die Vorschau schneidet dafür die Mengen der geeigneten, geprüften und freien Inventar-IDs aller Abschnitte. Fehlende oder widersprüchliche Zuordnungen lassen das Ergebnis offen. Ersatz muss bei fehlender durchgängiger Verfügbarkeit ab Packbeginn eingeplant werden. Mengenartikel behalten ihre abschnittsweise Rechnung. Die Anzeige möglicher IDs reserviert kein Exemplar.
