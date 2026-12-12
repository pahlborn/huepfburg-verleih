# Netcup-Testinstallation

Zuerst das [Paket aus einem neuen Checkout bauen und isoliert testen](../../README.md). Die folgenden Angaben beschreiben den Betrieb. Für HB-DEV-001 ist kein Upload vorgesehen.

Vor jedem späteren Austausch den aktiven Anwendungsstamm und die Node-Version feststellen. Dateien mit Prüfsummen, Hostkonfiguration samt Berechtigungen und einen konsistenten Datenbankexport getrennt geschützt sichern. Keine Schlüssel oder Buchungsdaten in Git übernehmen. Die Sicherung in einer isolierten Umgebung ohne externe Aufrufe prüfen. Zur Rückkehr das bisherige Verzeichnis und seine Konfiguration reaktivieren. Bei Datenänderungen zuerst neue Buchungen abgleichen, keinen alten Datenbestand blind zurückspielen.

Den Paketinhalt in ein eigenes Anwendungsverzeichnis auf dem Testhost übertragen. Beim Neuaufsetzen in Plesk dieses Verzeichnis als Anwendungsstamm, dessen leeren Unterordner `httpdocs` als Dokumentenstamm und `app.js` als Startdatei wählen. Node.js ab 24 verwenden und im Anwendungsverzeichnis `npm ci --omit=dev` ausführen.

Die bestehende Installation verwendet einen übergeordneten Anwendungsstamm und eine Startdatei im Unterverzeichnis. Für den Abgleich diese Zuordnung beibehalten. Die Bezeichnung des Unterverzeichnisses ist kein Versionsnachweis.

Eine eigene Testdatenbank anlegen und `schema.sql` einmalig importieren. Die Verbindung zu MySQL verwendet TLS mit Zertifikats- und Hostnamenprüfung. DB_HOST muss zum Serverzertifikat passen. Die App benötigt SELECT, INSERT und UPDATE auf booking_objects. In der Node.js-Umgebung PUBLIC_ORIGIN (vollständige HTTPS-Testadresse), DB_HOST, DB_NAME, DB_USER und DB_PASSWORD setzen. Die Anwendung neu starten.

Die Website nutzt die bestehende Google-Kalenderlogik. GOOGLE_CALENDAR_SERVICE_ACCOUNT benötigt Schreibzugriff auf den im Website-Build hinterlegten Kalender. Auch Testreservierungen schreiben bei gültigem Zugang echte Kalendereinträge. Den Testhost vor externen Buchungen schützen. Für den bisherigen Mailversand GOOGLE_MAIL_URL, BOOKING_MAIL_SECRET und ORDER_RECIPIENT setzen. BOOKING_LIVE für den Test ungesetzt lassen. Zugangsdaten ausschließlich auf dem Host hinterlegen.

Vor Freischaltung auf dem Host prüfen: Burgdetailseiten, Winterpause, Reservierung mit Kalendereintrag, Ablehnung einer zweiten Reservierung für dieselbe Burg und Zustellung beider E-Mails. Kalenderfreigabe nach Aufräumen der Testreservierung kontrollieren. Der Testadapter liest ausschließlich bei deaktiviertem Livebetrieb eine separat auf dem Host neben website.mjs bereitgestellte Datei namens mollie-test.key. Ohne diese Datei ist die Sofortzahlung im Testadapter deaktiviert. Keinen Schlüssel ins Paket legen. Die Zahlungsanfrage lässt die Methode offen. Welche Methoden tatsächlich angezeigt werden, ist am Testhost separat zu prüfen.

Für direkten SMTP-Versand SMTP_HOST, SMTP_USER und das Secret SMTP_PASSWORD setzen. Der Versand läuft mit TLS auf Port 465. SMTP_USER dient zugleich als Absender und Antwortadresse. Die Eingangsbestätigung geht an die im Formular angegebene E-Mail-Adresse, die Vermieternachricht an ORDER_RECIPIENT. Im Testmodus tragen beide Nachrichten den Zusatz TEST. Ein offener SMTP-Versandmarker erfordert eine manuelle Prüfung anhand der Message-ID, bevor eine Nachricht erneut versendet wird.
