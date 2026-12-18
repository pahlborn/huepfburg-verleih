# LAG-R01 · Relationales Lager · 18.12.2026

[Auftrag #72](https://github.com/pahlborn/huepfburg-verleih/issues/72) · DEV a4236b9 · #39, #46, #50, #73. Peter hat die klassische relationale Speicherung freigegeben. Dieses Modell beschreibt den Sollstand vor der Implementierung.

## Ausgangsfall und Machbarkeit

B03-A-01 reproduzieren auf leerer Kopie. Im Vermieterbereich unter eigenen Nummern Mini-Zirkus, Tasche, Gebläse, fünf Matten, zwei Westen und einen Windmesser erfassen, prüfen und neu starten. Alle sechs Positionen sind frei, der Termindienst antwortet 200 mit leerer Tagesliste. Die Kundenbestellung scheitert mit 400 INVALID. Das Formular erzeugt UUIDs, die Stückliste erwartet z. B. M und mat und die Disposition bag-M und fan-2. Ein erfolgreicher Test mit vorbereiteten Kennungen belegt diesen Weg nicht.

Umsetzbar im vorhandenen Transaktionsrahmen. Die Prüfregeln aus journal und inspection, die Zeitfenster und Kapazitätsprüfung sowie die Pflegeoberfläche bleiben. SQL liefert den gültigen Stand direkt. Das bisherige replay entfällt aus dem Betrieb. Die bisherige Bestellreferenz bleibt die Verbindung zur Buchung. Die Zuordnung wird ausdrücklich erfasst, ohne Nummernzwang oder Namensvergleich. Bedienvorlage siehe [#72](https://github.com/pahlborn/huepfburg-verleih/issues/72#issuecomment-7848561867).

## Beziehungen und Schlüssel

```mermaid
erDiagram
  lag_article ||--|{ lag_master : hat
  lag_master ||--o{ lag_reminder : erinnert
  lag_article ||--o{ lag_part : besitzt
  lag_part ||--|{ lag_stock : hat
  lag_master ||--o{ lag_stock : umfasst
  lag_stock ||--o{ lag_place : verteilt
  lag_master ||--o{ lag_expected : erwartet
  lag_article ||--o{ lag_movement : dokumentiert
  lag_part o|--o{ lag_movement : betrifft
  lag_article ||--o{ lag_inspection : geprueft
  lag_part o|--o{ lag_inspection : betrifft
  lag_product ||--|{ lag_component : benoetigt
  lag_set o|--o{ lag_component : ergaenzt
  lag_role ||--o{ lag_component : bestimmt
  lag_role ||--o| lag_assignment : zugeordnet
  lag_article ||--o| lag_assignment : liefert
  lag_product ||--o{ lag_equipment : verwendet
  lag_part ||--o{ lag_equipment : konkretisiert
  dis_orders ||--o| lag_reservation : bindet
  lag_reservation ||--o{ lag_line : enthaelt
  lag_part ||--o{ lag_line : belegt
  lag_product ||--o{ lag_reservation : angeboten
```

Alle Beziehungen sind Fremdschlüssel mit Löschschutz. Stabile IDs sind binär verglichene Zeichenfolgen. Mengen, Cent, Nutzungen und Zeitpunkte sind ganzzahlig. Kalendertage gelten in Europe/Berlin, Zeitpunkte sind Millisekunden seit Unix-Epoche. Die jeweils letzte gültige Fassung bis zum Stichtag enthält vollständige Werte. Damit braucht auch eine zukünftige Änderung keinen Umschaltjob. Die Tagesfassungen kosten zusätzliche Zeilen je betroffenem Artikel, vermeiden dafür das Lesen einer Änderungskette.

| Relation | Schlüssel und Quelle der Werte |
|---|---|
| lag_article, lag_part | Artikel-ID bzw. Positions-ID aus Anlage und Zugang. Teil gehört dauerhaft zu einem Artikel. Eindeutiges Paar Artikel und Teil, Ursprung bei Teilung. |
| lag_master | Artikel und Gültigkeitstag. Freie Nummer eindeutig im gültigen Stand, Name, Art, Einheit, Einzel/Menge, Austauschgruppe, Miete, Kaution, Soll, Minimum aus Pflege. Bestand bekannt erst mit Zugang oder Nullbestätigung. Prüfart unbekannt, prüffrei oder Regel mit Tagen/Monaten, Nutzungsgrenze und Zählweise, festem Turnus und Zulassung. Gemeinsame Fälligkeit aus erfolgreicher Mengenprüfung. |
| lag_reminder | Stammfassung und laufende Nummer, Tage aus Prüfregel. Fehlende Liste nutzt Standard, leere Liste deaktiviert. |
| lag_stock | Stammfassung und Teil. Bestand aus Zugang, Abgang, Korrektur oder Teilung ab null, einzeln höchstens eins. Inventarnummer eindeutig im gültigen Stand. Einkauf, Zustand, Reparaturende aus Pflege, Kontrollbedarf, letzte Prüfung, Ergebnis, Fälligkeit und Nutzung aus Prüfung und Rücklauf. |
| lag_place, lag_expected | Positionsfassung und laufende Nummer mit Standort, Platz und Menge aus Verteilung bis zur Gesamtmenge. Stammfassung und Ankündigungs-ID mit Meldetag, Liefertermin und offener Menge nach Teilzugängen. |
| lag_movement, lag_inspection | Meldungs-ID, Artikel, ggf. Teil, Tag, Bewegungsart, Menge und Grund bzw. Befund und Fälligkeit. Getrennte Nachweise. Meldungsbeleg mit Akteur, Erfassungszeit und Originalanfrage nur für Audit und Wiederholung, batch_members prüft vollständige Wiederholung. |
| lag_product, lag_set, lag_role | Modellcode und Stücklistenrevision, Set-Code und Revision, Funktionscode. Bestehende Angebotsdefinition GA-03 v3, keine Lagerdaten. |
| lag_component | Produkt, Revision und Rolle mit optionalem Setbezug und Sollmenge aus Angebot. M/P/C je eine Burg, regulär Tasche und Gebläse. S1 ergänzt 5/6/6 Matten, zwei Westen und einen Windmesser. Schallschutz separat. S2 bleibt reine Anfrage, auch bei ausreichendem Bestand. |
| lag_assignment, lag_equipment | Rolle auf eindeutigen Artikel und je Modell und Funktion auf konkretes Einzelstück für Tasche, Standard- oder Ersatzgebläse. Nur explizite Zuordnung. Fehlende oder widersprüchliche Belegung sperrt betroffene Buchung. |
| lag_reservation, lag_line | Auftragsreferenz, Modell, Version, aktiv, von/bis aus Auftrag und Planung. Je Referenz und Teil eine Zeile mit Artikel, Menge, ausgegeben, zurück, kontrolliert, freigegeben und Ausgabe-/Rückgabezeit. Index für Teil und Zeitraum. Reihenfolge 0 ≤ freigegeben ≤ kontrolliert ≤ zurück ≤ ausgegeben ≤ gebunden. |

## Konsistenz und Wechsel

Die SQL-Sperre auf hb_gate umfasst Lesen, Vergabe, Bindung, Historie und Buchungsprojektion. Im Fenster [Packbeginn, wieder bereit) zählt die Bindung genau einmal, bei überfälligem Rücklauf danach die offene Ausgabe bis Freigabe. Physisch unterwegs ist ausgegeben minus zurück. Vorhandene Belege in business und dis_log bleiben Nachweise. Aktive Zeilen in dis_orders.body entfallen. Umbuchung und Abbruch sind atomar. Ein Fehler oder eine Vorschau rollt die gesamte Änderung zurück.

Expliziter Wechsel bei gestoppten Schreibern auf gesicherter Kopie. Schema nach Spalten, Schlüsseln und Version prüfen, die alte Prüfung auf 13 Tabellen genügt nicht. Leere Neuinstallation und bestehende Basistabelle separat prüfen. Bei Altbestand nur einmalig geordnet importieren, unklare Zuordnung stoppen, IDs, Referenzen, Mengen, Bewegungen und Stichtage vergleichen. Keine Altbereinigung. Aktivierung zuletzt unter Sperre, kein automatisches Upgrade beim Start. Vor neuen Schreibzugriffen Rückweg mit geprüfter Sicherung, danach erst Änderungen abgleichen.

## Abnahmekriterien

P01 geschützter Zugang und Rollentrennung. P02 manuell leer beginnen, fehlendes Zubehör erkennen, Burg allein inklusive passender Ausrüstung. P03 B03-A-01, alle drei Modelle, S1, fehlender und gemeinsam knapper Windmesser, Konkurrenz, Doppelklick und Abbruch. P04 S2 ohne Bindung. P05 erfolgreiche und kollidierende Umbuchung. P06 Ausgabe, Teilrückgabe, Defekt, Prüfung, Freigabe und Neustart. Jeweils Oberfläche, SQL, Disposition und Referenz vergleichen. Zusätzlich Paket, Migration, Rückweg und Regression prüfen. Freigabe erst nach unabhängiger Prüfung.
