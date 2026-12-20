# MS2 · Materialkreislauf in DEV

Für #72 gilt die Buchungsreferenz über Planung, Packliste, Ausgabe und Wiedereinlagerung hinweg. Die Disposition prüft die gespeicherte Zuordnung gegen die Stückliste, das Lager und den letzten Beleg. Eine unverbindliche Anfrage hat keine Packliste.

## Bedienung und Übergabe an #56

- Je Position mit der gelieferten `positionId` packen. Erst `finishPack` schließt die ganze Liste ab. Bei `issue` alle noch offenen Positionen gemeinsam übergeben.
- Bei `return`, `check` und `release` ist für eine einzelne Position eine positive, ganze `qty` bis zur offenen Menge möglich. Ohne Mengenangabe gilt jeweils der offene Rest der Auswahl. Eine negative Prüfung sperrt die offene Prüfmenge der Position. Nur saubere, trockene und erfolgreich geprüfte Mengen können freigegeben werden.
- Jede Änderung verwendet `ref`, `version` und einen eindeutigen `key`. Bei unklarem Ausgang den Stand neu lesen. Für die Wiederholung desselben Befehls denselben Schlüssel mit unverändertem Inhalt verwenden. Korrekturen benötigen Bestätigung und Grund. Sie betreffen je Position den letzten wirksamen Schritt. Eine spätere Lageränderung oder Folgebelegung kann die Rücknahme einer Freigabe verhindern.
- M04 liefert bei Mengenartikeln die Aufteilung je Vorgang in `balances`. Die bestätigte `history` enthält `ref`, `version`, `positionId`, `action`, `qty` und `at`, bei Korrekturen auch `step`. Je Version können mehrere Positionen betroffen sein. Für den Packabschluss nach Vorgang und Version gruppieren. Rücknahmen anhand der Bewegungsmenge auswerten. Vorschau und Druck erzeugen keinen Versand. Miete und Kaution bleiben getrennt.

## Lokal nachstellen

Kundenexport und Paket nach [Projektanleitung](../../README.md) und [interner Bauanleitung](../../docs/ep-03/netcup23.md) vorbereiten. Für den lokalen MySQL-Lauf `HB_MYSQL_BASE` auf die Installation und `HB_DEV_PACKAGE` auf das Paket mit installiertem mysql2 setzen. Für die Browserläufe Python mit Playwright, Chromium und esbuild bereitstellen. Die Pfade lassen sich über `CHROMIUM` und `ESBUILD` wählen.

```sh
HB_R03_CASES=01,02 node --test dev/disposition/r03-variants.test.mjs
node --test dev/disposition/r03-variants.test.mjs
HB_R03_ENGINES=sqlite,innodb node --test dev/disposition/r03-integrity.test.mjs
for engine in sqlite innodb
do
  python3 dev/kalender/ms2_cycle_test.py "$engine"
  python3 dev/kalender/r03_cycle_test.py "$engine"
done
```

Der Variantenlauf legt je Fall einen frischen synthetischen Bestand an und reserviert über die lokale Website-API. Fall 01 durchläuft die lokale Kundeneinladung, die übrigen Fälle verwenden für die Buchung derselben Reservierung den DEV-Simulator. Geprüft werden die Materialschritte mit Neustarts, die SQL-Mengen, Lagerplätze, Zeitstempel und erneute Verfügbarkeit. Die Browserläufe ergänzen die Selbstabholung und die Lieferung mit Set 1. Externe Dienste und die gemeinsame Abnahme sind separat zu prüfen.
