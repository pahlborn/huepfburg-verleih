# EP-02 · Dauerhafter Testkatalog für Buchung und Zahlung

**Entwurf zur Freigabe durch Peter.** Keine Ausführungsfreigabe. Die [ursprüngliche Testmatrix](phase-1.md) bleibt als historischer Nachweis erhalten. Die IDs TC-001 bis TC-042 behalten ihre Bedeutung. Die Abschnitte 8 und 9 sind Vorschläge. Der Katalog betrifft die Direktzahlung und den Anfrageweg. Spätere Mandats-, Storno- und Bestandsprozesse haben eigene Anforderungen.

## Softwareversion und Freigabe

Erste geplante Produktfreigabe **V1.0.0**. Der Buchstabe V gehört zur Anzeige und zum Git-Tag. In den Paketdateien steht die numerische Version ohne V.

| Stand | Kennzeichnung |
|---|---|
| Entwicklung | Zielversion und genauer Commit, z. B. „Ziel V1.0.0 · DEV · Commit …“ |
| Zur Abnahme eingereichter Kandidat | V1.0.0-rc.1, V1.0.0-rc.2 usw. für geänderte Kandidaten. Keine nachträgliche Umbenennung alter Testläufe. |
| Freigegebener Stand | V1.0.0 erst nach dokumentierter Abnahme und Peters Freigabe. Unveränderlicher Git-Tag am freigegebenen Commit. |
| Folgeversionen | V1.0.1 für kompatible Fehlerkorrekturen, V1.1.0 für kompatible Erweiterungen, V2.0.0 für inkompatible Änderungen. |

Jeder Lauf nennt Zielversion und tatsächlich geprüften Stand. Für Altstände ohne Release-ID den Commit und den Paketbeleg verwenden. Eine Konfigurationsänderung bekommt eine eigene Revision. Bei geänderten Artefakten oder geänderter Konfiguration betroffene Fälle erneut prüfen. Vor Freigabe Versionsprotokoll mit Katalogstand, Ergebnissen, offenen Abweichungen und freigegebenem Paket verknüpfen. Eine Produktivsetzung erfordert einen eigenen Auftrag.

## Anwendung nach Änderungen

- ★ Kurzer Smoketest bei Änderungen an Geschäftsvorfällen. TC-001, 002, 023, 010 und 032 lassen sich an einer Kartenbuchung prüfen. Zusätzlich TC-003, 013 und 014 isoliert simulieren. Die drei neuen Vorschläge nach Freigabe in den Kurzlauf aufnehmen.
- Ergänzend alle vom geänderten Geschäftsvorfall betroffenen Fälle und ihre Fehlerwege prüfen. Den vollständigen freigegebenen Katalog vor einer Versionsfreigabe auswerten. Vorhandene externe Nachweise getrennt vom aktuellen Lauf führen. Keine externen Buchungen ohne entsprechenden Auftrag.
- Störungen, falsche Ziele, Parallelität und Zahlungskonflikte isoliert simulieren. Keine echten Kundendaten, Zahlungen oder Empfänger. Ungeklärte Regeln, fehlende Funktionen oder fehlende Testmöglichkeiten als blockiert mit Grund führen.
- IDs nie neu vergeben. Bei geänderten Erwartungen den bisherigen Stand über Git erhalten und den geprüften Katalogstand je Lauf nennen.

## Versionsprotokoll in der Entwicklungsdokumentation

Unter `docs/ep-02/testprotokolle/<vollständiger Quellcommit>.md` je geprüfter Version ein Protokoll führen. [Erstes Versionsprotokoll](testprotokolle/4fa1770b4b8a9ca2f30019b57b6930e495692e38.md). Bei abweichendem Paket oder geänderter Konfiguration einen eigenen Lauf ergänzen. Abgeschlossene Ergebnisse erhalten. Falls kein eindeutiger Commit vorliegt, den historischen Sonderstand separat kennzeichnen.

**Vor dem Lauf** · Agent bestätigt gelesenen Registerstand, Berechtigung und tatsächliche Zuordnung. Lauf-ID, Datum und Zeit (Europe/Berlin), Prüfer, Installations-ID, Konfigurationsrevision, Commit, SHA-256 von Paket und Worker oder unveränderlichen Belegverweis, Katalogcommit und Auftrag erfassen. Zuordnung und Komponentenstand anhand der gültigen Registerrevision festhalten. Je Komponente Version und Nachweisart (gemessen, konfiguriert, deklariert, unbekannt), bei Diensten API-Version, Modus und Prüfdatum. Keine Zugangsdaten. Bei unklarer Zielumgebung vor Außenwirkung stoppen.

**Nach dem Lauf** · Eine Zeile je ID und Variante mit Prozess-ID, Sollverweis, Ist, Urteil, Nachweisart, Beleg und Fehler-ID. Private technische Details ausschließlich im zugehörigen privaten Nachweis. Öffentlich nur freigegebene Angaben. Beim Versionsabschluss Umfang, Zählung nach Urteil, offene Risiken und Abnahmeentscheidung ergänzen. Keine Vermischung verschiedener Builds oder nachträgliche Wertung ungeprüfter Fälle.

## Rückgabe des Testagenten

Pro Lauf Datum, Softwarestand, Katalogstand und Umgebung nennen. Pro ID eine eigene Zeile mit **ID · Ist-Ergebnis · Urteil · Nachweisart und Beleg · ggf. Fehler/Grund**. Unterfälle einzeln ausweisen, z. B. TC-024a und TC-024b. Gesamtfall nur bestanden, wenn alle angeforderten Varianten bestehen. Keine Doppelzählung der Unterfälle.

Urteile **bestanden / fehlgeschlagen / blockiert / nicht ausgeführt**. Nachweisart **isoliert simuliert / extern auf TEST**. Bei gleicher Referenz können mehrere IDs denselben Beleg nutzen. Protokolle privat halten. Ein fehlgeschlagener oder blockierter Pflichtfall verhindert einen grünen Kurzlauf.

## 1. Buchungsbeginn und Auswahl

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-001 ★ | Direktbuchung für freien Termin | Burg, Zeitraum und Endpreis stimmen. Genau eine Vormerkung.
TC-002 ★ | Zahlungsarten anzeigen | Testmodus aktiv. Alle für diesen Vorgang verfügbaren Methoden sind frei wählbar.
TC-003 ★ | Zwei Kunden wählen dieselbe Burg gleichzeitig | Nur eine Belegung. Zweiter Kunde erhält Konflikthinweis und Alternativen.
TC-004 | Preis oder Verfügbarkeit ändert sich | Neuen Preis bestätigen lassen oder Alternativen zeigen. Kein Abschluss zu veralteten Bedingungen.

## 2. Anfrage und Zahlungslink

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-005 | Anfrage absenden und freigeben | Kunde erhält Eingangsbestätigung, Vermieter Prüfauftrag. Erst nach Freigabe ein Zahlungslink.
TC-006 | Anfrage ablehnen | Absage senden, Vormerkung aufheben, keine Zahlung starten.
TC-007 | Zahlungslink in zwei Tabs öffnen | Beide zeigen denselben Vorgang. Höchstens ein Zahlungsstart.
TC-008 | Alten Link öffnen | Bei Ablauf Neubuchung anbieten, bei Zahlung Bestätigung anzeigen. Kein Zweiteinzug.

## 3. Zahlung und Rückkehr

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-009 | Offene Zahlung wieder aufrufen | Offenen Status anzeigen. Denselben Checkout fortsetzen, sofern noch zahlbar.
TC-010 ★ | Erfolgreich bezahlen und zurückkehren | Eine bezahlte Buchung, ein gebuchter Kalendertermin, Datum gesperrt und je eine Bestätigung.
TC-011 | Gesamtzahlung endgültig fehlgeschlagen | Fehler anzeigen, nur eigene Vormerkung lösen, erneute Prüfung ermöglichen.
TC-012 | Einzelversuch scheitert, Checkout bleibt offen | Zahlungs-ID und Sperre bleiben erhalten. Methodenwechsel im selben Checkout möglich.
TC-013 ★ | Gesamtzahlung endgültig abgebrochen | Abbruch anzeigen, eigene Sperre lösen, keine Buchungsbestätigung. Fenster schließen allein genügt nicht.
TC-014 ★ | Zahlung ausstehend oder Statusabruf gestört | Keine zweite Zahlung oder Freigabe. Prüfhinweis, Referenz und Kontakt anbieten.
TC-015 | Betrag nur autorisiert | Noch keine Bezahltmeldung. Zweitstart sperren, Einzug oder Aufhebung derselben Zahlung abgleichen.
TC-016 | Bezahlt, Browser vor Rückkehr geschlossen | Server bestätigt die Buchung einmalig. Auslöser separat belegen oder als ungeklärt melden.

## 4. Fristen und Neubuchung

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-017 | Unbenutzten Link an der Fristgrenze öffnen | Unmittelbar davor gültig, ab Fristende kein neuer Zahlungsstart.
TC-018 | Zahlung läuft über Fristende hinaus | Termin bis zur eindeutigen Klärung halten. Spätere Bestätigung einmal verarbeiten.
TC-019 | Nach endgültigem Ablauf neu buchen | Alte Sperre lösen. Verfügbarkeit erneut prüfen und neue Referenz vergeben.
TC-020 | Zwischenzeitlich hat ein anderer Kunde gebucht | Alter Link verdrängt die neue Buchung nicht. Alternativen anbieten.
TC-021 | Zahlung trifft nach Terminfreigabe ein | Keine Doppelbelegung. Konflikt dokumentieren und Klärung anzeigen.
TC-022 | Zeitumstellung oder kurzfristiger Mietbeginn | Link und Website zeigen dieselbe gültige Frist in Europe/Berlin. Freigegebene Kalendertagsregeln in Ortszeit anwenden.

## 5. Zahlungsarten

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-023 ★ | Karte erfolgreich testen | Testzahlung bezahlt und genau einmal verbindlich gebucht.
TC-024 | Pay by Bank | a · Erfolg mit Rückkehr ergibt genau eine Buchung. b · Abbruch ergibt keine Bestätigung. Nur beim endgültigen Abbruch freigeben.
TC-025 | Überweisung mit späterem Ergebnis | Bis zur Klärung gesperrt. a · Bei Zahlung einmal buchen. b · Bei endgültigem Ablauf freigeben.
TC-026 | Klarna, falls angeboten | Autorisierung und Einzug unterscheiden. Fehlendes Angebot dokumentieren.

## 6. Wiederholungen und Datenkonsistenz

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-027 | Doppelte Zahlungsrückmeldung bei gleichzeitiger Rückkehr | Genau eine Buchung, ein Kalendereintrag und eine Bestätigung je Empfänger.
TC-028 | Unterbrechung nach Zahlungsanlage vor Speicherung | Vorhandene Zahlung wieder zuordnen. Kein zweiter Zahlungsvorgang.
TC-029 | Alter Fehler trifft nach Neubuchung ein | Neue Buchung und deren Kalendersperre bleiben unverändert.
TC-030 | Betrag, Währung, Referenz oder Modus falsch | Jede Abweichung blockiert die automatische Bestätigung und wird dokumentiert.
TC-031 | Kalender fällt nach Zahlung aus | Termin intern gesperrt halten. Nach Wiederherstellung genau einen korrekten Eintrag herstellen.

## 7. Kommunikation und Zustellung

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-032 ★ | Bestätigung in beiden Postfächern prüfen | Je eine Nachricht mit gleicher Referenz, richtigem Datum, Mietpreis und separater Kaution.
TC-033 | Versand an einen Empfänger scheitert eindeutig | Nur an diesen Empfänger erneut senden. Keine Doppelzustellung.
TC-034 | Versandbestätigung geht verloren | Zustellung als unklar führen. Vor erneutem Versand Postfach und Protokoll abgleichen.
TC-035 | Kunde fragt mit Vorgangsnummer nach | Kontakt und Referenz sichtbar, Vorgang auffindbar, Status nachvollziehbar. Kein automatischer Rückrufauftrag.
TC-036 | Unbezahlte Reservierung läuft endgültig ab | Termin frei, alter Link ungültig. Keine Erinnerung oder Buchungsbestätigung.

## 8. Statusmails bei Ausnahmen · Vorschläge ohne Freigabe

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-037 | Zahlung länger ungeklärt | Nach festgelegter Wartezeit einmal informieren. Keine erneute Zahlung anfordern.
TC-038 | Zahlung vor Versand der Statusmail bestätigt | Veraltete Statusmail entfällt. Je Empfänger eine Bestätigung.
TC-039 | Zahlung endgültig fehlgeschlagen und Termin freigegeben | Einmal über ausgebliebene Buchung informieren und neue Terminprüfung anbieten.
TC-040 | Vermieter lehnt Anfrage ab | Eine Absage mit Alternativen. Keine zusätzliche Zahlungsfehlermail.
TC-041 | Erste Methode scheitert, zweite gelingt | Keine voreilige Fehlermail. Nach Erfolg korrekte Bestätigung.
TC-042 | Doppelte Statusmeldung und vorübergehender Mailausfall | Ein Versandauftrag je Status und Empfänger. Wiederholung ohne Duplikate.

## 9. Ergänzungen von Atlas0 · Vorschläge ohne Freigabe

ID | Geschäftsvorfall | Erwartetes Ergebnis
---|---|---
TC-043 | Verfügbarkeit nur ansehen (PK-01) | Freie und belegte Termine korrekt anzeigen. Keine Reservierung, Zahlung oder Mail.
TC-044 | Kalenderanzeige nach Anfrage veraltet (PK-04, #20) | a · Zweite Anfrage und b · Direktbuchung für denselben Zeitraum werden im isolierten Test abgewiesen. Keine zweite Vormerkung, kein neuer Checkout.
TC-045 | Falsche Testumgebung oder falscher Empfänger (PK-31) | Mit simulierten Einstellungen prüfen. Vor jeder Außenwirkung abbrechen.
