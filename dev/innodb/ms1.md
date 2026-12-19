# M04 im isolierten DEV

Ein Artikel hat zeitabhängige Stammdaten. Eine Bestandsposition bleibt über
`(article, part)` identifizierbar, auch wenn sich die Inventarnummer ändert.
Die Passung liegt in `lag_equipment`. Ein Lagerort und ein Platz bilden
jeweils eine Zeile in `lag_place`. Ohne Zuordnung gibt es keine solche Zeile.

```mermaid
erDiagram
  lag_article ||--|{ lag_master : Stand
  lag_article ||--o{ lag_part : Position
  lag_part ||--o{ lag_stock : Bestand
  lag_master ||--o{ lag_stock : Stichtag
  lag_stock ||--o{ lag_place : Aufteilung
  lag_part ||--o{ lag_movement : Bewegung
```

`lag_master` erhält barcode, manufacturer und article_note.
`lag_movement` erhält document_ref und movement_note. Alle fünf Spalten
sind nullable TEXT. Altzeilen behalten ihre Werte und erhalten NULL.
Die Buchungslogik, Schlüssel und Gate-Version 2 bleiben unverändert.
Das konkrete Layout entscheidet über die Kompatibilität. Immer Anwendung
und Schema gemeinsam wechseln. Beide Masken verwenden dasselbe Journal.
Ein neuerer Journalstand kann auch eine fachlich unabhängige Bearbeitung
zurückweisen. Dann neu laden und Änderungen erneut prüfen.

## Übernahme eines synthetischen Altbestands

1. Alle Leser und Schreiber stoppen. Konsistente Kopie einschließlich
   Journal sichern und Wiederherstellung in getrennter DEV-Instanz prüfen.
   Bestandspositionen, Zuordnungen, Prüfungen und Bewegungen vergleichen.
2. Für MySQL 8.4 im isolierten `hb_dev18` einmal `await migrateDev(c)`
   aus `./ms1.mjs` mit eigener mysql2-Promise-Verbindung aufrufen.
   Autocommit an, keine laufende Transaktion. Für die Kontrolle SELECT und
   sichtbare Trigger über das schemaweite TRIGGER-Recht, für ALTER TABLE
   ALTER, CREATE und INSERT. Keine Erweiterung des Laufzeitkontos.
   Alternativ für eine lokale SQLite-Kopie `migrateLocal(db)` mit
   schreibbarem DatabaseSync aufrufen. Neue Installationen nutzen das
   aktuelle Layout direkt.
3. MySQL bestätigt jede Tabelle einzeln. Nach Abbruch Ursache prüfen und
   nur bei vollständig alten oder neuen Spaltengruppen erneut ausführen.
   SQLite ändert beide Tabellen in einer Transaktion. Ein erneuter Lauf
   muss 0 geänderte Tabellen melden. Bei Abweichung gestoppt lassen.
4. Vor Freigabe mit dem neuen Stand beide Ansichten prüfen und mit der
   Sicherung vergleichen. Prüfpflicht bleibt bestehen. Eine Reservierung
   erzeugt keinen weiteren Lagerzugang.

## Rückweg

Vor neuen Schreibvorgängen die geprüfte Kopie zusammen mit der alten
Software wiederherstellen und die Vergleiche wiederholen. Nach neuen
Schreibvorgängen zuerst auch den neuen Stand vollständig sichern und
isolieren. Differenzen einschließlich neuer Felder und Journalereignisse
abgleichen. Die Vorversion kann die fünf Felder nicht darstellen.
Bis zum Nachweis einer verlustfreien Übernahme den neuen Stand behalten
und die Ursache dort korrigieren. Kein automatischer Spaltenabbau.

## Reproduktion

Mit den lokalen DEV-Werkzeugen aus dem Projektverzeichnis ausführen.
Die Tests erzeugen ausschließlich synthetische Daten.

```sh
node --test dev/lager-journal/*.test.mjs tests/upgrade22.mjs dev/innodb/ms1.test.mjs
node dev/lager-ui/pflege/build.mjs /tmp/m04-dev.html
python3 dev/lager-ui/pflege/m04_test.py /tmp/m04-dev.html
```
