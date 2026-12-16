# Lagerpflege · Gemeinsame DEV-Prüfung

> Aktueller Stand · [Nacharbeit R1 mit zusätzlichen Tests und Bildern](r1/README.md). Der folgende Bericht dokumentiert die Erstlieferung.
HB-DEV-013 R01 · 16.12.2026 · Atlas1-B · EP-03 · V1.0.0 · zur Prüfung durch Atlas-0-4

[Auftrag und versionsgebundene Befunde #47](https://github.com/pahlborn/huepfburg-verleih/issues/47) · [Partner #46](https://github.com/pahlborn/huepfburg-verleih/issues/46) · [Auftragsgrundlage R02](https://github.com/pahlborn/huepfburg-verleih/blob/b3f636ff65bb268279d5f220d7e750fa550a77f4/docs/ep-03/lagerpflege-auftrag-r02.md) · [Handbuch](handbuch.md)

HB-LAG-Z01 R01 bleibt unverändert. HB-LAG-US04 R01 erweitert den [Klickdummy R02](../hb-dev-011/r02/README.md) auf Basis 5590874 um dauerhafte lokale Pflege. Neuer Einstieg unter dev/lager-ui/pflege. Frühere Simulation und Builds bleiben getrennt. Nur synthetische Daten. Keine Integration in Kundenprozesse oder Freigabe für Betrieb und Auslieferung.

Nova entwarf Anzeigezustände und Gestaltung mit R02 als Vorlage. LEXA verantwortet Texte, Hilfe und Handbuch. Atlas1-B und die Formularentwicklung binden HB-LAG-D01 R02 aus PR #48 an. Bestände, Zeitabschnitte, Warnung und Verfügbarkeit liefert A. Der Browser zeigt die erste Lücke und die größte Fehlmenge getrennt. Das zusätzliche Beispiel Z-09 demonstriert die Mindestwarnung getrennt von den neun R02-Artikeln. Die Beispielbelegung ist lokal und erzeugt keine Reservierung.

## Wiederholung

Beide Commit-IDs aus #47 verwenden. Im Repository mit den lokal vorhandenen Commits einen isolierten Baum erzeugen. A und B sind die vollständigen SHAs. Node 24 oder 26, esbuild 0.25.12 im PATH, Python mit Playwright, Chromium und Pillow. CHROMIUM kann auf die lokale Browserdatei zeigen.

```sh
tree=$(git merge-tree --write-tree "$A" "$B") || exit 1
work=$(mktemp -d)
git archive "$tree" | tar -xf - -C "$work"
cd "$work"
ui=dev/lager-ui/pflege
node "$ui/build.mjs" pflege.html
node dev/lager-ui/build.mjs offline.html
python "$ui/formulare_test.py"
python "$ui/fach_test.py" "$PWD/pflege.html"
python "$ui/neustart_test.py" "$PWD/pflege.html"
python "$ui/zeitraum_test.py" "$PWD/pflege.html"
node --test dev/lager-journal/*.test.mjs tests/lager-*.mjs
python "$ui/paket.py" Lagerverwaltung-DEV.zip "$A" "$B" "$tree"
node "$ui/start.mjs" beispiel
```

Für den Leerstart nach Beenden des Dienstes das letzte Argument durch leer ersetzen. Nur für lokale DEV-Proben. Die Rolle LAGER_ROLE=read erlaubt eine Gegenprobe ohne Schreibrecht. Der Browser hält die Vorgangskennung während des Abgleichs im offenen Dialog. Bei Verbindungsverlust diesen geöffnet lassen. Nach erzwungenem Schließen erst den Verlauf prüfen. Die lokale Testrolle ersetzt keine Benutzeranmeldung.

## Prüfumfang und Bildvergleich

| Nachweis | Soll |
|---|---|
| fach_test.py und tests/lager-bom46.mjs | K01 / GA-03, Stückliste 3, 0/2/2 Westen, zwei Sets, 5/6/6 Matten, Ballast offen, historische Revision |
| fach_test.py und formulare_test.py | K02, K03, INV-777, zwölf Suchfälle, 1/1/0, Namensänderung und Prüfregeln, Lagerplätze, Teilmengen und Prüfungen |
| fach_test.py | K04, GA-04, leeres Lager, Windmesser, Engpass, Planwerte ohne Zugang. MIN-01 mit fünf vermieteten Matten und zusätzlicher Kontrolle nach Reparatur |
| neustart_test.py | K05, echte SQLite-Datei, drei Prozesse, neuer Browser, Abbruch, Überentnahme, Rechte, SQLite-Abbruch vor Speicherung, verlorene Antwort und identische Wiederholung |
| fach_test.py und zeitraum_test.py | U01–04, R1 und R6, R1a Tageswechsel, R1b Inventarnummer, R1c Ausmusterung, R1d Prüfstatus und Fehlmenge, R1e mobile Hauptaktion |

Gleicher Zeitraum wie R02 am 10. Juni 2027, 08 bis 20 Uhr Berlin. Neu sind Bedarfswahl, lokaler Stand und Speichern. Bei 360 px beginnt die R6-Karte rund 44 px tiefer. Die Hauptaktion bleibt einzeilig. Bilder mit frischer Beispieldatei und `python dev/lager-ui/pflege/bilder.py http://127.0.0.1:8787/ bilder` wiederholen.

| Breite | R02 | Pflege | Pflege im Detail |
|---|---|---|---|
| 360 | [R6](../hb-dev-011/r02/r6-360.webp) | [R6](r6-360.webp) | [Matten](detail-360.webp) |
| 768 | [R6](../hb-dev-011/r02/r6-768.webp) | [R6](r6-768.webp) | [Matten](detail-768.webp) |
| 1024 | [R6](../hb-dev-011/r02/r6-1024.webp) | [R6](r6-1024.webp) | [Matten](detail-1024.webp) |
| 1366 | [R6](../hb-dev-011/r02/r6-1366.webp) | [R6](r6-1366.webp) | [Matten](detail-1366.webp) |
| 360 Touch | [Übernehmen](../hb-dev-011/r02/e-r02.webp) | [Speichern](e-r03.webp) | 332 × 44 px |

Nach der Vorprüfung wurden die alte Erfolgsmeldung, das Umschalten nach leerer Bedarfsmenge, die Plausibilitätsprüfung des Antwortinhalts, die Rückkehr aus dem Abgleich und der Tablet-Umbruch korrigiert. R1a über Mitternacht war auf A 5f41012 rot und ist [bei A dokumentiert](https://github.com/pahlborn/huepfburg-verleih/issues/46#issuecomment-7769394184). Für das Ergebnis zählen die auf das jeweilige Paar bezogenen Prüfberichte in #46 und #47.
