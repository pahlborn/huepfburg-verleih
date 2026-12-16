# Lagerpflege · Fachreferenz und Gestaltungsrahmen R01

16.12.2026 · Atlas-0-4 · HB-DEV · Ziel V1.0.0 · Erste gemeinsame Fassung nach PR #41, Basis [4d76319](https://github.com/pahlborn/huepfburg-verleih/commit/4d763199767633d3a0e633d1472caa064b707519). Peter hat die parallele Ausarbeitung von HB-DEV-010 und HB-DEV-011 am 16.12.2026 bestätigt. Kein Release. Keine abgenommene Ansicht der schreibenden Pflege vorhanden.

## Ziel unverändert · HB-LAG-Z01 R01

Initiative Vermietbetrieb · Kapitel Lagerverwaltung · führendes Epic EP-03. Als Vermieter will ich Bestände je Artikel, Exemplar oder Teilmenge nachvollziehbar pflegen und erkennen, was zum gewählten Zeitpunkt einsatzbereit ist und wo im Mietzeitraum Material fehlt. Grundlage sind [#39](https://github.com/pahlborn/huepfburg-verleih/issues/39) einschließlich Beschlüssen 1–9 und 11–13, [#36](https://github.com/pahlborn/huepfburg-verleih/issues/36) und [A02](abnahme.md). Entscheidung 10 bleibt offen. Verbindliche Reservierung, Kundenseite, Kalenderübertragung, externe Daten und Rechteverwaltung sind ausgeklammert.

- HB-LAG-US01 R01 · EP-03.01b · HB-DEV-010 · Als Vermieter will ich Artikel und Bewegungen erfassen und den Bestand für einen zurückliegenden Stichtag mit seiner Herkunft rekonstruieren. Abnahme A02, J01–J04.
- HB-LAG-US02 R01 · EP-03 · HB-DEV-011 · Als Vermieter will ich in der Oberfläche eine Fehlmenge erklären, den betroffenen Artikel finden und Änderungen vor dem Bestätigen prüfen. Abnahme U01–U04. B liefert die erste versionierte Ansicht zur Begutachtung.

## Gemeinsamer Datenvertrag HB-LAG-D01 R01

Referenz sind [catalog.mjs](../../dev/lager/catalog.mjs), [data.mjs](../../dev/lager/data.mjs) und [engine.mjs](../../dev/lager/engine.mjs) aus der Basis. Beide Branches lesen diese Dateien unverändert. A liefert die Daten, B nutzt vorerst lokale Beispieldaten, Atlas0 koordiniert Änderungen am Vertrag. Kein zweiter Rechenkern.

- Artikel über stabile article.id, manuelle eindeutige number, mode single oder bulk. inspection null bedeutet ausdrücklich prüffrei, fehlend ungeklärt.
- Übergabe als lokales Objekt {catalog, scenario, locations, movements, inspections}. Bestehende Funktion preview(scenario, catalog) liefert rows, issues, ownSafety. scenario.stock[articleId] enthält Positionen mit id, qty, bought, state, last, result, due gemäß Referenz. Fehlender Artikelschlüssel bedeutet unbekannt, leere Liste bestätigten Nullbestand. Positions-ID bleibt unabhängig von der manuellen Inventarnummer. Zeiträume wie bisher mit Beginn einschließlich und Ende ausschließlich.
- Ergänzungen für den Entwurf als Listen. locations mit articleId, part, site, place und qty je zugeordneter Teilmenge. movements mit id, articleId, part, date, kind (in, out, correction), qty als vorzeichenbehaftete Änderung und reason. inspections mit articleId, part, date, result, due. part referenziert die Positions-ID, bei Gesamtprüfung eines Mengenartikels null. Technische Schlüssel ergänzen die fachlichen Basisfelder. Kalenderdaten YYYY-MM-DD. Keine automatische neue Historie für Umlagerungen und keine automatische Buchungsverknüpfung.
- A liefert zwei reproduzierbare Beispielexporte und einen Vertragstest. B prüft denselben Aufbau an lokalen Fixtures. Vor Zusammenführung beide Exporte in B gegenprüfen. Abweichungen mit Feld und Beispiel an Atlas0 melden. Kein gegenseitiges Warten auf die Umsetzung.

## Abnahme und Gestaltung

| ID | Handlung und erwartetes Ergebnis |
|---|---|
| J01 | Einzelgerät und Mengenartikel anlegen, bearbeiten, Nummer ändern. Identität und Historie bleiben erhalten. Doppelte Nummern ablehnen. Teilmengen auf zwei Plätze verteilen, Gesamtmenge unverändert. |
| J02 | A02 mit angekündigtem und teilweisem Zugang, Prüfung, Reparatur, Verlust, Wiederfund und doppelter Meldung. Nur tatsächlich einsatzbereite Mengen freigeben. Erwartete Lieferung und geplantes Reparaturende allein erhöhen die Verfügbarkeit nicht. |
| J03 | 12 Stück, Abgang 2, Korrektur +1 an drei Tagen. Stichtage liefern 12, 10, 11. Erneute identische Meldung ergibt weiterhin 11. Überentnahme und fehlender Grund ändern den Bestand nicht. |
| J04 | Zustand und Prüfung trennen. Entscheidungen 6–9, 11 und 12 aus #39 samt LAG-N-Fällen prüfen. Vorgezogene Jahresprüfung 1. April statt 1. Juni ergibt im Folgejahr April bzw. bei zulässigem festen Turnus Juni. Schreibversuch ohne Recht abweisen. |
| U01 | Mit elf Beispielmatten R1 und R6 aus #39 vergleichen. R1 zeigt null frei und keine Fehlmenge. R6 zeigt eine fehlende Matte von 11 bis 14 Uhr, beide Vorgänge und den unabhängigen Ausfall. Zurück erhält Filter und Position. |
| U02 | Einzelgerät und Mengenartikel suchen, anlegen und bearbeiten. Eigene Nummern, Zuordnungen, Lagerplätze und Teilmengen sichtbar. Abbruch lässt Ausgangsdaten unverändert. |
| U03 | Bewegung mit Menge, Datum und Grund sowie Prüfung mit Datum, Ergebnis und nächster Fälligkeit simulieren. Vorschau, Bestätigung und Zurücksetzen erproben. Kein dauerhaftes Speichern. |
| U04 | Unbekannt, null, defekt, fällig und überfällig unterscheidbar. Tastatur und Touch ohne Hover, sichtbarer Fokus, verständliche Texte, keine abgeschnittenen Aktionen. |

Einstieg über Artikelliste mit Suche, Zeitraum, Prüfstichtag und Filtern. Bestand, verfügbare Menge und Fehlmenge getrennt beschriften. Engpässe führen direkt zur Ursache. Artikelansicht bündelt Stammdaten, Lagerplätze, Bewegungen und Prüfungen. Status in Worten, Farbe ergänzend. „Beispieldaten“ durchgehend sichtbar. Die erste Ansicht mit gleichen Daten bei 360, 768, 1024 und 1366 px versionieren. Nach Freigabe mit identischen Zuständen vergleichen. Gleichartige Bedienmuster für spätere Vermieterbereiche dokumentieren.

Prüfprotokolle und Abnahmen je Story im zugehörigen Issue und PR verlinken. Version, Vorgänger, Datum, Autor, Anlass, Wirkung, Freigabestatus, Commit, Soll/Ist je ID und Grenzen angeben. Fachprüfung, Gestaltung und unabhängige Regression getrennt ausweisen.