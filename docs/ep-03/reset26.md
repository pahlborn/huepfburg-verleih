# HB-DEV-026 · TEST-Buchungen selektiv zurücksetzen

[Auftrag #82](https://github.com/pahlborn/huepfburg-verleih/issues/82) · [Prüfprotokoll](reset26-test.md) · [Kommando](../../dev/reset26/run.mjs)

Gültig für die isolierte DEV-Prüfung mit simuliertem Google-Kalender. Eine betriebliche Ausführung erfordert eine eigene Freigabe und ein geprüftes privates Betreiberprofil. Kein HTTP-Endpunkt, keine Installation im Kundenpaket. Das Kommando öffnet die Buchung zu keinem Zeitpunkt selbst.

## Ablauf

1. Unabhängig vom Anwendungskonto den freigegebenen Code und die Zuordnung von Installation, Datenbank, Kalender, Dienstkonto und Konfiguration prüfen. `BOOKING_LIVE` muss fehlen. Keine Parameter aus der Kundensitzung übernehmen. Kein Zugriff auf den Verleihkalender.
2. Die Schreiber, Hintergrundjobs und Rückmeldungen kontrolliert anhalten. Externe Zahlungen, Versand, Erinnerungen und mögliche Wiederholungen abgleichen. Bereits zugestellte Nachrichten und externe Zahlungen bleiben bestehen. Die getrennten Erinnerungskalender werden hier nicht bearbeitet. Ohne belegte Erledigung bleibt die Ausführung gesperrt.
3. Ein autorisiertes Profil außerhalb des Repositorys und des Webbereichs bereitstellen. `HB_RESET_PROFILE` bezeichnet den absoluten Pfad zu einem geprüften ES-Modul im Eigentum des ausführenden Kontos, Ordner 0700 und Datei 0600. Keine symbolischen Links. Das Profil ist vertrauenswürdiger ausführbarer Code. Keine vom Kunden oder Auftrag übergebene Datei importieren. Schlüssel aus dem geschützten Speicher beziehen. Unter Linux Node 24 oder 26 im freigegebenen Checkout verwenden.
4. Vorschau erstellen und die pseudonymisierte Auswahl, die vier Gruppen, Zahl der Bindungen, Termine und Restaufträge gegen den Auftrag prüfen. Den Plan mit dem privaten Zuordnungsnachweis abgleichen. Bei jeder Änderung der Vorschau neu planen. Die Freigabe einer vorherigen Vorschau verfällt.
5. Die gesicherte Datenbank samt Schlüsseln, Inhalten und ETags separat wiederherstellen und vergleichen. Paket und Konfiguration sichern. Auch einen Kalender-Rückweg erproben und die Zuordnung belegen. Beides in die Rückwegprüfung aufnehmen. Eine Datenbankrücksicherung allein stellt keinen Kalender wieder her.
6. Nur den freigegebenen Fingerabdruck an die Ausführung übergeben. Die abschließende Abfrage muss `checked` und für einen vollständigen Neustart `remaining=0` ergeben. Bei Teilauswahl den erwarteten Rest einzeln abgleichen. Vor gesonderter Wiederöffnung die tatsächliche Kundenansicht und alle verbleibenden Sperren kontrollieren.

```sh
# Standard ist die nur lesende Vorschau
node dev/reset26/run.mjs

# Nur mit gesonderter Freigabe, Rückweg und Schreibpause
node dev/reset26/run.mjs execute "$FINGERPRINT"

# Nach einer Unterbrechung denselben Lauf abgleichen
node dev/reset26/run.mjs resume "$FINGERPRINT"

# Abschluss ohne erneute Ausführung kontrollieren
node dev/reset26/run.mjs check "$FINGERPRINT"
```

Der Fingerabdruck ist ein Planvergleich, keine Freigabe. Die Ausgabe enthält Schematyp, Programmstand, geschützte Vergleichswerte und Zähler. `groups` zählt Datenbankzeilen vor dem Eingriff. `master` umfasst Stammdaten und Vertragsfassungen, `movement` Bewegungsdaten, `control` Steuerung und `technical` technische Zuordnungen. Eine Zeile kann mehrere Bindungen enthalten. `rows`, `releases` und `calendar` bezeichnen den ursprünglichen Planumfang, auch bei wiederholter Kontrolle. Ein Fehler endet mit Status 1 und einem neutralen Sperrgrund. Auch `resume-required` bedeutet geschlossen halten.

## Vertrag des privaten Profils

Das Modul exportiert ein Objekt als Standardexport. [Der Prozess-Test](../../tests/reset26.mjs) erzeugt ein vollständiges kurzlebiges Profil mit synthetischen Daten. Das Profil für einen Host gehört ausschließlich in die gesondert geprüfte Betriebsumgebung.

| Schnittstelle | Verbindlicher Inhalt |
| --- | --- |
| `pins` | Unabhängig bestätigte Sollwerte für `environment="TEST"`, `installation`, `revision`, `server` (DB-Serverkennung), `host`, `database`, `schema` (`bucket` oder `warehouse`), `calendar`, `creator` und ausgeschlossene Kalender-ID `rental`. `socket` ist allein für die isolierte lokale DEV-Instanz vorgesehen. |
| `control()` | Aktuell beobachtete Zielmerkmale, getrennt von den Sollwerten. TEST, `test=true`, `live=false`, `paymentMode="test"`, `calendarRole="writer"`, vollständige Metadaten einschließlich Fremdschlüsseln und Triggern über `metadataComplete`. Vor jedem Eingriff zusätzlich `writersPaused`, `jobsPaused`, `remindersReconciled`, `replayBlocked` jeweils wahr sowie `jobs`, `callbacks`, `pendingDeliveries`, `inFlight` jeweils null als Zahl. Kein statisches Durchreichen der Sollwerte. |
| `connect()` | Neue dedizierte mysql2-Promise-Verbindung ohne laufende Transaktion. Für entfernte Systeme TLS mit CA- und Hostnamenprüfung. Vollständige Metadatensicht, Leserechte, Sitzungssperren, genau begrenzte Rechte für die geplanten Zeilen. Keine DDL-Rechte erforderlich. |
| `scope` | Ausdrückliche Liste `refs` der freigegebenen TEST-Referenzen. `expected` enthält die geordnete Sollprüfung als Liste von Objekten mit `slug`, `date`, `available` für alle betroffenen Miettage sowie Kontrolltage mit anderen Aufträgen, Winterferien und verbleibenden Sperren. Bei ausstehenden Vorgängen `conflicts[ref]` mit belegtem 409 availability, owner, digest und direct. Älteres Format ohne Zahlungsversuch nur mit `legacyPayments[ref]` und belegter Zahlungs-ID. |
| `calendar.snapshot(calendar)` | Vollständige, konsistente Sicht mit `calendar`, `complete=true`, sortierbaren `events` und `gone` als Liste eindeutig bestätigter aufgehobener IDs. Alle Seiten einbeziehen. Aktive Google-Einträge mit Kalender-ID, ID, ETag, Status, Sichtbarkeit, Transparenz, Creator, Privatmerkmalen, Beginn, exklusivem Ende und Titel. Herkunft `origin` unabhängig als application, manual oder foreign verifizieren. Fehlende Sichtbarkeit, 404 oder fehlender Listentreffer sind kein Aufhebungsbeleg. |
| `calendar.remove(calendar,id,{ifMatch,sendUpdates})` | Ausschließlich bedingte Entfernung im bestätigten TEST-Kalender mit unverändertem ETag und `sendUpdates=none`. Keinerlei Anlagen oder Benachrichtigungen. Bei ungewissem Ergebnis abbrechen und mit derselben Laufdatei abgleichen. |
| `key`, `path` | Stabiler geschützter 32-Byte-Buffer und eindeutige dauerhafte lokale SQLite-Laufdatei außerhalb der Zieldatenbank. Privates Verzeichnis, eigene Datei je Plan. Keine gemeinsam genutzten oder flüchtigen Verzeichnisse. Datei samt Schlüssel getrennt sichern. |
| `recovery()` | Unabhängiger Rückspielnachweis mit Laufkennung `run`, `restored=true`, `calendarTested=true` und `identity` gleich `stand`. `database` ist SHA-256 der JSON-Darstellung von `inspect` auf der wiederhergestellten Kopie. `calendar` ist SHA-256 der JSON-Darstellung von `{events,gone}` mit Ereignissen nach ID und eindeutigen aufgehobenen IDs lexikografisch sortiert. Identische Feldfolge verwenden. Änderungen und abweichende Wiederherstellungs-IDs erfordern erneuten Abgleich. |
| `availability(c)` | Unabhängige nur lesende Ermittlung des Kundenergebnisses nach Commit in derselben Reihenfolge und Form wie `expected`. Die geöffnete Verbindung für die Datenbankprüfung verwenden. Belegungen, Disposition, manuelle Sperren und Google getrennt berücksichtigen. Keine Sollwerte als Istwerte zurückliefern. |

## Auswahl und Schutz

Bei `bucket` ist nur die geprüfte InnoDB-Tabelle mit Binärschlüssel, Inhalt und ETag zulässig. Bei `warehouse` müssen alle 13 Tabellen mit aktivem Gate dem I03-Schema entsprechen. Zusatztabellen, abweichende Strukturen, Trigger und Fremdschlüssel in beiden Richtungen sperren den Lauf. Weder Constraints noch Buchungssperren werden abgeschaltet.

Die Vorprüfung löst die Verknüpfungen in beiden Richtungen auf. Sie projiziert den kompletten Restbestand und prüft ihn erneut. Unbekannte oder nicht eindeutig abgegrenzte Daten sperren den gesamten vorgelegten Plan. Dazu zählen offene Anfragen, unklare Zahlungs- oder Versandlagen, fremde Bindungen, nicht unterstützte Dispositionen und historisch verknüpfte Nutzungen. Es gibt keine automatische Fristberechnung. Bereinigt werden ausschließlich eindeutig zugeordnete Onlinevorgänge einschließlich ihrer technischen Zeilen und abhängigen Dispositionsprotokolle. Das unveränderliche Lagerjournal, Prüfungen, Anfangsbestand, Artikel, manuelle Sperren und Vertragsfassungen bleiben bestehen. Eine V2-Liste behält ihre Struktur und alle übrigen Einträge. Nur eine geänderte Liste erhält einen neuen ETag. Es gibt keine Gegenbuchung auf die Lagermenge.

## Unterbrechung und Rückweg

Die Laufdatei speichert verschlüsselte, verkettete Zustände mit Zuordnung und Absicht vor jeder Kalenderänderung. Erst eine bestätigte externe Änderung erlaubt die Freigabe in der Datenbank. Die Datenbank bleibt währenddessen serialisiert. Fingerabdrücke und Zeilenanzahlen schützen den geplanten Stand. Alle Datenbankänderungen werden gemeinsam bestätigt oder zurückgerollt. Eine Unterbrechung kann ausschließlich externe Teilwirkungen hinterlassen. Die Kontrollabfrage nach dem Commit erkennt auch dessen verlorene Bestätigung.

- Vor dem ersten Effekt kann ein veralteter Plan nach Prüfung verworfen werden. Bei einem begonnenen Lauf nie durch eine neue Laufdatei eine Sperre umgehen.
- Bei unklarem Fortschritt dieselbe Laufdatei, Software, Zuordnung und denselben Schlüssel verwenden. Bestätigte Termine werden übersprungen. Nur ein noch unverändert beobachteter Termin darf nach Abgleich erneut bedingt bearbeitet werden. Fehlende oder beschädigte Nachweise, Drift oder ungeklärte Löschung erfordern manuelle Klärung bei geschlossener Buchung.
- Beim Rückspielen auf ein getrenntes Ziel jede Buchung gegen den tatsächlich wiederhergestellten Kalender prüfen. Bei neuer ID den alten Plan verwerfen. Vor einer neuen Freigabe muss der Datenbankmarker bereits separat bestätigt zur neuen ID passen. Zusätzlich `restored[ref]={old,current,verified:true}` im neuen Umfang belegen. Die alte ID muss bestätigt aufgehoben oder nachweislich manuell belegt sein. Ein dort liegender manueller Termin bleibt unverändert. Keine automatische Rücksicherung und keine Kalenderanlage durch dieses Kommando.
- Die Laufdatei schützt keine anderen Systeme vor einem Rückspielen. Nach neueren Änderungen zuerst Zahlungen, Rückmeldungen, Versand, Sperren, Lager und Kalender nachführen. Das Nachholen oder erneute Versenden externer Wirkungen ist ausgeschlossen.
