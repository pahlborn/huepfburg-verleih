# Netcup-Testinstallation

Zuerst das [Paket aus einem neuen Checkout bauen und isoliert testen](../../README.md). Die folgenden Angaben beschreiben den Betrieb. Für HB-DEV-001 ist kein Upload vorgesehen.

## Anmeldung für Atlas-Agenten

**Verbindlicher Zugang zur Netcup-Verwaltung mit Peter und Zwei-Faktor-Authentifizierung (2FA)**

1. Atlas öffnet bei jeder neuen oder abgelaufenen Verwaltungssitzung das [Netcup Customer Control Panel (CCP)](https://www.customercontrolpanel.de/) im internen Browser. Keine direkte Anmeldung an Plesk oder WCP.
2. Atlas blendet Peter den sicheren Anmeldedialog für E-Mail-Adresse oder Kundennummer und Passwort ein. Peter prüft die vom Passwortmanager angebotenen Daten oder ergänzt sie dort und bestätigt die Anmeldung.
3. Sobald Netcup den zweiten Faktor anfordert, blendet Atlas den sicheren TAN-Dialog ein. Peter gibt die aktuelle TAN persönlich ein und bestätigt sie. Ohne Peter und erfolgreich abgeschlossene 2FA bleibt der Verwaltungszugriff ausstehend.
4. Atlas prüft die angemeldete CCP-Ansicht und öffnet **Produkte → Webhosting → Lupe → Auto-Login WEB** für Plesk, Node.js und Datenbanken oder **Auto-Login MAIL** für Postfächer. Vor Änderungen Produkt, Domain, Umgebung und Freigabe prüfen.
5. Bei abgewiesener Anmeldung Peter informieren. Für einen neuen Versuch wieder den sicheren CCP-Dialog verwenden. Keine Zugangsdaten oder TAN im Chat anfordern, anzeigen oder protokollieren. Keine Sitzungslinks weitergeben. Nur benötigte Tabs offen halten.

Der Verzeichnisschutz der TEST-Website und die MySQL-Anmeldung der Anwendung sind getrennte Zugänge. Eine erfolgreiche CCP-Anmeldung bestätigt weder den Datenbankzugriff noch eine Betriebsfreigabe.

Siehe [Umgebungsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7667912408) und das private Betriebsregister für die Produktzuordnung.

## Betrieb der Testinstallation

Vor jedem späteren Austausch den aktiven Anwendungsstamm und die Node-Version feststellen. Dateien mit Prüfsummen, Hostkonfiguration samt Berechtigungen und einen konsistenten Datenbankexport getrennt geschützt sichern. Keine Schlüssel oder Buchungsdaten in Git übernehmen. Die Sicherung in einer isolierten Umgebung ohne externe Aufrufe prüfen. Zur Rückkehr das bisherige Verzeichnis und seine Konfiguration reaktivieren. Bei Datenänderungen zuerst neue Buchungen abgleichen, keinen alten Datenbestand blind zurückspielen.

Den Paketinhalt in ein eigenes Anwendungsverzeichnis auf dem Testhost übertragen. Beim Neuaufsetzen in Plesk dieses Verzeichnis als Anwendungsstamm, dessen leeren Unterordner `httpdocs` als Dokumentenstamm und `app.js` als Startdatei wählen. Node.js ab 24 verwenden und im Anwendungsverzeichnis `npm ci --omit=dev` ausführen.

Die bestehende Installation verwendet einen übergeordneten Anwendungsstamm und eine Startdatei im Unterverzeichnis. Für den Abgleich diese Zuordnung beibehalten. Die Bezeichnung des Unterverzeichnisses ist kein Versionsnachweis.

Eine eigene Testdatenbank anlegen und `schema.sql` einmalig importieren. Die Verbindung zu MySQL verwendet TLS mit Zertifikats- und Hostnamenprüfung. DB_HOST muss zum Serverzertifikat passen. Die App benötigt SELECT, INSERT und UPDATE auf booking_objects. In der Node.js-Umgebung PUBLIC_ORIGIN (vollständige HTTPS-Testadresse), DB_HOST, DB_NAME, DB_USER und DB_PASSWORD setzen. Die Anwendung neu starten.

Im Testbetrieb GOOGLE_TEST_CALENDAR_ID auf die vollständige ID eines eigenen sekundären Google-Testkalenders setzen. Die ID muss auf @group.calendar.google.com enden. Vor dem Start die Identität des Kalenders und die Schreibfreigabe für GOOGLE_CALENDAR_SERVICE_ACCOUNT prüfen. Vorzugsweise einen eigenen Dienstaccount verwenden, der ausschließlich auf diesen Testkalender schreiben darf. Ohne gültige Test-ID, mit der bisherigen Verleih-ID im Test oder bei gleichzeitig gesetzter Test-ID und BOOKING_LIVE=yes antwortet die Buchungs-API mit HTTP 503. Die Kalender-ID während offener Vorgänge nicht wechseln. Auch Testreservierungen schreiben bei gültigem Zugang echte Kalendereinträge. Den Testhost vor externen Buchungen schützen. Für den bisherigen Mailversand GOOGLE_MAIL_URL, BOOKING_MAIL_SECRET und ORDER_RECIPIENT setzen. BOOKING_LIVE für den Test ungesetzt lassen. Zugangsdaten ausschließlich auf dem Host hinterlegen.

Vor Freischaltung auf dem Host prüfen: Burgdetailseiten, Winterpause, Reservierung mit Kalendereintrag, Ablehnung einer zweiten Reservierung für dieselbe Burg und Zustellung beider E-Mails. Kalenderfreigabe nach Aufräumen der Testreservierung kontrollieren. Der Testadapter liest ausschließlich bei deaktiviertem Livebetrieb eine separat auf dem Host neben website.mjs bereitgestellte Datei namens mollie-test.key. Ohne diese Datei ist die Sofortzahlung im Testadapter deaktiviert. Keinen Schlüssel ins Paket legen. Die Zahlungsanfrage lässt die Methode offen. Welche Methoden tatsächlich angezeigt werden, ist am Testhost separat zu prüfen.

Für direkten SMTP-Versand SMTP_HOST, SMTP_USER und das Secret SMTP_PASSWORD setzen. Der Versand läuft mit TLS auf Port 465. SMTP_USER dient zugleich als Absender und Antwortadresse. Die Eingangsbestätigung geht an die im Formular angegebene E-Mail-Adresse, die Vermieternachricht an ORDER_RECIPIENT. Im Testmodus tragen beide Nachrichten den Zusatz TEST. Ein offener SMTP-Versandmarker erfordert eine manuelle Prüfung anhand der Message-ID, bevor eine Nachricht erneut versendet wird.
