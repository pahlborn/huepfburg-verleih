# HB-DEV-022 · Gemeinsame TEST-Datenhaltung

[Auftrag #72](https://github.com/pahlborn/huepfburg-verleih/issues/72) · [Betriebsregister](https://github.com/pahlborn/huepfburg-betrieb/blob/main/HB-Betriebsregister.md) · [Auftragsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7649942532) · [Umgebungsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7667912408)

Die Anleitung gilt für eine isolierte Kopie mit synthetischen Daten. Ausschließlich Atlas1-F bedient TEST nach Freigabe und Abgleich mit dem privaten Register. Bis zur Freigabe keine Betriebsänderung. PROD ist ausgeschlossen.

## Vor dem Wechsel

1. Anwendung, Zeitsteuerung und alle weiteren Schreiber anhalten. Eingehende Rückmeldungen zu Zahlungen gesichert nachverfolgen. Offene Vorgänge, Kalender, Mails und Zahlungen abgleichen. Herausfinden, ob externe Ereignisse während der Pause eintreffen können. Bei unklarer Zuordnung abbrechen.
2. Paket, Commit, Konfigurationsrevision, Serveridentität, Datenbankname, Datenbankversion, Rechte und TLS-Nachweis privat protokollieren. Vollständige Sicherung und Wiederherstellung an einem **separaten** Ziel prüfen. Vorherigen Softwarestand samt Konfiguration erhalten.
3. Auf der Kopie das ursprüngliche [Schema](../../deploy/netcup/schema.sql) und den Ist-Bestand abgleichen. Fremde gleichnamige Tabellen, Trigger, alte Schreibprozesse und ungeklärte Berechtigungen ausschließen. Bei Konflikten stoppen. Die Prüfung erwartet eine bestehende InnoDB-Tabelle `booking_objects`. Sie legt diese Tabelle weder an noch ändert sie deren Daten oder Definition.
4. Neue Einzelverbindung ohne laufende Transaktion nutzen. Das separate Migrationskonto braucht vorübergehend `CREATE`, `REFERENCES`, Metadatenzugriff, `SELECT` auf die betroffenen Tabellen, `INSERT` auf die Definitions- und Lagertabellen und das Gate, `UPDATE` auf das Gate und bei Version 1 auf `dis_orders`. Dazu kommen `GET_LOCK` und `RELEASE_LOCK`. Die Anwendung selbst braucht keine DDL-Rechte.

### WEB01-DB-01 · Sicht vor der Umstellung

Während des gesamten Laufs dürfen sich Schema, Rechte und Trigger nicht ändern. Nach der Rechtefestlegung eine frische, dedizierte Verbindung verwenden. [MySQL filtert Trigger nach Tabellenrechten](https://dev.mysql.com/doc/refman/8.4/en/information-schema-triggers-table.html). Eine leere Ergebnisliste allein beweist daher nichts.

Die Offline-Funktion `checkTriggers(c)` verlangt für das authentifizierte Konto einen eindeutigen direkten `TRIGGER`-Nachweis in [SCHEMA_PRIVILEGES](https://dev.mysql.com/doc/refman/8.4/en/information-schema-schema-privileges-table.html) für das gewählte Schema und prüft dann alle betroffenen Tabellen. Für maskierte Unterstriche muss der Server `partial_revokes=OFF` bestätigen. Überlappende Schemainträge, ausschließlich globale, rollen- oder tabellenbasierte Rechte sowie unbekannte Namensformen genügen nicht. Zulässig sind einfache Schemanamen aus ASCII-Buchstaben, Ziffern, Unterstrich und Bindestrich, einfache Kontonamen zusätzlich mit Punkt und Hosts zusätzlich mit Doppelpunkt und Prozentzeichen.

Bei fehlendem Nachweis oder Treffer vor DDL und Datenänderungen stoppen. Mit der Projektleitung klären, welches bereits autorisierte Migrationskonto geeignet ist. Keine automatische Vergabe, kein pauschales Zusatzrecht. Das Anwendungskonto bleibt unverändert. `verify22` prüft zur Laufzeit Struktur, Gate und Definitionen. Für den Offline-Abgleich zusätzlich `checkTriggers` auf der Migrationsverbindung ausführen.

## Den richtigen Ausgangspunkt wählen

* **Leere Datenbank** – Zuerst auf der geprüften Verbindung vor jeglicher DDL `await checkTriggers(c)` aus dem unten importierten Modul ausführen. Nur bei Erfolg das unveränderte [Basisschema](../../deploy/netcup/schema.sql) auf der leeren Kopie installieren. Dann wie bei der vorhandenen Basistabelle vorgehen. Die lokale DEV-Hilfe `install` erledigt beide Schritte ausschließlich für die isolierte Instanz.
* **Nur Basistabelle oder deaktivierter Stand** – Den folgenden Aufruf für `up` verwenden. Der Installer ergänzt [Grundtabellen](../../dev/innodb/schema.sql) und [Lagerrelationen](../../dev/lager-journal/schema.mjs). Er erfasst nur Angebotsdefinitionen. Alle Lagerartikel, Mengen, Einzelstücke und Verknüpfungen bleiben leer.
* **Gate 1, leer oder befüllt** – [Offline-Übernahme](../../dev/innodb/legacy-lag.mjs) auf wiederhergestellter separater Kopie nutzen. Nach Schreibstopp mit `proof(c,database)` alle bisherigen Tabellen auf Quelle und Kopie nach Zeilenzahlen und SHA-256 vergleichen. Die Kopie erhält `migrateLegacy(c,{database,digest,mapping})` mit dem Fingerabdruck der Quelle. Bei leerem Bestand ist `mapping` eine leere Liste. Für jeden vorhandenen Artikel einmal die bestätigte Artikel-ID als `article` und die Angebotsrolle als `role` übergeben. Ein leerer Rollenwert bestätigt einen freien Artikel. Für Ausrüstung ergänzt `equipment` die Liste der Teile mit `part` und `slots` aus Modell und Funktion. Keine Zuordnung aus Namen oder Nummern ableiten. Unklare Rollen, widersprüchliche Referenzen und nicht übereinstimmende Stichtage stoppen die Übernahme. Eventuelle Ausnahmen alter Prüfnachweise vor Öffnung fachlich prüfen. Nur die Kopie wird verändert. Vor Freigabe mit `verify22` und Stichproben auf Referenzen, Physis, offenen Rückgaben und Stichtagen abgleichen. Vor neuen Schreibzugriffen ist die unveränderte Quelle mit dem geprüften alten Paket der Rückweg. Bei Abbruch Gate und Fingerabdruck kontrollieren, bei Abweichung eine neue Kopie herstellen. Das nachfolgende `down` gilt ausschließlich für den Wechsel von der Basistabelle.
* **Gate 2** – Mit `verify22` prüfen und den Prozess regulär starten. Betrieb und Paketstart führen keine Übernahme aus. Bei unbekannter Version stoppen.

## Aufruf der Offline-API

Den folgenden Code im Projektstamm aus dem festgelegten Commit als ES-Modul ausführen. Die verifizierten Parameter werden geschützt im Prozess bereitgestellt. Mit `HB_PACKAGE` das geprüfte, entpackte Paket mit installiertem mysql2 auswählen. `HB_EXPECTED_DB` unabhängig aus der Zielzuordnung beziehen. Als `HB_OPERATION` genau `up` oder für den Rückweg `down` setzen. Das Ergebnis mit dem Fingerabdruck nur im privaten Prüfprotokoll ablegen. Keine Zugangsdaten in Befehle oder Protokolle übernehmen.

```js
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {isIP} from 'node:net'
import {upgrade22,rollback22,verify22,checkTriggers} from './dev/innodb/upgrade22.mjs'

const e=process.env
for(const k of ['DB_HOST','DB_NAME','DB_USER','DB_PASSWORD','HB_EXPECTED_DB','HB_PACKAGE'])
  if(!e[k]?.trim()) throw Error('Konfiguration fehlt.')
if(e.BOOKING_LIVE || isIP(e.DB_HOST) || e.DB_NAME!==e.HB_EXPECTED_DB ||
   !['up','down'].includes(e.HB_OPERATION)) throw Error('Ziel oder Vorgang prüfen.')
const mysql=createRequire(resolve(e.HB_PACKAGE,'app.js'))('mysql2/promise')
const c=await mysql.createConnection({
  host:e.DB_HOST,database:e.DB_NAME,user:e.DB_USER,password:e.DB_PASSWORD,
  charset:'utf8mb4',multipleStatements:false,
  ssl:{rejectUnauthorized:true,verifyIdentity:true}
})
try {
  const [[tls]]=await c.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
  if(!tls?.Value) throw Error('TLS fehlt.')
  const options={database:e.HB_EXPECTED_DB,fingerprint:e.HB_BEFORE_HASH}
  if(e.HB_OPERATION==='up') {
    const result=await upgrade22(c,options)
    await checkTriggers(c)
    await verify22(c)
    console.log(result)
  } else {
    await rollback22(c,options)
    console.log((await c.query('SELECT id,version FROM hb_gate'))[0])
  }
} finally { await c.end() }
```

Der [Installer](../../dev/innodb/upgrade22.mjs) ergänzt die [Tabellen](../../dev/innodb/schema.sql) und prüft Spaltenfolge, Typen, Schlüssel, Zeichensortierung und Engine. DDL kann implizit bestätigen. Nach einer Unterbrechung können deshalb leere Tabellen verbleiben. Vor einem erneuten Lauf den Gate-Stand und die Tabellen prüfen. Fehlt die Bestätigung eines Commits, zuerst über eine neue Verbindung den tatsächlichen Stand klären. Nur `hb_gate` mit genau einer Zeile `id=1, version=2` aktiviert den Dienst.

Der Installer vergleicht den alten Bestand innerhalb einer separaten Transaktion. Fehlende oder leere Belegungslisten der Version 2, freigegebene Sperren und aufgehobene Testbestellungen ohne offene Freigabe oder ungeklärte Zahlung bleiben erhalten. Aktive Buchungen, fremde Live-Daten, bestehende Anfragen, alte Belegungslisten der Version 1, offene Sperren und unklare Belegungen verhindern die automatische Aktivierung. Diese Fälle mit Atlas-0-5 abgleichen und eine geprüfte Zuordnung der betroffenen Bestände vorlegen. Keinesfalls Datensätze löschen, Statuswerte passend setzen oder nur das Gate manuell öffnen. Auch nach erfolgreicher Aktivierung ist der Lagerbestand anfangs leer. Vor einer Buchungsprobe den freigegebenen Anfangsbestand über die Lagerfunktion erfassen und abgleichen. Keine DEV-Beispiele importieren.

## Rechte der Anwendung

Nach der Migration das Migrationskonto aus dem Anwendungskontext entfernen. Der Anwendung nur `SELECT` auf die Grundtabellen und alle Tabellen des [Lagermodells](../LAG-R01.md) sowie folgende Zusatzrechte geben. Die Rechte auf der konkreten Zielversion mit getrenntem Laufzeitkonto verifizieren.

| Tabellen | Zusätzliche Rechte |
| --- | --- |
| `hb_gate` | `UPDATE` für die exklusive [InnoDB-Sperre](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html) |
| `events`, `batch_members`, `dis_log`, `dis_keys`, `web_receipts` | `INSERT` |
| `booking_objects`, `dis_orders`, `business`, `local_calendar`, `local_mail`, `local_reminders` | `INSERT`, `UPDATE` |
| `lag_product`, `lag_set`, `lag_role`, `lag_component` | keine |
| `lag_article`, `lag_part`, `lag_override`, `lag_links`, `lag_movement`, `lag_inspection` | `INSERT` |
| `lag_reservation` | `INSERT`, `UPDATE` |
| `dis_blocks`, `lag_set_use`, `lag_product_use`, `lag_assignment`, `lag_equipment`, `lag_master`, `lag_stock`, `lag_place`, `lag_reminder`, `lag_expected`, `lag_line` | `INSERT`, `DELETE` |

Keine Schema-, Administrations- oder Vergaberechte für die Anwendung. Bei unvollständigem Schema, fehlender Zertifikatsprüfung oder fehlerhaftem Gate bleibt der Dienst gesperrt.

## Rückweg

- **Vor dem ersten Schreibvorgang** alle Schreiber angehalten lassen. `HB_BEFORE_HASH` auf den von `up` erhaltenen Fingerabdruck setzen und `down` ausführen. Sollwert ist `id=1, version=0`. Der Rückweg vergleicht dazu alle Schlüssel, Inhalte und ETags und verlangt leere Bewegungs-, Lager- und Auftragstabellen außerhalb der unveränderten Angebotsdefinitionen. Er deaktiviert den neuen Stand, lässt die zusätzlichen Tabellen bewusst stehen und bewahrt die Altobjekte. Erst danach das vorherige Paket mit seiner Konfiguration und den alten Zugriffsrechten einsetzen. Den alten Datenzugriff und die Bestandszahlen überprüfen.
- **Nach Änderungen** verweigert die Routine die Rückschaltung. Aktuellen Stand ebenfalls sichern, Differenzen der Lagerbewegungen, Buchungen, Termine und externen Wirkungen bis zum Stopp klären. Wiederherstellung auf separatem Ziel prüfen und Änderungen dort nachführen. Verantwortliche geben den geprüften Zielstand vor dem Wechsel frei. Kein blindes Zurückspielen über neuere Vorgänge.

## Isolierter Nachweis

`node --test tests/tls22.mjs` prüft WEB01-DB-01 mit zwei lokalen Konten auf derselben synthetischen Datenbank. Auf leerem Schema darf die Installation ohne nachgewiesene Sicht keine Tabelle anlegen. Mit und ohne Sicht auf denselben Trigger müssen Basismigration, Altübernahme, erneute Installation und Rückweg vor jeder Änderung stoppen. Der Test vergleicht alle Tabellen und Inhalte. Die saubere Altübernahme mit belegter Sicht muss gelingen.

`node --test tests/upgrade22.mjs` mit der [lokalen Testumgebung](../../dev/innodb/local.md) prüft den Altbestand mit binären Nutzdaten und ETags, Serverneustart, logischen Rückweg, Wiederaktivierung, Schutz vor Änderungen und fehlerhafte Altdaten bzw. Strukturen. Die Testinstanzen verwenden ausschließlich lokale synthetische Daten. Diese Probe ersetzt weder einen Sicherungsnachweis des Zielsystems noch die Prüfung der Zielversion, der TLS-Verbindung oder der eingeschränkten Konten.

## Paket und Schnittstelle für #73

Aus dem Projektstamm nach dem regulären Worker-Build und der Anlage des neuen Paketordners einmal `node scripts/pack-adapter.mjs "$target"` aufrufen. Der Schritt erzeugt `adapter.mjs` und `runtime/`, prüft die Stücklisten und lädt die Modulgraphen. Ein bestehender Laufzeitordner wird abgewiesen. Der Quelladapter erwartet diese Paketstruktur. Das Paket enthält weder den Datenbankinstaller noch den lokalen Server. B bindet die Schnittstelle in den Paketbau und den HTTP-Server ein.

```js
const {connect}=await import('./adapter.mjs')
const adapter=await connect(pool,process.env)
const env={...process.env,BUCKET:adapter.bucket,...adapter.hooks}
```

Diesen Speicher auch für Mailer, Webhooks, Statusabfragen und Hintergrundläufe verwenden. Pool aus mysql2/promise mit denselben vier DB-Parametern wie im Migrationsbeispiel, DNS-Name, TLS mit beiden Prüfungen, ohne Mehrfachanweisungen und ohne Socket. Fehlgeschlagener Start sperrt die Anwendung. Bei Ende erst `await adapter.close()`, dann `await pool.end()`.

| Aufruf mit await | Ergebnis |
| --- | --- |
| `adapter.submit(false,command,{actor,rights})` | Bestehendes Dispositionsformat mit ok, bei Fehler code und message. Interne Aktion online gesperrt. |
| `adapter.submit(true,command,{actor,rights})` | Lagerergebnis für read, preview oder write. Fehler als Ausnahme mit code. |
| `adapter.availability(slug)` | ok, days und winter. Bei ok=false keine Freimeldung. Tage mit dem externen Kalender vereinigen. Der endgültige Bestandsentscheid fällt beim Buchen. |
| `adapter.offers.read()` und `adapter.offers.save({version,times})` | version und times mit pickup, back, delivery, collection als Uhrzeitlisten. Gleiche Werte sind idempotent. Veraltete Änderung liefert VERSION. Fehler als Ausnahme. |
| `website.fetch(request,env)` | Bisherige Kunden-API des Workers. Bestand über beforeReservation und releaseReservation, aus dem Adapter übergeben. Keine direkten HTTP-Endpunkte für diese beiden Funktionen. |

B ermittelt actor und rights ausschließlich aus der geschützten Sitzung. read ist erforderlich. plan, handover, stock und inspect gezielt vergeben. Zeitverwaltung separat autorisieren. Fehlerabbildung für HTTP ist DENIED/FORBIDDEN 403, INVALID 400, NOT_FOUND 404, KEY/VERSION/CONFLICT/BOM 409 und BUSY/STORAGE/UNKNOWN 503. Bei ungewissem Commit den Stand mit der ursprünglichen Referenz abgleichen. Keine neue Kennung und keine ungeprüfte Wiederholung.

Für den Anfangsbestand eigene Artikelnummern und Inventarnummern verwenden. Unter „Sets und Burgen“ die zugehörige Burg, Grundausstattung oder das Set ankreuzen und den Verwendungszweck auswählen. Für Matten beispielsweise Set 1 und Fallschutzmatten wählen. Für die Buchung gelten 5, 6 und 6 Matten in der Reihenfolge Mini-Zirkus, Partyburg und Clown Standard. Die Option „Weitere Verwendung“ mit Menge und Zweck dient ausschließlich der Lagerpflege. Set 2 ist unverbindlich. Tasche und Gebläse benötigen zusätzlich eine Zuordnung des jeweiligen Einzelstücks. Ein gemeinsames Gebläse kann mehreren Modellen dienen. Vor der ersten Buchung die tatsächlich verfügbaren Komponenten und Prüfungen mit dem [Datenmodell](../LAG-R01.md) abgleichen. Nur in isoliertem DEV prüfen. Vor einer Umstellung ist die separate Freigabe erforderlich.

## Grenzen der Nachweise

Die Auftragssperre serialisiert konkurrierende Materialentscheidungen. Die Sperrfrist beträgt drei Sekunden, die verbindliche Bindung erfolgt vor dem externen Kalenderschreibzugriff. Bei unklarer Antwort bleibt der Bestand geschützt. Derselbe Schlüssel und dieselbe Referenz erlauben den Abgleich. Set 2 erzeugt nur eine Anfrage. Die Zahlungsbestätigung und die operative Terminplanung sind getrennte Schritte. Auch ein bezahlter Vorgang bindet Material bis zur Planung als Vormerkung. Erst nach Planung und Bestätigung ist die Ausgabe möglich. Eine Umbuchung ändert die örtliche Disposition und die Belegung in der Datenbank gemeinsam. Ein externer Kalenderabgleich oder Versand aus den lokalen Projektionen ist damit nicht nachgewiesen. Vor dem Anwenderdurchlauf diese Abgrenzung mit der Projektleitung prüfen.

Die lokalen Skripte erwarten standardmäßig MariaDB. Für LAG-R01 wurde MySQL 8.4.13 mit einer lokalen Starthilfe verwendet. Sie belegen Konkurrenz zwischen zwei Schreibern und keine darüber hinausgehende Lastgrenze. Für die TLS-Prüfung sind OpenSSL und ein isolierter Loopback-Port erforderlich. Für die Funktionsprüfung muss der Worker gebaut sein. Mit den Variablen aus der lokalen Testumgebung ausführen.

```sh
node --test --test-concurrency=1 tests/upgrade22.mjs tests/persistent22.mjs tests/tls22.mjs
```
