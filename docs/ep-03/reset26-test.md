# HB-DEV-026 · Prüfprotokoll vom 17.12.2026

[Auftrag #82](https://github.com/pahlborn/huepfburg-verleih/issues/82) · [Bedienung](reset26.md) · [Prüfprogramm](../../tests/reset26.mjs) · [Basis I03](https://github.com/pahlborn/huepfburg-verleih/commit/ebda1ad82834deb3b7fe56688931dcfcc41d312c)

Lauf HB026-A-20261217, isolierte DEV-Instanzen MariaDB 11.8.9/InnoDB über Loopback. Ausschließlich generierte Eingaben und simulierte Kalender. Keine Betriebsverbindung. Der Prüfstand liegt im selben Commit wie dieses Protokoll. Die zwölf neuen Tabellen werden in der Lagerprobe mit dem unveränderten I03-Installer vorbereitet.

| Prüfgruppe | Node 24.24.0 | Node 26.15.0 |
| --- | ---: | ---: |
| reset26.mjs | 20/20 | 20/20 |
| booking.mjs | 93/93 | 93/93 |
| access23.mjs | 8/8 | 8/8 |

Keine übersprungenen oder abgebrochenen Fälle. Regulärer Kundenbuild, Typprüfung und internes Paket mit R06 erfolgreich. Im TAR keine reset26-Dateien. Die bestehenden I03-Nachweise zu Migration und Paketvergleich gelten getrennt weiter. Diese Prüfung umfasst keinen Auftrag zum Ausrollen.

## Reproduktion

Linux-Checkout mit Node 24 und 26. Paket gemäß [README](../../README.md) und [interner Anleitung](netcup23.md) einschließlich lokaler mysql2-Abhängigkeit erstellen. Die [lokale MariaDB-Umgebung](../../dev/innodb/local.md) vorbereiten. `HB_DEV_PACKAGE` auf das entpackte Paket und `HB_MARIADB_BASE` auf die isolierte Installation setzen. Keine Hostkonfiguration übernehmen. Für jede Node-Version im Projektstamm ausführen.

```sh
node --test --test-concurrency=1 tests/reset26.mjs
node tests/booking.mjs "$HB_DEV_PACKAGE"
node tests/access23.mjs "$HB_DEV_PACKAGE"
```

Der CLI-Test erzeugt ein temporäres privates Betreiberprofil und startet mehrere getrennte Prozesse. Die Tests bauen eigene Datenbanken auf und räumen die temporären Instanzen auf. Sie erwarten keine vorhandenen Kunden- oder Betriebsdaten.

## Soll und beobachtetes Ergebnis

Alle folgenden Prüfungen bestanden in beiden Laufzeiten.

| Fall | Soll | Ist |
| --- | --- | --- |
| 1–2 | Nur ausgewählte Aufträge beider Schemata entfernen | Vorschau identisch und ohne Datei oder Schreibwirkung. Nach Aktivität je zwei Bindungen einmal freigegeben. Wiederholung ohne weiteren Effekt. Geschützte Zeilen einschließlich ETags unverändert. |
| 3 | Unsicheres Ziel, fehlende Schreibpause, fehlender Rückweg oder abweichender Stand stoppen | Keine Kalenderwirkung und keine Laufdatei. |
| 4 | Falsche Herkunft, Referenz, ID, Sichtbarkeit, Teilnehmer, Status oder Zeitraum sperren | Keine Änderung. Auch fehlende und doppelte Zuordnungen erkannt. |
| 5 | Verwaiste, aktive oder widersprüchliche Zahlungs-, Vertrags-, Versand- und Belegungsdaten stoppen | Alle Negativvarianten abgelehnt. Kein Effekt. |
| 6 | JSON, Journal, Bindungen, Chargen, Protokolle, Belege und Projektionen abgleichen | Manipulierte Beziehungen und unbekannte Bewegungsart erkannt. |
| 7 | Teilauswahl bei gemeinsamem Vertrag | Nur ein Termin und eine Bindung entfernt. Vertrag und andere Reservierung erhalten. |
| 8–12 | Vor Kalenderänderung, bei Antwortverlust, vor und nach Commit sowie bei falscher Verfügbarkeit geschlossen bleiben | Wiederaufnahme erreicht jeweils den geprüften Endstand. Exakt ein Effekt je Event-ID. |
| 13 | Fehlen allein ist kein Aufhebungsnachweis | SQL-Bestand und geschützte Verknüpfungen bleiben erhalten. |
| 14 | Lauf und Datenbankzugriffe serialisieren | Zweite Ausführung blockiert. Konkurrierende Änderung erreicht die Sperrfrist. |
| 15 | Rückspielprobe mit geänderter ID | Separates Ziel bytegleich. Veralteter Marker blockiert. Nach bestätigter Neuzuordnung bleibt die alte, jetzt manuelle Belegung erhalten. |
| 16 | Echter Prozessabbruch vor zweitem Kalendereffekt | Erste Wirkung belegt, SQL unverändert. Neuer Prozess schließt ohne Wiederholung ab. Manipulierte Laufdatei abgelehnt. |
| 17 | Teilfreigabe im Lager über die echte persistente Schnittstelle prüfen | Fremde Bindung und manuelle Sperre weiterhin sichtbar. Nur die eigene Bindung und zugehörige Belege entfernt. |
| 18 | Mischbestand mit Historie, Konflikten und gemeinsamem Vertrag | Fehlende private Zuordnung und fehlende Aufhebungsbestätigung sperren getrennt. Nur bei vollständigem synthetischem Beleg vier aktive Bindungen für sieben Vorgänge freigegeben. |
| 19 | Bestehende Kaskaden und abweichende Tabellenstruktur respektieren | Beide Varianten blockiert. Fremdschlüsselprüfung bleibt eingeschaltet. |
| 20 | Geänderte Auswahl, neuer Kalenderstand oder gestarteter Job stoppen | Veraltete Freigaben vor Wirkung abgelehnt. Nach Teilwirkung keine weitere Änderung bis zum erneuten Abgleich. |

## Grenzen

Die geschützte Profilanbindung und die tatsächliche Kundensicht am Ziel sind gesondert nachzuweisen. Das Prüfprogramm ruft weder Google noch Zahlungs- oder Versanddienste auf. Die unabhängige Gegenprüfung durch die Projektleitung beziehungsweise die von ihr beauftragte Rolle bleibt getrennt. Kein Ersatz für eine Betriebsfreigabe.
