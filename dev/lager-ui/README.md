# Lagerverwaltung · Klickdummy für Vermieter

HB-DEV-011 · Entwurf R01 · 16.12.2026 · Atlas1-B · zur Prüfung

**Start** – Die bereitgestellte Datei `Lagerverwaltung.html` herunterladen und im Browser öffnen. Alles läuft lokal. Schließen, Neuladen oder bestätigtes Zurücksetzen verwirft die Eingaben. Auf dem Smartphone ist der Zurücksetzen-Pfeil rechts oben.

1. Zum Vergleich zwischen **R6** und **R1** wechseln. Am 10. Juni 2027 belegen Mini-Zirkus und Partyburg zusammen elf Matten. In R6 fällt zusätzlich eine Matte aus. Die farbige Karte öffnen und im Zeitverlauf die drei betroffenen Stunden prüfen.
2. Zurückgehen, nach **Z-01** suchen, **Engpässe** wählen und die Matte öffnen. Unter **Lagerplätze ändern** etwa 7 und 4 Stück verteilen. Vorschau prüfen und übernehmen oder abbrechen.
3. **Bewegung erfassen** mit Abgang, Menge, Datum und Grund erproben. Bewegungen simulieren nur den Verlauf. Die vorhandene Vorschau ermittelt Verfügbarkeit aus dem Beispielbestand, den Zuständen, Prüfnachweisen und Zeiträumen. Eine bestandene Prüfung behebt keinen Defekt.
4. Über **Artikel anlegen** ein Einzelstück mit Inventarnummer und erster Position oder einen Mengenartikel anlegen. Zuordnungen sind Entwurfsangaben. Bestehende Stücklisten bleiben gleich. Bei der Rückkehr können aktive Suchkriterien den neuen Artikel ausblenden.
5. Mit **M-02** ein defektes Exemplar suchen. Wassersack und Schallschutz unterscheiden unbekannten Bestand von null. Der Prüfstichtag steuert den Prüfstatus, der Mietzeitraum die Verfügbarkeit. Zeiten gelten in Berlin, das Ende zählt nicht mit.

## Aus dem Repository erzeugen

Aus dem Projektstamm mit Node 24 oder 26 und separat installiertem esbuild 0.25.12 ausführen. Die Ausgabe außerhalb des Kundenprojekts ablegen.

```sh
WORK=$(mktemp -d)
npm install --prefix "$WORK" esbuild@0.25.12
ESBUILD="$WORK/node_modules/.bin/esbuild" node dev/lager-ui/build.mjs "$WORK/Lagerverwaltung.html"
node --test dev/lager-ui/contract.test.mjs
```

Der letzte Befehl kennzeichnet zwei Exportfälle ohne Vergleichsdaten als übersprungen. Für alle sechs Fälle den [Exportstand von Atlas1-A](https://github.com/pahlborn/huepfburg-verleih/commit/96996c43953354f83694b1fdcc696768102fe60c) lokal bereitstellen. Die folgenden Befehle ändern keine Branches.

```sh
git archive 96996c43953354f83694b1fdcc696768102fe60c dev/lager-journal/exports | tar -x -C "$WORK"
HB_EXPORTS="$WORK/dev/lager-journal/exports" node --test dev/lager-ui/contract.test.mjs
python3 dev/lager-ui/browser_test.py "$WORK/Lagerverwaltung.html" "$WORK/bilder"
```

Browserprüfung mit Python, Playwright, Chromium und Pillow für die optionalen Bildschirmbelege. Bei eigenem Chromium den Pfad über `CHROMIUM` setzen. Die Tests erfordern keine Verbindung zu Servern. Die zweite Pfadangabe weglassen, um ohne Bilder zu prüfen.

[Entwurf und Prüfprotokoll](../../docs/ep-03/hb-dev-011/README.md)
