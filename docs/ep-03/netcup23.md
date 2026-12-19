# HB-DEV-023 · Paketprüfung und Vermieterzugang

## Stand und Zuständigkeit

Der Lieferumfang von #73 verbindet die Oberfläche mit dem Vertrag aus #72. Der eigene Zweig kann die Schnittstelle isoliert testen. Erst nach Zuweisung beider Köpfe durch Atlas-0-4 folgt die gemeinsame Prüfung. Der Adapter und seine Laufzeitmodule sind notwendige Teile des gemeinsamen Pakets. Bei fehlendem Adapter endet der eigenständige Start mit Fehler. Es gibt keinen Ersatzspeicher. Nur DEV, keine Bereitstellung.

## Bauen

Im neuen Checkout nach der [Projektanleitung](../../README.md) den Kundenexport bauen. Für die internen Seiten esbuild 0.28.2 als Kommando im Suchpfad oder als absoluten Pfad in ESBUILD bereitstellen. Der Entwurf stammt unverändert aus [#70, R06](https://github.com/pahlborn/huepfburg-verleih/blob/fe1c7d1c0a303a43a71632ef0f6c72fe359002af/docs/hb-dok-002/HB-DOK-002-R06.html). Ein flacher Checkout benötigt das Quellobjekt oder eine separate geprüfte Kopie. Weder #70 integrieren noch die Datei im öffentlichen Export ablegen.

```sh
tmp=$(mktemp -d)
git fetch origin fe1c7d1c0a303a43a71632ef0f6c72fe359002af
git show fe1c7d1c0a303a43a71632ef0f6c72fe359002af:docs/hb-dok-002/HB-DOK-002-R06.html > "$tmp/R06.html"
export HB_GUIDE_R06="$tmp/R06.html"
sh deploy/netcup/pack.sh "$tmp/paket"
(cd "$tmp/paket" && npm ci --no-audit --no-fund --omit=dev)
```

Der Paketbau prüft SHA-256 `40eda0182a8e4a4b18f7c2039ee0fba0ac13641efd474987484e4c8d5c2994d5`. Ohne R06 oder bei Abweichung das Paket verwerfen. Auch bei jedem Abruf prüft der Server die Datei vor der Ausgabe. Bei fehlender oder veränderter Vorlage bleibt die Vorschau gesperrt. Es gibt keinen Ersatzentwurf. Vor einer Übergabe zur Bereitstellung müssen zusätzlich `adapter.mjs` und `runtime/` vorhanden sein. Das Skript ruft den Build von #72 bei vorhandenem Quellmodul automatisch auf. Auf #73 allein bricht der reguläre Paketbau ab. Nur für die isolierten Nachweise hier stattdessen `sh deploy/netcup/pack.sh "$tmp/paket" --interface-test` verwenden. Diese Option bleibt im Bauprozess und gelangt nicht ins Paket.

## Lieferumfang und Betriebsvoraussetzungen

- Ausschließlich der leere Ordner `httpdocs` ist Dokumentenstamm. Der Reverse Proxy reicht die unveränderte öffentliche Hostangabe, Origin, Cookies und die CSRF-Kopfzeile an den Node-Prozess weiter. Keine Direktfreigabe des Anwendungsverzeichnisses oder Zwischenspeicherung interner Antworten.
- `app.js` startet HTTP. `routes.mjs` und `internal.mjs` kontrollieren die internen Wege. `internal/dispo.html`, `internal/lager.html` und `internal/guides.html` sind geschützte Vorlagen. Der Kundenteil bleibt in `booking-site.mjs` und `website.mjs`. Hinzu kommen Mailer, Speicherbibliothek, Schema, npm-Manifest und Sperrdatei sowie im gemeinsamen Paket der Adapter mit Laufzeitmodulen. Der lokale Entwicklungsserver, Testschlüssel, Beispiele und Testprogramme gehören nicht hinein.
- Die [Betriebsanleitung](../../deploy/netcup/README.md) gilt für die externe TEST-Konfiguration. PUBLIC_ORIGIN ist der exakte HTTPS-Ursprung ohne abschließenden Schrägstrich. BOOKING_LIVE bleibt ungesetzt. Den gemeinsamen Datenbestand nach den Migrationsvorgaben aus #72 vorbereiten. Keine automatische Initialisierung des Bestands. Die letzten verbindlichen Verfügbarkeits- und Reservierungsprüfungen liegen im gemeinsamen Dienst. Die Kundenanzeige vereinigt gesperrte Tage und Winterzeiten mit dem externen Kalender und liefert nur öffentliche Zeitangebote. Eine ausgefallene Teilabfrage ergibt keine Freimeldung.
- Der allgemeine TEST-Zugang allein berechtigt nicht zur internen Nutzung. Einen eigenen zufälligen Vermieterschlüssel mit 32 Zufallsbytes geschützt erzeugen und als 43 Zeichen Base64url ohne Padding im Tresor hinterlegen. Nur dessen SHA-256 über die 43 Zeichen ohne Zeilenumbruch als 64 kleine Hexzeichen in OWNER_KEY_SHA256 konfigurieren. Kein frei gewähltes Passwort. OWNER_RIGHTS ist eine explizite Kommaliste mit read und nach Bedarf plan, stock, inspect, handover. Fehlt die Konfiguration oder enthält sie unbekannte Rechte, bleiben die internen Seiten und APIs gesperrt. Kein Kontensystem.
- Einstieg über `/intern/`, Lager unter `/intern/lager`, drei Entwürfe für Peter unter `/intern/anleitungen`. Über die interne Navigation abmelden. Die bisherige Prüfansicht `/api/pruefen` verlangt zusätzlich zur Sitzung mit plan den bisherigen Prüfschlüssel für die API. Zeitänderungen verlangen plan, Lageränderungen stock. Die Disposition prüft die übergebenen Sitzungsrechte im Dienst. Die Hintergrundprüfung ist über HTTP gesperrt. Kundenlinks für Einladungen und Zahlungen bleiben eigene Wege.
- Die Vermieteranmeldung gilt zehn Minuten ab der letzten Aktivität und höchstens acht Stunden. Eingaben, Tastendrücke, Klicks und Scrollen im sichtbaren Formular melden Aktivität. Ein offener Tab allein verlängert die Sitzung nicht. Abmelden beendet sie auch in anderen Prozessen.
- Für einen einzelnen Linux-Host mit lokalem, dauerhaft beschreibbarem Dateisystem und Node.js mit `node:sqlite`. Alle Prozesse desselben Pakets verwenden das private Verzeichnis `.owner-state` neben der Startdatei außerhalb des Dokumentenstamms. Es gehört dem Anwendungskonto (0700, Datei 0600). Die Datei enthält ausschließlich Prüfwerte und Zeiten für maximal 128 Sitzungen. Sie gehört weder ins Paket noch in einen Export. Prozesswechsel bei gleichem Paket und Profil erhalten die Sitzung. Bei Wechsel von Schlüssel, Rechten oder Paket alle alten Prozesse zuerst stoppen und einen frischen Sitzungsspeicher verwenden, auch beim Rückwechsel. Bei fehlendem geschütztem Speicher bleibt der interne Zugriff gesperrt. Bei unterbrochenem Speichern vor erneuter Eingabe den Vorgang anhand der Referenz prüfen. Direkte Links, Rücknavigation und Cookies ersetzen keine Prüfung auf dem Server.

## Isolierte Nachweise

Nach dem Build aus dem Projektstamm mit Node 24 und 26, Python Playwright, Chromium, OpenSSL und der [lokalen InnoDB-Umgebung](../../dev/innodb/local.md). Keine Zugangsdaten übernehmen. HB_MARIADB_BASE verweist auf die lokale Testinstallation, CHROMIUM auf das Testprogramm.

```sh
export HB_DEV_PACKAGE="$tmp/paket"
node tests/access23.mjs "$HB_DEV_PACKAGE"
node tests/booking.mjs "$HB_DEV_PACKAGE"
python tests/isolated23.py
python tests/mobile23.py
python dev/kalender/key_test.py
python dev/kalender/ablauf21_test.py
```

Der isolierte Browserlauf startet die Paketdatei über einen temporären HTTPS-Proxy auf Loopback. Nur im Testprozess ersetzt ein Import-Hook den Adapter mit der vereinbarten Schnittstelle zum lokalen InnoDB-Dienst. Er prüft die TLS-Optionen des Pools, jedoch keine Verbindung zum Zielsystem. Die Uhr der Testdaten ist festgelegt. Beide Ansichten prüfen Anmeldung, Kalender, Zeitänderung, Lager, alle R06-Modelle und Abmeldung einschließlich Browser-Zurück. Der Mobiltest prüft die tatsächliche Sichtbarkeit und den Fokus bei 360 Pixeln. Die Formularmatrix und die Zahlungsweiterleitung im lokalen Entwicklungsserver verwenden ausschließlich synthetische Daten. Der unveränderte gemeinsame Paketstart mit dem echten Adapter ist ein nachgelagerter eigener Nachweis.
