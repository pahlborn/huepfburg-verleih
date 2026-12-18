# LAG-R01 · Relationales Lager · 18.12.2026

[Auftrag #72](https://github.com/pahlborn/huepfburg-verleih/issues/72) · DEV a4236b9 · #39, #46, #50, #73. Peter hat die klassische relationale Speicherung freigegeben. Die erste Fassung dokumentierte das Zielmodell vor der Implementierung. Diese Fassung enthält auch die Mehrfachzuordnung.

## Ausgangsfall und Machbarkeit

B03-A-01 reproduzieren auf leerer Kopie. Im Vermieterbereich unter eigenen Nummern Mini-Zirkus, Tasche, Gebläse, fünf Matten, zwei Westen und einen Windmesser erfassen, prüfen und neu starten. Alle sechs Positionen sind frei, der Termindienst antwortet 200 mit leerer Tagesliste. Die Kundenbestellung scheitert mit 400 INVALID. Das Formular erzeugt UUIDs, die Stückliste erwartet z. B. M und mat und die Disposition bag-M und fan-2. Ein erfolgreicher Test mit vorbereiteten Kennungen belegt diesen Weg nicht.

Umsetzbar im vorhandenen Transaktionsrahmen. Die Prüfregeln aus journal und inspection, die Zeitfenster und Kapazitätsprüfung sowie die Pflegeoberfläche bleiben. SQL liefert den gültigen Stand direkt. Das bisherige replay entfällt aus dem Betrieb. Die bisherige Bestellreferenz bleibt die Verbindung zur Buchung. Die Zuordnung wird ausdrücklich erfasst, ohne Nummernzwang oder Namensvergleich. Die Pflege verwendet den Abschnitt „Sets und Burgen“ im Artikeldialog und die Auswahl der Burgen am Einzelstück.

## Beziehungen und Schlüssel

```mermaid
erDiagram
  events ||--o| batch_members : gruppiert
  events ||--o| lag_movement : belegt
  events ||--o| lag_inspection : belegt
  lag_part o|--o{ lag_part : geteilt
  lag_article ||--o{ lag_override : grenzt_ab
  lag_links ||--o{ lag_assignment : gilt_ab
  lag_assignment ||--o{ lag_equipment : zugeordnet
  lag_article ||--|{ lag_master : hat
  lag_master ||--o{ lag_set_use : zugeordnet
  lag_master ||--o{ lag_product_use : zugeordnet
  lag_set ||--o{ lag_set_use : umfasst
  lag_product ||--o{ lag_product_use : umfasst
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
  lag_role ||--o{ lag_assignment : zugeordnet
  lag_article ||--o{ lag_assignment : liefert
  lag_product ||--o{ lag_equipment : verwendet
  lag_part ||--o{ lag_equipment : konkretisiert
  dis_orders ||--o| lag_reservation : bindet
  lag_reservation ||--o{ lag_line : enthaelt
  lag_part ||--o{ lag_line : belegt
  lag_product ||--o{ lag_reservation : angeboten
```

Die neuen Relationen verwenden Fremdschlüssel mit Löschschutz. Die bestehende Beleggruppe batch_members ist eine logische Beziehung zum Auditbeleg events, die beim Altimport gesondert geprüft wird. Stabile IDs sind binär verglichene Zeichenfolgen. Mengen, Cent, Nutzungen und Zeitpunkte sind ganzzahlig. Kalendertage gelten in Europe/Berlin, Zeitpunkte sind Millisekunden seit Unix-Epoche. Die jeweils letzte gültige Fassung bis zum Stichtag enthält vollständige Werte. Damit braucht auch eine zukünftige Änderung keinen Umschaltjob. Die Tagesfassungen kosten zusätzliche Zeilen je betroffenem Artikel, vermeiden dafür das Lesen einer Änderungskette.

| Relation | Schlüssel und Quelle der Werte |
|---|---|
| lag_article, lag_part | Artikel-ID bzw. Positions-ID aus Anlage und Zugang. Teil gehört dauerhaft zu einem Artikel. Eindeutiges Paar Artikel und Teil, Ursprung bei Teilung. |
| lag_master | Artikel und Gültigkeitstag. Freie Nummer eindeutig im gültigen Stand, Name, Art, Einheit, Einzel/Menge, Austauschgruppe, Miete, Kaution, Soll, Minimum aus Pflege. Bestand bekannt erst mit Zugang oder Nullbestätigung. Prüfart unbekannt, prüffrei oder Regel mit Tagen/Monaten, Nutzungsgrenze und Zählweise, festem Turnus und Zulassung. Gemeinsame Fälligkeit aus erfolgreicher Mengenprüfung. |
| lag_set_use, lag_product_use | Zusätzliche Lagerzuordnungen je Artikelstammfassung und Set bzw. Modell. Zielversion per Fremdschlüssel, positive Menge, Zweck und Kennzeichen „Nur kompatibel“ aus der Mehrfachauswahl. Diese Angaben ändern keine freigegebene Stückliste. |
| lag_reminder | Stammfassung und laufende Nummer, Tage aus Prüfregel. Fehlende Liste nutzt Standard, leere Liste deaktiviert. |
| lag_stock | Stammfassung und Teil. Bestand aus Zugang, Abgang, Korrektur oder Teilung ab null, einzeln höchstens eins. Inventarnummer eindeutig im gültigen Stand. Einkauf, Zustand, Reparaturende aus Pflege, Kontrollbedarf, letzte Prüfung, Ergebnis, Fälligkeit und Nutzung aus Prüfung und Rücklauf. |
| lag_place, lag_expected | Positionsfassung und laufende Nummer mit Standort, Platz und Menge aus Verteilung bis zur Gesamtmenge. Stammfassung und Ankündigungs-ID mit Meldetag, Liefertermin und offener Menge nach Teilzugängen. |
| lag_movement, lag_inspection | Meldungs-ID, Artikel, ggf. Teil, Tag, Bewegungsart, Menge und Grund bzw. Befund und Fälligkeit. Getrennte Nachweise. Meldungsbeleg mit Akteur, Erfassungszeit und Originalanfrage nur für Audit und Wiederholung, batch_members prüft vollständige Wiederholung. |
| lag_product, lag_set, lag_role | Modellcode und Stücklistenrevision, Set-Code und Revision, Funktionscode. Bestehende Angebotsdefinition GA-03 v3, keine Lagerdaten. |
| lag_component | Produkt, Revision und Rolle mit optionalem Setbezug und Sollmenge aus Angebot. M/P/C je eine Burg, regulär Tasche und Gebläse. S1 ergänzt 5/6/6 Matten, zwei Westen und einen Windmesser. Schallschutz separat. S2 bleibt reine Anfrage, auch bei ausreichendem Bestand. |
| lag_links | Stichtag der Zuordnungen. Die letzte Fassung bis zum gewünschten Tag enthält die vollständige explizite Belegung. |
| lag_override | Artikel, Tag, Positions-ID oder leer, Feld. Die Markierung begrenzt rückdatierte Änderungen am nächsten ausdrücklich geänderten Feld. |
| lag_assignment, lag_equipment | Je Stichtag der Zuordnung.  Rolle auf eindeutigen Artikel und je Modell und Funktion auf konkretes Einzelstück für Tasche, Standard- oder Ersatzgebläse. Nur explizite Zuordnung. Fehlende oder widersprüchliche Belegung sperrt betroffene Buchung. |
| lag_reservation, lag_line | Auftragsreferenz, Modell, Version, aktiv, von/bis aus Auftrag und Planung. Je Referenz und Teil eine Zeile mit Artikel, Menge, ausgegeben, zurück, kontrolliert, freigegeben und Ausgabe-/Rückgabezeit. Index für Teil und Zeitraum. Reihenfolge 0 ≤ freigegeben ≤ kontrolliert ≤ zurück ≤ ausgegeben ≤ gebunden. |

## Konsistenz und Wechsel

Die SQL-Sperre auf hb_gate umfasst Lesen, Vergabe, Bindung, Historie und Buchungsprojektion. Im Fenster [Packbeginn, wieder bereit) zählt die Bindung genau einmal, bei überfälligem Rücklauf danach die offene Ausgabe bis Freigabe. Physisch unterwegs ist ausgegeben minus zurück. Vorhandene Belege in business und dis_log bleiben Nachweise. Aktive Zeilen in dis_orders.body entfallen. Umbuchung und Abbruch sind atomar. Ein Fehler oder eine Vorschau rollt die gesamte Änderung zurück.

Expliziter Wechsel bei gestoppten Schreibern auf gesicherter Kopie. Schema nach Spalten, Schlüsseln und Version prüfen, die alte Prüfung auf 13 Tabellen genügt nicht. Leere Neuinstallation und bestehende Basistabelle separat prüfen. Bei Altbestand nur einmalig geordnet importieren, unklare Zuordnung stoppen, IDs, Referenzen, Mengen, Bewegungen und Stichtage vergleichen. Keine Altbereinigung. Aktivierung zuletzt unter Sperre, kein automatisches Upgrade beim Start. Vor neuen Schreibzugriffen Rückweg mit geprüfter Sicherung, danach erst Änderungen abgleichen.

## Abnahmekriterien

P01 geschützter Zugang und Rollentrennung. P02 manuell leer beginnen, fehlendes Zubehör erkennen, Burg allein inklusive passender Ausrüstung. P03 B03-A-01, alle drei Modelle, S1, fehlender und gemeinsam knapper Windmesser, Konkurrenz, Doppelklick und Abbruch. P04 S2 ohne Bindung. P05 erfolgreiche und kollidierende Umbuchung. P06 Ausgabe, Teilrückgabe, Defekt, Prüfung, Freigabe und Neustart. Jeweils Oberfläche, SQL, Disposition und Referenz vergleichen. Zusätzlich Paket, Migration, Rückweg und Regression prüfen. Freigabe erst nach unabhängiger Prüfung.


## Technisches Modell

Die folgenden Definitionen werden durch [schema.mjs](../dev/lager-journal/schema.mjs) erzeugt. [Wechsel, Rechte und Rückweg](ep-03/migration22.md) beschreiben den kontrollierten Aufruf. Der SQL-Auszug dient als Spaltenverzeichnis. Die laufende Anwendung führt ihn nicht aus.

```sql
CREATE TABLE IF NOT EXISTS lag_article (article VARBINARY(1024) NOT NULL,
created_idx BIGINT NOT NULL,
PRIMARY KEY(article),
UNIQUE(created_idx)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_part (part VARBINARY(1024) NOT NULL,
article VARBINARY(1024) NOT NULL,
origin VARBINARY(1024),
PRIMARY KEY(part),
UNIQUE(article,part),
FOREIGN KEY(article) REFERENCES lag_article(article),
FOREIGN KEY(article,origin) REFERENCES lag_part(article,part)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_master (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
number_id VARBINARY(1024) NOT NULL,
label TEXT NOT NULL,
category TEXT NOT NULL,
unit_name TEXT NOT NULL,
tracking VARBINARY(32) NOT NULL,
exchange_name TEXT,
rent BIGINT,
deposit BIGINT,
target_qty BIGINT,
minimum_qty BIGINT,
known BIGINT NOT NULL,
policy VARBINARY(32) NOT NULL,
rule_days BIGINT,
months_n BIGINT,
uses_n BIGINT,
counter VARBINARY(32),
fixed_cycle BIGINT,
allowed BIGINT,
custom_notice BIGINT NOT NULL,
bulk_due CHAR(10),
PRIMARY KEY(article,on_day),
UNIQUE(on_day,number_id),
FOREIGN KEY(article) REFERENCES lag_article(article),
CHECK(tracking IN ('single','bulk'))) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_override (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
target_id VARBINARY(1024) NOT NULL,
field_id VARBINARY(32) NOT NULL,
PRIMARY KEY(article,on_day,target_id,field_id),
FOREIGN KEY(article) REFERENCES lag_article(article)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_reminder (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
idx BIGINT NOT NULL,
days_n BIGINT NOT NULL,
PRIMARY KEY(article,on_day,idx),
FOREIGN KEY(article,on_day) REFERENCES lag_master(article,on_day)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_stock (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
part VARBINARY(1024) NOT NULL,
idx BIGINT NOT NULL,
qty BIGINT NOT NULL,
bought CHAR(10) NOT NULL,
inventory VARBINARY(1024),
condition_id VARBINARY(32) NOT NULL,
planned_end CHAR(10),
needs_check BIGINT,
last_day CHAR(10),
result_id VARBINARY(32),
due_day CHAR(10),
used_n BIGINT,
PRIMARY KEY(article,on_day,part),
UNIQUE(on_day,inventory),
FOREIGN KEY(article,on_day) REFERENCES lag_master(article,on_day),
FOREIGN KEY(article,part) REFERENCES lag_part(article,part),
CHECK(qty>=0),
CHECK(inventory IS NULL OR qty<=1),
CHECK(condition_id IN ('ready','defect','repair','lost','retired'))) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_place (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
part VARBINARY(1024) NOT NULL,
idx BIGINT NOT NULL,
site TEXT NOT NULL,
place_name TEXT NOT NULL,
qty BIGINT NOT NULL,
PRIMARY KEY(article,on_day,part,idx),
FOREIGN KEY(article,on_day,part) REFERENCES lag_stock(article,on_day,part),
CHECK(qty>0)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_expected (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
id VARBINARY(1024) NOT NULL,
qty BIGINT NOT NULL,
reported CHAR(10) NOT NULL,
arrival CHAR(10) NOT NULL,
PRIMARY KEY(article,on_day,id),
FOREIGN KEY(article,on_day) REFERENCES lag_master(article,on_day),
CHECK(qty>=0)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_movement (id VARBINARY(1024) NOT NULL,
article VARBINARY(1024) NOT NULL,
part VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
kind VARBINARY(32) NOT NULL,
qty BIGINT NOT NULL,
reason TEXT NOT NULL,
PRIMARY KEY(id),
FOREIGN KEY(article,part) REFERENCES lag_part(article,part),
FOREIGN KEY(id) REFERENCES events(id),
CHECK(qty<>0)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_inspection (id VARBINARY(1024) NOT NULL,
article VARBINARY(1024) NOT NULL,
part VARBINARY(1024),
on_day CHAR(10) NOT NULL,
result_id VARBINARY(32) NOT NULL,
due_day CHAR(10),
PRIMARY KEY(id),
FOREIGN KEY(article) REFERENCES lag_article(article),
FOREIGN KEY(article,part) REFERENCES lag_part(article,part),
FOREIGN KEY(id) REFERENCES events(id)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_product (model VARBINARY(32) NOT NULL,
rev BIGINT NOT NULL,
PRIMARY KEY(model,rev)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_set (offer VARBINARY(32) NOT NULL,
edition BIGINT NOT NULL,
PRIMARY KEY(offer,edition)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_set_use (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
offer VARBINARY(32) NOT NULL,
edition BIGINT NOT NULL,
qty BIGINT NOT NULL,
description TEXT NOT NULL,
compatible BIGINT NOT NULL,
PRIMARY KEY(article,on_day,offer),
FOREIGN KEY(article,on_day) REFERENCES lag_master(article,on_day),
FOREIGN KEY(offer,edition) REFERENCES lag_set(offer,edition),
CHECK(qty>0),
CHECK(compatible IN (0,1))) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_product_use (article VARBINARY(1024) NOT NULL,
on_day CHAR(10) NOT NULL,
model VARBINARY(32) NOT NULL,
rev BIGINT NOT NULL,
qty BIGINT NOT NULL,
description TEXT NOT NULL,
compatible BIGINT NOT NULL,
PRIMARY KEY(article,on_day,model),
FOREIGN KEY(article,on_day) REFERENCES lag_master(article,on_day),
FOREIGN KEY(model,rev) REFERENCES lag_product(model,rev),
CHECK(qty>0),
CHECK(compatible IN (0,1))) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_role (purpose VARBINARY(32) NOT NULL,
PRIMARY KEY(purpose)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_component (model VARBINARY(32) NOT NULL,
rev BIGINT NOT NULL,
purpose VARBINARY(32) NOT NULL,
offer VARBINARY(32),
edition BIGINT,
qty BIGINT NOT NULL,
PRIMARY KEY(model,rev,purpose),
FOREIGN KEY(model,rev) REFERENCES lag_product(model,rev),
FOREIGN KEY(purpose) REFERENCES lag_role(purpose),
FOREIGN KEY(offer,edition) REFERENCES lag_set(offer,edition),
CHECK(qty>0),
CHECK((offer IS NULL)=(edition IS NULL))) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_links (on_day CHAR(10) NOT NULL,
PRIMARY KEY(on_day)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_assignment (on_day CHAR(10) NOT NULL,
purpose VARBINARY(32) NOT NULL,
article VARBINARY(1024) NOT NULL,
PRIMARY KEY(on_day,purpose),
UNIQUE(on_day,article),
UNIQUE(on_day,purpose,article),
FOREIGN KEY(on_day) REFERENCES lag_links(on_day),
FOREIGN KEY(purpose) REFERENCES lag_role(purpose),
FOREIGN KEY(article) REFERENCES lag_article(article)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_equipment (on_day CHAR(10) NOT NULL,
model VARBINARY(32) NOT NULL,
rev BIGINT NOT NULL,
slot_id VARBINARY(32) NOT NULL,
purpose VARBINARY(32) NOT NULL,
article VARBINARY(1024) NOT NULL,
part VARBINARY(1024) NOT NULL,
PRIMARY KEY(on_day,model,rev,slot_id),
UNIQUE(on_day,model,rev,part),
FOREIGN KEY(model,rev,purpose) REFERENCES lag_component(model,rev,purpose),
FOREIGN KEY(on_day,purpose,article) REFERENCES lag_assignment(on_day,purpose,article),
FOREIGN KEY(article,part) REFERENCES lag_part(article,part)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_reservation (ref VARBINARY(1024) NOT NULL,
model VARBINARY(32) NOT NULL,
rev BIGINT NOT NULL,
start_ms BIGINT NOT NULL,
end_ms BIGINT NOT NULL,
enabled BIGINT NOT NULL,
PRIMARY KEY(ref),
FOREIGN KEY(ref) REFERENCES dis_orders(ref),
FOREIGN KEY(model,rev) REFERENCES lag_product(model,rev),
CHECK(end_ms>start_ms),
CHECK(enabled IN (0,1)),
INDEX span_idx(enabled,start_ms,end_ms)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS lag_line (ref VARBINARY(1024) NOT NULL,
part VARBINARY(1024) NOT NULL,
article VARBINARY(1024) NOT NULL,
idx BIGINT NOT NULL,
held BIGINT NOT NULL,
issued BIGINT NOT NULL,
returned BIGINT NOT NULL,
checked BIGINT NOT NULL,
cleared BIGINT NOT NULL,
issued_ms BIGINT,
returned_ms BIGINT,
PRIMARY KEY(ref,part),
UNIQUE(ref,idx),
FOREIGN KEY(ref) REFERENCES lag_reservation(ref),
FOREIGN KEY(article,part) REFERENCES lag_part(article,part),
CHECK(held>0),
CHECK(held>=issued),
CHECK(issued>=returned),
CHECK(returned>=checked),
CHECK(checked>=cleared),
CHECK(cleared>=0),
INDEX usage_idx(part,ref)) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
```
