# HB-DEV-003 · Phase 1 · 12. Dezember 2026

[Auftrag #5](https://github.com/pahlborn/huepfburg-verleih/issues/5) · Ausgangspunkt 022f18d · Testkonzept-Mollie-Buchungsablauf.html, Version 1 vom 12.12.2026. Nur der Direktweg im Testmodus bietet den integrierten Checkout. Der Anfrageweg endet nach der Eingangsbestätigung. Für sämtliche Fälle bleibt der Einstieg über einen freigegebenen E-Mail-Link blockiert. Kein externer Lauf, keine Abnahme.

## Nachweise lesen und wiederholen

Sauberen Checkout nach [README](../../README.md) mit Node 24.24.0, pnpm 12.3.4 und npm 11.21.3 bauen, paketieren und vor npm ci hashen. Zusätzlich nach dem Build `pnpm exec tsc --noEmit --incremental false` ausführen. Next vergibt pro Build eine eigene ID. Der Rücklauf in #5 ordnet die Prüfsummen dem jeweiligen Paket zu.

- **P** steht für den ersten Pakettest in [tests/booking.mjs](../../tests/booking.mjs), **T** für die dort mit der jeweiligen TC-Nummer benannten Tests. Ausführung mit `node tests/booking.mjs /pfad/zum/paket`. Synthetischer Mini-Zirkus, Selbstabholung, heute + 30 Tage, 169 EUR. SQLite mit SQL-Anpassung, Google und Mollie per fetch simuliert, SMTP-Transport ersetzt. Die TLS-Prüfung liest die Optionen ohne Verbindungsaufbau.
- **UI** prüft acht Antworten auf der exportierten Zahlungsseite mit [Playwright](../../tests/payment-ui.py). Nach dem Build mit Python, Playwright und Chromium `CHROMIUM=/pfad/zu/chromium python tests/payment-ui.py` ausführen. Alle Routen werden lokal beantwortet oder blockiert. Die Antworten sind vorgegeben, keine durchgängige Browserbuchung.
- **Code** bezeichnet die Inspektion von worker/service.js, worker/direct-payment.js und der Statusseite. **Simuliert** bezieht sich nur auf das beschriebene Szenario. **Teil** benennt die offene Teilprüfung. **Blockiert** erfordert eine Funktion, Umgebung oder Entscheidung. **Vorschlag** ist ungeprüft und fachlich offen.

## Testmatrix

Fall | Soll | Ist und Grenze | Nachweis | Status
---|---|---|---|---
TC-001 | Freier Termin, korrekter Endpreis, eine Sperre | 169 EUR, Datum, MINI und eine Reservierung | P | Simuliert
TC-002 | Testmodus und freie Methodenwahl | Kein method im POST, Testantwort, echte Anzeige offen | P, T030 | Teil
TC-003 | Ein Gewinner, Alternativen für zweiten Kunden | Parallel eine Sperre, Verlierer erhält Konflikt. Kalender lädt erneut, Alternativen im Formular ungeprüft | T, Code | Teil
TC-004 | Bei Änderung vor Zahlung erneut prüfen | Falsche Summe und Belegung abgewiesen. Erneute Preisbestätigung im Browser offen | P, T | Teil
TC-005 | Anfrage, zwei Mails, Freigabe mit einem Link | Eingang und zwei Nachrichten simuliert, Freigabe und Link fehlen | T | Teil
TC-006 | Ablehnen, absagen, freigeben | Kein Ablehnungsablauf | Code | Blockiert
TC-007 | Zwei Tabs, ein Versuch | Kein Anfragelink. Direktwiederholung separat geprüft | Code, P | Blockiert
TC-008 | Alter Link führt zu Status oder Neubuchung | Kein Anfragelink | Code | Blockiert
TC-009 | Offenen Checkout fortsetzen | Gleiche URL nur bei open, Schaltfläche sichtbar | T, UI | Simuliert
TC-010 | Bezahlt, ein Eintrag, zwei Bestätigungen | Rückkehr zuerst, Wiederholung und Webhook ohne Duplikate | P, UI | Simuliert
TC-011 | Endgültigen Fehler anzeigen, Termin freigeben | failed, eigener Eintrag entfernt, neue Prüfung | T, UI | Simuliert
TC-012 | Einzelversuch scheitert, Gesamtzahlung offen | Sperre und ID bleiben erhalten, danach paid. Methodenwechsel im Checkout offen | T | Teil
TC-013 | Nur bei endgültigem Abbruch freigeben | canceled mit eigenem Text, open hält Termin | T, UI | Simuliert
TC-014 | Unklaren Versuch sperren und Kontakt anbieten | pending, Timeout und unbekannter Status ohne Zweitstart, Referenz und Kontakt | T, UI | Simuliert
TC-015 | Autorisierung getrennt behandeln | authorized mit Folgezustand paid oder canceled | T, UI | Simuliert
TC-016 | Bestätigung ohne Rückkehr | Webhook allein genügt, Timer im Hostbetrieb ungeprüft | T | Simuliert
TC-017 | Vor, bei und nach Linkfrist prüfen | Frist und Link fehlen | Code | Blockiert
TC-018 | Laufende Zahlung über Frist halten | pending bis paid simuliert, fachliche Frist fehlt | T014 | Teil
TC-019 | Nach Ablauf neu prüfen und nummerieren | expired, Freigabe, neue Referenz beim Direktweg | T, UI | Simuliert
TC-020 | Altvorgang verdrängt Nachfolger nicht | Alter POST führt zur Statusseite, dritter Antrag gesperrt. Alternativen im Browser offen | T | Teil
TC-021 | Späte Zahlung ohne zweite Buchung | Konflikt gespeichert, Kontakt bei unknown. Ausfall der Freigabe separat geprüft | T, UI | Simuliert
TC-022 | Frist in Europe/Berlin auch bei Zeitumstellung | Fristmodell und Link fehlen | Code | Blockiert
TC-023 | Kartenzahlung abschließen | Profil und Checkout extern ungeprüft | Phase 2 | Blockiert
TC-024 | Pay by Bank, Rückkehr und Abbruch | Keine reale Methodenauswahl | Phase 2 | Blockiert
TC-025 | Überweisung bis Zahlung oder Ablauf halten | pending bis paid oder expired simuliert, Bankreferenz und Frist offen | T014 | Teil
TC-026 | Klarna-Autorisierung und Einzug trennen | Zustände simuliert, Klarna-Profil ungeprüft | T015 | Teil
TC-027 | Parallele Rückkehr und doppelte Webhooks | Eine Buchung, ein Ereignis und zwei Versandversuche | T | Simuliert
TC-028 | Unterbrochene Anlage wieder zuordnen | Zwei Speicherfehler, identischer POST, Zeitgrenze und Webhook allein geprüft | T | Simuliert
TC-029 | Alter Fehler lässt Neubuchung intakt | Alter Webhook nach neuer Zahlung ohne Nebenwirkung | T | Simuliert
TC-030 | Falsche Zahlungsdaten zurückhalten | Betrag, Währung, Referenz und Modus blockiert, Abweichung gespeichert | T | Simuliert
TC-031 | Bei Kalenderfehler intern halten und wiederholen | PATCH-Fehler, fehlendes, umbenanntes oder transparentes Ereignis, Wiederherstellung und Freigabeausfälle geprüft | T | Simuliert
TC-032 | Je Postfach eine Bestätigung mit Referenz | Zwei simulierte Empfänger und Message-IDs, echte Eingangszeiten fehlen | P, T | Teil
TC-033 | Nur sicher gescheiterten Empfänger wiederholen | DNS-Fehler und SMTP 451, stabile ID, anderer Empfänger einmal | T | Simuliert
TC-034 | Unklare Zustellung vor Wiederholung klären | Keine Doppelübergabe bei Antwortverlust, Postfachabgleich offen | T | Teil
TC-035 | Vorgang und Kontakt sichtbar | Referenz und Kontakt, kein Rückrufauftrag. Operative Suche offen | T, UI | Teil
TC-036 | Ablauf ohne Erinnerung | Keine SMTP-Aufträge, Freigabe und direkter Altvorgang geprüft. Postfächer offen | T | Teil
TC-037 | Einmalige Mail nach Wartezeit | Wartezeit und Versand offen | UC-08 | Vorschlag
TC-038 | Erfolg verdrängt geplante Statusmail | Keine geplanten Statusmails vorhanden | UC-08 | Vorschlag
TC-039 | Einmaliger Hinweis nach Scheitern | Text und Versand offen | UC-08 | Vorschlag
TC-040 | Absage mit Alternativen ohne zweite Mail | Ablehnung und Text offen | UC-08 | Vorschlag
TC-041 | Keine Fehlermail bei Methodenwechsel | T012 deckt nur heutiges Verhalten ab | UC-08 | Vorschlag
TC-042 | Statusmail je Empfänger einmalig wiederholen | T033 betrifft Buchungsbestätigungen, Statusmails offen | UC-08 | Vorschlag

## Technische Grenzen und Klärfälle

- Der [Mollie-Gesamtstatus](https://docs.mollie.com/docs/handling-payment-status) entscheidet. Identische Zahlungsanlage ist bei fehlender ID nur innerhalb von 59 Minuten ab gespeichertem Start mit derselben Herkunft zulässig. Eine Minute Reserve vor Ablauf des [einstündigen Idempotenzfensters](https://docs.mollie.com/reference/api-idempotency). Keine Mietfrist. Fehlen ID, Webhook und erneuter POST, anhand der Vorgangsnummer im Testprofil nachsehen und mit Auftrag, Betrag und Währung abgleichen. Keine erneute Zahlung anweisen. Die interne Warteschlange benötigt eine bekannte ID und eine laufende Anwendung.
- Neue direkte Testvorgänge erhalten eine zusätzliche Sperre in test/holds/ je Burg. Nur die zugehörige Referenz darf bei bestätigter Freigabe entfernt werden. Bei fehlendem oder verändertem Kalendereintrag zuerst ursprüngliche Referenz, Burg, Datum, Sichtbarkeit der Belegung und mögliche Fremdbelegung abgleichen. Nach Wiederherstellung erneut abgleichen. Bei conflict-after-release oder releasePending sowohl Datenbank als auch Kalender kontrollieren, keine fremde Buchung ändern. Für Altbestand ohne Sperren ist ein gesonderter Abgleich nötig. Eine Kalenderlöschung allein storniert keine Buchung.
- SMTP im Paket mit Nodemailer 10.6.6. Automatische Wiederholung bei EDNS oder vorübergehender negativer SMTP-Antwort (4xx). Bei unklarer Übergabe anhand von smtp/-Marker, Message-ID, Serverprotokoll und Empfängerpostfach klären. Keine blinde Wiederholung. [Fehlerfelder](https://nodemailer.com/errors) und [SMTP §4.2.5](https://www.rfc-editor.org/rfc/rfc5321#section-4.2.5). Der alternative Google-Mailweg ist ungeprüft.
- Atlas0 klärt mit Peter die Verbindlichkeit von Anfragen, Ablehnung, Freigabe und Linkversand, Fristen je Einstieg einschließlich kurzfristiger Mieten und laufender Überweisungen sowie UC-08. Weder 15 Minuten noch 24 Stunden werden als Geschäftsregel vorausgesetzt.

## Testbereitstellung und Rückweg nach gesonderter Freigabe

1. Atlas0 bestätigt Testfenster und freigegebenen Commit. App-Stamm, Startdatei, Node-Version, Konfiguration mit Rechten, aktuellen Dateistand mit Hashes und konsistenten DB-Export geschützt sichern. Wiederherstellung isoliert ohne Außenwirkung erproben. Paket mit geprüften Hashes in getrenntem Verzeichnis vorbereiten.
2. Getrennte leere MySQL-Testdatenbank mit schema.sql, TLS samt Hostnamenprüfung und minimalen Rechten vorsehen. Keine Altvorgänge übernehmen. Eigenen Kalender verwenden. Die Kalender-ID ist derzeit fest im Worker hinterlegt. Vor Bereitstellung separat abgestimmte Umstellung und Nachweis der Isolation verlangen. Nur Testschlüssel, kein Livebetrieb, zwei kontrollierte Postfächer und kontrollierte Empfänger. Zugangsschutz prüfen, Webhook separat erreichbar machen und Aufrufbegrenzung vorsehen. Keine Geheimnisse im Paket.
3. Bei Freigabe je Einstieg und Methode denselben Vorgang über Zahlungs-ID, Referenz, DB, Kalender und beide Postfächer mit Zeit und Message-ID nachweisen. Nur eigene Testtermine nach gesichertem Abschluss bereinigen, interne Sperre und Kalender kontrollieren. Private Protokolle getrennt verwahren.
4. Bei falschem Modus, ungeschütztem Zugang, TLS- oder Zuordnungsfehler, falschem Preis, Doppelbelegung oder unklarer Zustellung Test stoppen, Neuanlagen sperren und offene Zahlungsereignisse sichern. Vorherigen Startpfad mit gesicherter Konfiguration und vorheriger Datenbank reaktivieren. Keine neueren Daten überschreiben. Offene Vorgänge vor Rückschaltung abgleichen, Zugriffsschutz, Start und Kalender erneut prüfen.
