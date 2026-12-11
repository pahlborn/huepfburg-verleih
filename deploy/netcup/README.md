# Netcup-Testinstallation

Aus dem Repository mit `sh deploy/netcup/pack.sh /pfad/zu/neuem-verzeichnis` ein Paket aus dem eingecheckten Website-Build erstellen. Nach Änderungen an Oberfläche oder Buchungslogik den Build zuvor mit `pnpm run build:booking` aktualisieren.

Den Paketinhalt in ein eigenes Anwendungsverzeichnis auf dem Testhost übertragen. In Plesk dieses Verzeichnis als Anwendungsstamm, dessen leeren Unterordner `httpdocs` als Dokumentenstamm und `app.js` als Startdatei wählen. Node.js ab 24 verwenden und im Anwendungsverzeichnis `npm ci --omit=dev` ausführen.

Eine eigene Testdatenbank anlegen und `schema.sql` einmalig importieren. Die App benötigt SELECT, INSERT und UPDATE auf booking_objects. In der Node.js-Umgebung PUBLIC_ORIGIN (vollständige HTTPS-Testadresse), DB_HOST, DB_NAME, DB_USER und DB_PASSWORD setzen. Die Anwendung neu starten.

Die Website nutzt die bestehende Google-Kalenderlogik. GOOGLE_CALENDAR_SERVICE_ACCOUNT benötigt Schreibzugriff auf den im Website-Build hinterlegten Kalender. Auch Testreservierungen schreiben bei gültigem Zugang echte Kalendereinträge. Den Testhost vor externen Buchungen schützen. Für den bisherigen Mailversand GOOGLE_MAIL_URL, BOOKING_MAIL_SECRET und ORDER_RECIPIENT setzen. BOOKING_LIVE für den Test ungesetzt lassen. Zugangsdaten ausschließlich auf dem Host hinterlegen.

Vor Freischaltung auf dem Host prüfen: Burgdetailseiten, Winterpause, Reservierung mit Kalendereintrag, Ablehnung einer zweiten Reservierung für dieselbe Burg und Zustellung beider E-Mails. Kalenderfreigabe nach Aufräumen der Testreservierung kontrollieren. Mollie-Zahlungen gehören noch nicht zu diesem Paket.

Für direkten SMTP-Versand SMTP_HOST, SMTP_USER und das Secret SMTP_PASSWORD setzen. Der Versand läuft mit TLS auf Port 465. SMTP_USER dient zugleich als Absender und Antwortadresse. Die Eingangsbestätigung geht an die im Formular angegebene E-Mail-Adresse, die Vermieternachricht an ORDER_RECIPIENT. Im Testmodus tragen beide Nachrichten den Zusatz TEST. Ein offener SMTP-Versandmarker erfordert eine manuelle Prüfung anhand der Message-ID, bevor eine Nachricht erneut versendet wird.
