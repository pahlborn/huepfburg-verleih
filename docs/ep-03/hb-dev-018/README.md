# HB-DEV-018 · Server und Lager auf InnoDB

EP-03 · V1.0.0 · HB-LAG-Z01 · R01 · 17.12.2026 · [F01 #62](https://github.com/pahlborn/huepfburg-verleih/issues/62) · Basis 0f64aef. Atlas1-A verantwortet Dienst und Datenhaltung mit den Fachrollen Terminplanung, Migration und lokale Datenbank. Atlas1-B verantwortet [Formular und Kalender #63](https://github.com/pahlborn/huepfburg-verleih/issues/63). Argus prüft fachliche Gegenbeispiele und ungewisse Commits, Sentinel prüft unabhängige Prozesse und Fehlerfälle. Ziel und bestehende Preis-, Zahlungs- und Vertragsregeln bleiben unverändert.

Der Betreiber soll jeden Eingang genau einmal mit seinen Zeiten, tatsächlich gebundenen Teilen und Folgeaufträgen wiederfinden. Eine verlorene Antwort darf den Bestand nicht erneut belasten. Eine gescheiterte Umbuchung muss die ursprüngliche Zusage erhalten.

## Ausführen und zurückkehren

Die [lokale Anleitung](../../../dev/innodb/local.md) beschreibt Installation, Import, Export und Rückkehr. Nur synthetische DEV-Daten verwenden. Nach dem Build im Projektstamm mit gesetztem HB_DEV_PACKAGE und HB_MARIADB_BASE ausführen.

```bash
node --test --test-concurrency=1 tests/{plan,flow,migrate,race,unknown}18.mjs
node dev/disposition/examples-r02.mjs
node dev/disposition/examples18.mjs
# Für eine neue, leere Belegung mit zwölf Matten aus der Anleitung
node dev/disposition/examples18.mjs --innodb
```

Der letzte Aufruf braucht HB_DEV_SOCKET. Er schreibt einen Auftrag. Für eine Wiederholung eine neue Instanz starten. Die Tests starten eigene Datenbanken. Im gemeinsamen Stand mit #65 zusätzlich mit Chromium, Playwright und esbuild ausführen.

```bash
python dev/kalender/plan19_test.py innodb
python dev/kalender/ablauf19_test.py innodb
```

## Ein Speicher pro Lauf

Der [bisherige Speicher](../../../deploy/netcup/storage.cjs) sichert Objekte per eindeutigem Binärschlüssel und ETag. Eine bedingte Änderung schützt ein Objekt. Auftrag, Kalender, Material und Journal brauchen darüber hinaus einen gemeinsamen Abschluss. Die SQLite-Referenz verwendet BEGIN IMMEDIATE und Sicherungspunkte. Die [lokale InnoDB-Variante](../../../dev/innodb/desk.mjs) öffnet je Befehl eine Verbindung und sperrt vor dem ersten Fachzugriff die einzige Zeile in hb_gate mit SELECT FOR UPDATE. Alle Teilnehmer müssen denselben Dienst benutzen. Die Sperre gilt auch bei leeren Zeiträumen und für gemeinsam genutztes Zubehör verschiedener Burgen. Sie serialisiert auch Lesezugriffe. Das begrenzt den Durchsatz. Lastbetrieb und direkte Fremdschreiber sind nicht abgedeckt.

Ein kurzlebiger Node-Thread führt die synchronen Regeln aus. Der Hauptthread führt alle SQL-Anweisungen auf derselben Verbindung aus, auch den unveränderten Speichervertrag mit der [Originaltabelle](../../../deploy/netcup/schema.sql). Der [Adapter](../../../dev/innodb/statements.mjs) übersetzt Einfügekonflikte, Binärtext, JSON-Abfrage und Sicherungspunkte. Er prüft vor Teilung oder Abgang offene Ausgaben. Nur der Hauptthread schließt die Transaktion ab. Ein Abbruch vor dem Commit verwirft auch die lokalen Kalender-, Mail- und Erinnerungsaufträge. Die externen Transporte sind simuliert. SQLite dient im InnoDB-Lauf ausschließlich dem einmaligen Offline-Transfer und separaten Vergleichsproben.

Die [Migration](../../../dev/innodb/migrate.mjs) prüft Schema, Engine, Version, Projektionen und Onlinebelege. Quelle vorher stilllegen. DDL läuft getrennt. Der Import in leere Tabellen prüft die übernommenen Zeilen vor dem Commit. Der Rückweg veröffentlicht eine neue SQLite-Datei ohne Überschreiben des Originals. Die Probe hält den Datensatz im Speicher. Sie ersetzt weder eine Betriebsdatenmigration noch eine Sicherungsstrategie.

## Erweiterung von D01 R02

- online mit payload und ohne slot erzeugt eine Vormerkung mit Referenz, Originalfrist, pendingPlan und slot gleich null. wish enthält Datum, Ende, Transportart und Zeitfenster. Optional sind start, party und end als eindeutige Berliner Uhrzeiten HH:mm. Das Material bleibt für die angefragten Kalendertage einschließlich eines vereinbarten Vortags gebunden. Die gemeinsame Version mit #65 berücksichtigt die Wunschminute bei der Anrufbitte. Die ursprüngliche Prüffrist bleibt bestehen.
- plan benötigt ref, version, key, slot und reason. Abweichungen vom Wunsch brauchen agreed gleich true. confirm ist ein eigener, erneut geprüfter Schritt. Die [ausführbaren Beispiele](../../../dev/disposition/examples18.mjs) zeigen Vorschau, Konflikt und veraltete Version.
- availability mit slug gibt days und winter im bestehenden Buchungshorizont zurück. Grundlage sind aktive Belegungen und Vollsperren. Der Sperrgrund Hüpfburg-Winterferien kennzeichnet Wintertage. Keine automatisch wiederkehrenden Ferien. Übergabesperren warnen bei offenen Zeiten. Konkrete Zeiten und Material werden bei der Buchung erneut geprüft. Überfällige Burgen bleiben bis zur Lagerfreigabe gesperrt. Die Tagesliste ist keine Zusage.
- Bei BUSY nach Sperrfrist oder Deadlock denselben Befehl mit demselben Schlüssel wiederholen. Bei UNKNOWN kann der Commit erfolgt sein. Nur die identische Wiederholung oder der gespeicherte Stand klärt das Ergebnis. KEY bezeichnet geänderten Schlüsselinhalt, VERSION einen veralteten Stand. CONFLICT erfordert eine neue fachliche Prüfung. BOM verhindert insbesondere die automatische S2-Bindung bis zur Klärung in #61. Eigenabsicherung erfordert einen getrennten Nachweis. Keine Freigabe zur realen Aufstellung.

## Prüfgrenzen

Geprüfte lokale Engine ist MariaDB 11.8.9 mit InnoDB. Ziel laut Register ist MySQL 8.4.13. Die Zielversion wurde nicht ausgeführt. [MariaDB JSON](https://mariadb.com/docs/server/reference/data-types/string-data-types/json) verwendet einen Textalias, [MySQL JSON](https://dev.mysql.com/doc/refman/8.4/en/json.html) ein internes Format. Das DEV-Schema nutzt explizit Text und Binärschlüssel, das bestehende Objektformat bleibt MEDIUMBLOB. Die [MySQL-Fehlerbehandlung](https://dev.mysql.com/doc/refman/8.4/en/innodb-error-handling.html) unterscheidet Deadlock und Sperrfrist. Deshalb bricht der Dienst bei beiden den gesamten Befehl ab. [Implizite Commits](https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html) sind der Grund für die Trennung von Installation und Fachtransaktionen. SQL-Modus, Berechtigungen, Sperrverhalten, Schema und Rückweg auf dem Ziel bleiben vor einer Umstellung separat nachzuweisen.

Die verbindlichen Kopfstände, Laufzeiten, Befunde und Prüfentscheidungen stehen im [Rücklauf #62](https://github.com/pahlborn/huepfburg-verleih/issues/62). Kein Merge, keine Bereitstellung, kein Zugriff auf Betriebsdaten oder reale Dienste.
