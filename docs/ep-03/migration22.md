# HB-DEV-022 · Gemeinsame TEST-Datenhaltung

[Auftrag #72](https://github.com/pahlborn/huepfburg-verleih/issues/72) · [Betriebsregister](https://github.com/pahlborn/huepfburg-betrieb/blob/main/HB-Betriebsregister.md) · [Auftragsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7649942532) · [Umgebungsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7667912408)

Die Anleitung gilt für eine isolierte Kopie mit synthetischen Daten. Ausschließlich Atlas1-F bedient TEST nach Freigabe und Abgleich mit dem privaten Register. Bis zur Freigabe keine Betriebsänderung. PROD ist ausgeschlossen.

## Vor dem Wechsel

1. Anwendung, Zeitsteuerung und alle weiteren Schreiber anhalten. Eingehende Rückmeldungen zu Zahlungen gesichert nachverfolgen. Offene Vorgänge, Kalender, Mails und Zahlungen abgleichen. Herausfinden, ob externe Ereignisse während der Pause eintreffen können. Bei unklarer Zuordnung abbrechen.
2. Paket, Commit, Konfigurationsrevision, Serveridentität, Datenbankname, Datenbankversion, Rechte und TLS-Nachweis privat protokollieren. Vollständige Sicherung und Wiederherstellung an einem **separaten** Ziel prüfen. Vorherigen Softwarestand samt Konfiguration erhalten.
3. Auf der Kopie das ursprüngliche [Schema](../../deploy/netcup/schema.sql) und den Ist-Bestand abgleichen. Fremde gleichnamige Tabellen, Trigger, alte Schreibprozesse und ungeklärte Berechtigungen ausschließen. Bei Konflikten stoppen. Die Prüfung erwartet eine bestehende InnoDB-Tabelle `booking_objects`. Sie legt diese Tabelle weder an noch ändert sie deren Daten oder Definition.
4. Eine einzelne, neue Verbindung ohne laufende Transaktion nutzen. Das separate Migrationskonto braucht temporär `CREATE` für die zwölf neuen Tabellen, `SELECT` für alle 13 Tabellen, `INSERT` und `UPDATE` für `hb_gate` sowie für eine Übernahme mit Bestand `INSERT` auf `events`, `batch_members`, `dis_orders`, `dis_keys`, `dis_log`, `business` und `local_calendar`. Erforderlich ist außerdem Zugriff auf die sichtbaren Metadaten und die Funktionen `GET_LOCK` und `RELEASE_LOCK`. Die Vorwärtsmigration und der logische Rückweg verwenden weder `DROP` noch `TRUNCATE`, `ALTER` oder `DELETE`. Bei fehlenden Rechten die betreffende Prüfung dokumentieren und anhalten.

## HB-DEV-024 · Vorprüfung und Übernahme

[Auftrag #78](https://github.com/pahlborn/huepfburg-verleih/issues/78). Nur isolierte DEV-Probe. Die Vorprüfung benötigt die Quellen des Installers einschließlich Node SQLite. Im Arbeitsspeicher wird die vorhandene Journal-, Stücklisten- und Dispositionslogik ausgeführt. Am Ziel liest `preflight24` ausschließlich Metadaten, Verbindungszustand und Tabellen. Sie erwirbt keine Migrationssperre. Sie setzt geschlossene Schreiber voraus. Keine automatische Ableitung von Vorräten, Terminen, Fristen oder Zahlungserfolg.

### Eingaben und Nachweis

`HB_INPUT` benennt eine geschützte lokale JSON-Datei mit den folgenden Feldern für den jeweiligen Stand. Ohne Datei gilt ein leerer Eingabesatz. Datenbank, Prüfsummen und Betriebsmodus kommen getrennt davon. Kein Originaldatensatz oder Schlüssel in Git, Issue, Shell-Historie oder öffentliche Protokolle.

| Feld | Inhalt |
| --- | --- |
| `at` | Festgehaltener Prüfzeitpunkt in Unix-Millisekunden. Derselbe Zeitpunkt gilt beim Wiederanlauf und beim Vergleich für den Rückweg. Bei zwischenzeitlichen fachlichen Änderungen erneut prüfen. |
| `stock` | Eine ausdrücklich freigegebene Liste von Journalereignissen mit eindeutigen IDs, Artikeldefinition, Zugang und gegebenenfalls Prüfbeleg. Zulässig sind `article`, `in`, `inspect` bis zum Stichtag, maximal 100 Ereignisse in einer Charge. Keine Vorbelegung. Artikel, Teile und Mengen müssen die gesamte gleichzeitige Nachfrage decken. |
| `clocks[reference]` | Bei fehlender Originaluhr nur eine belegte Bestätigung mit `rule="D4"`, `confirmed=true`, `receivedAt`, `prepareAt`, `extensions` und dem vollständigen `clock`-Stand. Die Angaben müssen übereinstimmen. Eine vorhandene Uhr hat Vorrang. Bei Lücken, ausstehender Fortschreibung oder Änderungen durch den Uhrlauf stoppen. Keine neue Uhr ab dem Migrationszeitpunkt erzeugen. |
| `conflicts[reference]` | Separater, geprüfter Konfliktbeleg mit `status=409`, `code="availability"`, `direct` als Wahrheitswert, `owner` als Bestellschlüssel ohne Präfix und `digest` der Bestellung. Nur bei passender Überschneidung, ohne eigenen Listeneintrag, Kalender- oder Zahlungseffekt. Ein fehlender Listeneintrag allein genügt nie. |
| `legacyPayments[reference]` | Nur bei bestätigtem Altformat vor dem Versuchsschlüssel und ohne holdVersion. `source="022f18d"`, `owner` und Zahlungs-ID `id` belegen. [Früherer Checkout](https://github.com/pahlborn/huepfburg-verleih/blob/022f18d1309b5c27e988c5a826084ffdd3e4c4b3/worker/direct-payment.js#L45-L51) schrieb beide Richtungen. Diese müssen auch heute stimmen. Ein vorhandener Versuchsschlüssel muss selbst zum Eigentümer passen. |

Der Aufrufer prüft Herkunft und Freigabe der Nachweise. Das Programm kann externe Belege nicht selbst bestätigen. Die synthetische Eingabe in [migration24.mjs](../../tests/migration24.mjs) zeigt die Struktur. Sie ist keine Vorlage für Betriebswerte.

1. `check` ausführen. `cases` und `issues` enthalten Zeilennummern ab 1 in binärer Schlüsselreihenfolge. Für jede Sperre die Ursache separat klären. Bei Fehler oder `ok=false` keine Freigabe. Prüfstand, Zeilenzahl und beide Hashes geschützt protokollieren.
2. Nach Freigabe `HB_BEFORE_HASH` auf `fingerprint` und `HB_PLAN_HASH` auf `planHash` setzen. `up` wiederholt die Prüfung. Der Plan bindet Datenbank, alle alten Schlüssel, Bytes und ETags sowie die neu einzufügenden Zeilen. Vor jeder fehlenden Tabelle erfolgt ein erneuter Vergleich des Altbestands. Eine Änderung stoppt die Fortsetzung. Schreiber durchgehend gestoppt lassen.
3. Der Installer sperrt und vergleicht den Bestand in der abschließenden Transaktion erneut. Journal, Bindungen und lokale Projektionen werden gemeinsam mit dem Gate bestätigt. Der Installer schreibt keine Altobjekte, keine Versandaufträge, keine Erinnerungen und keine externen Kalendertermine. Nach dem Commit Gate, Verfügbarkeit, Fristen, Originale, Einmaligkeit und Mengen prüfen. Bei ungewissem Commit erst den Stand neu lesen.
4. Eine aktive Bestellung benötigt genau einen V2-Treffer nach Referenz, Modell und beiden Datumsgrenzen sowie den passenden Kalenderbezug. Auch eine bezahlte Bestellung bleibt bis zur operativen Planung eine Materialvormerkung. Der ursprüngliche Zahlungs- und Buchungsstatus bleibt bestehen. Abgeschlossene Freigaben einschließlich abgelaufener Zahlungen und belegte Konflikte bleiben ohne eigene Bindung erhalten. Bei offenem Zahlungs-, Versand-, Kalender- oder Fristabgleich bleibt die Aktivierung gesperrt. Kein Wiederholen alter Aufträge.
5. [Früherer Worker](https://github.com/pahlborn/huepfburg-verleih/blob/4e4a889ab6354bfca94833b163a820998605db73/worker/service.js#L87-L98) setzte eine 180-Sekunden-Sperre je Modell und schrieb nach Abschluss bedingt die Bytes `{}`. Nur der belegte Schlüssel `submission-lock/mini-zirkus` mit exakt diesen Bytes ist als historische Form zugelassen. Die konkrete Entstehung lässt sich daraus nicht datieren. [Seit PK04](https://github.com/pahlborn/huepfburg-verleih/blob/da05beba5a95dbacf6c9b70aba75a0045f118f3a/worker/service.js#L94-L107) gilt die bestellbezogene Form mit existierendem Testauftrag und 64 kleinen Hexzeichen. Andere Pfade, aktive, abgelaufene oder abweichende Sperrinhalte und unbekannte Marker erfordern Klärung. Nichts löschen.

## Aufruf der Offline-API

Den folgenden Code im Projektstamm aus dem festgelegten Commit als ES-Modul ausführen. Die verifizierten Parameter werden geschützt im Prozess bereitgestellt. Mit `HB_PACKAGE` das geprüfte, entpackte Paket mit installiertem mysql2 auswählen. `HB_EXPECTED_DB` unabhängig aus der Zielzuordnung beziehen. Als `HB_OPERATION` `check`, `up` oder für den Rückweg `down` setzen. Das Ergebnis mit dem Fingerabdruck nur im privaten Prüfprotokoll ablegen. Keine Zugangsdaten in Befehle oder Protokolle übernehmen.

```js
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {isIP} from 'node:net'
import {preflight24,upgrade22,rollback22,verify22} from './dev/innodb/upgrade22.mjs'

const e=process.env
for(const k of ['DB_HOST','DB_NAME','DB_USER','DB_PASSWORD','HB_EXPECTED_DB','HB_PACKAGE'])
  if(!e[k]?.trim()) throw Error('Konfiguration fehlt.')
if(e.BOOKING_LIVE || isIP(e.DB_HOST) || e.DB_NAME!==e.HB_EXPECTED_DB ||
   !['check','up','down'].includes(e.HB_OPERATION)) throw Error('Ziel oder Vorgang prüfen.')
const mysql=createRequire(resolve(e.HB_PACKAGE,'app.js'))('mysql2/promise')
const c=await mysql.createConnection({
  host:e.DB_HOST,database:e.DB_NAME,user:e.DB_USER,password:e.DB_PASSWORD,
  charset:'utf8mb4',multipleStatements:false,
  ssl:{rejectUnauthorized:true,verifyIdentity:true}
})
try {
  const [[tls]]=await c.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
  if(!tls?.Value) throw Error('TLS fehlt.')
  const input=e.HB_INPUT?JSON.parse(readFileSync(e.HB_INPUT,'utf8')):{}
  const options={...input,database:e.HB_EXPECTED_DB,
    fingerprint:e.HB_BEFORE_HASH,planHash:e.HB_PLAN_HASH}
  if(e.HB_OPERATION==='check') {
    const report=await preflight24(c,options)
    console.log(report)
    if(!report.ok) process.exitCode=1
  } else if(!options.fingerprint||!options.planHash) {
    throw Error('Freigegebene Prüfsummen fehlen.')
  } else if(e.HB_OPERATION==='up') {
    const result=await upgrade22(c,options)
    await verify22(c)
    console.log(result)
  } else {
    await rollback22(c,options)
    console.log((await c.query('SELECT id,version FROM hb_gate'))[0])
  }
} finally { await c.end() }
```

Der [Installer](../../dev/innodb/upgrade22.mjs) ergänzt die [Tabellen](../../dev/innodb/schema.sql) und prüft Spaltenfolge, Typen, Schlüssel, Zeichensortierung und Engine. DDL kann implizit bestätigen. Nach einer Unterbrechung können deshalb leere Tabellen verbleiben. Vor einem erneuten Lauf den Gate-Stand und die Tabellen prüfen. Fehlt die Bestätigung eines Commits, zuerst über eine neue Verbindung den tatsächlichen Stand klären. Nur `hb_gate` mit genau einer Zeile `id=1, version=1` aktiviert den Dienst.

## Rechte der Anwendung

Nach der Migration das Migrationskonto aus dem Anwendungskontext entfernen. Der Anwendung nur `SELECT` auf die 13 Tabellen sowie folgende Zusatzrechte geben. Die Rechte auf der konkreten Zielversion mit getrenntem Laufzeitkonto verifizieren.

| Tabellen | Zusätzliche Rechte |
| --- | --- |
| `hb_gate` | `UPDATE` für die exklusive [InnoDB-Sperre](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html) |
| `events`, `batch_members`, `dis_log`, `dis_keys`, `web_receipts` | `INSERT` |
| `booking_objects`, `dis_orders`, `business`, `local_calendar`, `local_mail`, `local_reminders` | `INSERT`, `UPDATE` |
| `dis_blocks` | `INSERT`, `DELETE` |

Keine Schema-, Administrations- oder Vergaberechte für die Anwendung. Bei unvollständigem Schema, fehlender Zertifikatsprüfung oder fehlerhaftem Gate bleibt der Dienst gesperrt.

## Rückweg

- **Vor dem ersten Schreibvorgang** alle Schreiber angehalten lassen. `HB_BEFORE_HASH` auf den von `up` erhaltenen Fingerabdruck setzen und `down` ausführen. Sollwert ist `id=1, version=0`. Der Rückweg vergleicht dazu alle Schlüssel, Inhalte und ETags sowie jede zusätzliche Tabelle mit dem ursprünglichen Plan. Dazu dieselben Eingaben und beide Prüfsummen verwenden. Er deaktiviert den neuen Stand, lässt die zusätzlichen Tabellen bewusst stehen und bewahrt die Altobjekte. Bei erneuter Aktivierung werden vorhandene identische Einträge nur geprüft. Jede Abweichung sperrt diesen Weg. Erst danach das vorherige Paket mit seiner Konfiguration und den alten Zugriffsrechten einsetzen. Den alten Datenzugriff und die Bestandszahlen überprüfen.
- **Nach Änderungen** verweigert die Routine die Rückschaltung. Aktuellen Stand ebenfalls sichern, Differenzen der Lagerbewegungen, Buchungen, Termine und externen Wirkungen bis zum Stopp klären. Wiederherstellung auf separatem Ziel prüfen und Änderungen dort nachführen. Verantwortliche geben den geprüften Zielstand vor dem Wechsel frei. Kein blindes Zurückspielen über neuere Vorgänge.

## Isolierter Nachweis

`node --test tests/upgrade22.mjs tests/migration24.mjs` mit der [lokalen Testumgebung](../../dev/innodb/local.md) prüft den Altbestand mit binären Nutzdaten und ETags, Serverneustart, logischen Rückweg, Wiederaktivierung, Schutz vor Änderungen und fehlerhafte Altdaten bzw. Strukturen. Die Testinstanzen verwenden ausschließlich lokale synthetische Daten. Diese Probe ersetzt weder einen Sicherungsnachweis des Zielsystems noch die Prüfung der Zielversion, der TLS-Verbindung oder der eingeschränkten Konten.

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

Für den Anfangsbestand müssen die Artikel-IDs der Stückliste und die physischen Zuordnungen übereinstimmen. Die drei Modelle M, P und C brauchen ihre jeweilige Tasche bag-M, bag-P oder bag-C des Artikels bag. Der Artikel fan verwendet fan-1 für P und C sowie fan-2 für M gemäß bestehender Disposition. Hinzu kommen mat, vest, wind und bei Auswahl noise. Bestand, Zustand und Prüfnachweise aus der tatsächlichen freigegebenen Erfassung übernehmen. Keine Mengen aus einem Prüffall ableiten.

## Grenzen der Nachweise

Die Auftragssperre serialisiert konkurrierende Materialentscheidungen. Die Sperrfrist beträgt drei Sekunden, die verbindliche Bindung erfolgt vor dem externen Kalenderschreibzugriff. Bei unklarer Antwort bleibt der Bestand geschützt. Derselbe Schlüssel und dieselbe Referenz erlauben den Abgleich. Set 2 erzeugt nur eine Anfrage. Die Zahlungsbestätigung und die operative Terminplanung sind getrennte Schritte. Auch ein bezahlter Vorgang bindet Material bis zur Planung als Vormerkung. Erst nach Planung und Bestätigung ist die Ausgabe möglich. Eine Umbuchung ändert die örtliche Disposition und die Belegung in der Datenbank gemeinsam. Ein externer Kalenderabgleich oder Versand aus den lokalen Projektionen ist damit nicht nachgewiesen. Vor dem Anwenderdurchlauf diese Abgrenzung mit der Projektleitung prüfen.

Die automatisierten Tests verwenden eine temporäre MariaDB mit InnoDB. Sie belegen Konkurrenz zwischen zwei Schreibern und keine darüber hinausgehende Lastgrenze. Für die TLS-Prüfung sind OpenSSL und ein isolierter Loopback-Port erforderlich. Für die Funktionsprüfung muss der Worker gebaut sein. Mit den Variablen aus der lokalen Testumgebung ausführen.

```sh
node --test --test-concurrency=1 tests/upgrade22.mjs tests/persistent22.mjs tests/tls22.mjs
```
