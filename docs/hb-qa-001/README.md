# Hüpfburg-Verleih Ahlborn · Buchung, Zahlung und Storno

[Dritte Prüfserie](Serie-3.md) · [Fristentscheidung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7673430281) und isolierte MySQL-Probe.

**HB-QA-001 · Prüffassung vom 13.12.2026 · Keine Freigabe.** Quelle für den Anwendungstest ist GitHub main 1681c3dbf9da74abb600484f5d428ce7a721e05e. Der Diagnosestand in TEST ist 4fa1770. Die bisherigen 42 Fälle bleiben als Regression mit ihren ursprünglichen Zielen erhalten. Die neue Matrix beschreibt das angestrebte Verhalten. Ein erfolgreicher Altfall kann im Zielablauf fachlich unzulässig sein.

[Zweite Prüfserie](Serie-2.md) · Kontrollgruppe, isolierter Belegungsversuch, Zahlungszustände, Fristen und Warenkorb. [Prüfplan](Pruefplan-2.md) · [Zahlungsnachweise](zahlung/Ergebnis.md). Keine Abnahme von TEST.

## Ergebnis und Grenzen

- [#20](https://github.com/pahlborn/huepfburg-verleih/issues/20) sperrt die Freigabe. Wenn die Kalenderliste bei einer zweiten Prüfung leer zurückkommt, kann auf eine angenommene Anfrage für dieselbe Burg und Zeit eine zweite Anfrage oder Direktbuchung folgen. D05 und D06 liefern 200 statt 409. Zwei Reservierungen und zwei Kalenderereignisse sind lokal reproduziert. Das belegt keine tatsächlich veraltete Google-Antwort und keine Doppelzahlung.
- Vergleich je Node 24.24.0 und 26.15.0 mit demselben Paket. Bestehende Pakettests 40/40, Zusatzblock A 6/7 und Block D 11/13. Die Blöcke prüfen teils dieselben Risiken. Browser separat mit acht erfolgreichen Zahlungsanzeigen und einem fehlerhaften Warenkorbtest. Der Fokusrahmen erscheint im Zusatzversuch verspätet. Der unveränderte Originaltest bleibt rot.
- 88/88 kleine Regelbeispiele im isolierten Referenzmodell bestanden. Dieses Modell enthält weder einen Mollie-Client noch Integration mit dem Produkt. Eine bestandene Modellregel kann im Produkt fehlen oder fehlschlagen. Besonders PK-04 demonstriert den Unterschied.
- Keine der 32 Prozessketten hat einen durchgängigen TEST-Nachweis. Letzter dokumentierter Befund in [#5](https://github.com/pahlborn/huepfburg-verleih/issues/5) zum Prüfzeitpunkt ist HTTP 503 / DB_AUTH. Weder echte Datenbankzugriffe noch externe Zahlungen, E-Mails oder Änderungen am Anwendungscode wurden für diese Prüfserie vorgenommen. Kein Kontakt zu Mollie.
- BQ wird vorläufig als Buchungssystem verstanden. Big Quest bleibt unberührt. Wetterabsagen sind separat vorgesehen. Ein Wetterlink in der Terminerinnerung ändert diese Abgrenzung nicht.

## Prozessketten und Verantwortlichkeit

1. **Auswahl und Anfrage** · PK-01 → 05 → 06 → 04 → 02 → 03 → 08 → 09. Der Kunde wählt Artikel und Termin. Der Server prüft Verfügbarkeit, Preis und Eignung erneut. Eingang und manuelle Freigabe bleiben getrennt. Bei Rückfragen gilt PK-07. Eine Ablehnung oder eine endgültig abgelaufene ungenutzte Vormerkung gibt den Bestand frei. Fristen je Einstieg sind konfigurierbar. 15 Minuten und 24 Stunden aus dem alten Entwurf sind Testparameter, keine verbindlichen Fristen.
2. **Direktweg und Einrichtung** · PK-10 führt nach denselben Auswahlprüfungen wie die freigegebene Anfrage zu PK-11 oder 12 → 13. Die Einrichtung ist auch für spätere Barzahler vorgesehen. Die Einrichtung über 0 EUR ist kein Umsatz. Erst erfolgreiche Prüfung, wirksame Zustimmung und Annahme führen zur Buchungsbestätigung. Keine Zusage bei ungeklärtem Status. Je Kontakt mit zwei Aufträgen zusätzlich PK-14.
3. **Vor der Übergabe** · PK-15 → 16 → 17. Mandatsprüfung intern, keine separate Erneuerungsmail. Eine freundliche Nachricht fünf Tage vorher als einstellbarer Standard. Nur bei eindeutig ungültigem Mandat Erneuerung oder Barzahlung anbieten. Keine automatische Aufhebung einer bestätigten Buchung. Optionaler früherer Prüftermin ist noch nicht fixiert. Änderungen über PK-18 und PK-32.
4. **Absage oder Nichtabholung** · PK-19 → 20 → 21 oder PK-22 → 21. Eingang vor bestätigter Übergabe zählt. Ab 14 Tagen 0 %, ab 3 bis unter 14 Tagen 50 %, darunter 70 % auf die rabattierte Miete einschließlich Zubehör. Kaution ausnehmen. Bei kostenpflichtiger Absage bereits entstandenen Lieferaufwand ohne Doppelansatz bis zur vereinbarten Höhe ausweisen. Geringeren oder fehlenden Schaden berücksichtigen. Keine pauschale Belastung bei Nichtabholung. Abrechnung manuell prüfen. Storno bestätigen, Ressourcen bei wirksamer Absage freigeben, offene Zahlung separat nachhalten.
5. **Übergabe** · PK-23 oder 24 → 25 → 26. Ein Gesamtbetrag für Miete, Zubehör, Lieferung und Kaution. Vor der Bargeldannahme laufende Einzüge und Links klären. Bei Barzahlung Einzug sperren, quittieren und exklusives Mandat beenden. Bei Widerrufsfehler bleibt die Sperre. Eine offene oder bloß autorisierte Zahlung verhindert den Zweitstart. Bei endgültigem Fehlschlag Alternative zulassen. Ein Fehlversuch hebt einen bestehenden Vertrag nicht auf.
6. **Rückgabe** · PK-27 → 28 oder 29 → 30. Eingang getrennt von Zustandsprüfung quittieren. Innerhalb einer Woche prüfen und Erstattung veranlassen, Gutschrift separat abgleichen. Digital als Teilbetrag über die ursprüngliche Zahlung. Überweisung nach Barzahlung bleibt Vorschlag. Defekte, Verspätung und Anschlussvermietung persönlich klären. Die gemeinsame Zahlung ist davon unabhängig.
7. **Übergreifend** · PK-31 vor allen externen Schritten, PK-32 vor jedem Zugriff. Maßgeblich sind gespeicherte Vertragsfassung und Buchungsdaten. Bei ungeklärtem Versand oder Zahlung keine blinden Wiederholungen. Bei Statusänderung beide Zeitrichtungen, alte Links, doppelte Rückmeldung und Neustart überprüfen.

## Änderungen am Buchungssystem, falls das Modell tragfähig ist

| Bereich im Stand 1681c3d | Feststellung und erforderliche Änderung | Nachweis vor Umsetzung |
|---|---|---|
| worker/service.js, worker/google-calendar.js und deploy/netcup/storage.cjs | Eine dauerhafte Vormerkung fehlt im Anfrageweg. Gemeinsame, atomare Belegung je Artikel und Zeitraum für alle Einstiege. Google als synchronisierte Sicht. Bei unklarer Synchronisierung gesperrt halten und gezielt abgleichen. | PK-01–09, besonders D05/D06. Isolierter Speicherprototyp mit gleichzeitigem Zugriff, Ablauf, Wiederanlauf und sicherem Rückbau. |
| worker/service.js und Verwaltungsansicht | Nach dem Eingang fehlen Freigabe, Rückfrage, Frist und Link. Identische Wiederholung muss denselben Vorgang liefern. Status je Empfänger dauerhaft führen. | PK-02–09, 26, 32. Geänderte Angebote erneut bestätigen lassen. |
| worker/direct-payment.js und deploy/netcup/payment-runtime.mjs | Heute bestätigt paid die Buchung und terminales Scheitern gibt sie frei. Vertrags-, Mandats-, Einzugs- und Erstattungszustand trennen. Ereignisse nur zur passenden Referenz und Operation anwenden. | PK-10–15, 23–26, 28–31. Eigenständiger Anbieter-Testtreiber vor Produktanbindung. |
| Buchungsformular, Preisberechnung, Verwaltung, Mietbedingungen | Preisbestandteile einzeln anzeigen. Einmal gemeinsam kassieren, Baroption und Einzug gegenseitig ausschließen. Bedingungen pro Vorgang speichern. Der veröffentlichte Kautionswortlaut muss mit dem Ziel abgeglichen werden. | PK-05, 18–24, 27–30. Stornogrenzen, Lieferkosten und bereits bezahlte Beträge. |
| Benachrichtigungen, Terminsteuerung | Versand je Vorgang, Anlass und Empfänger entdoppeln. Bearbeitungsaufgaben und fehlende Rückmeldungen sichtbar halten. Zugriff je Person. | PK-03, 07, 15–18, 26, 32. Prüfen mit steuerbarer Uhr und zwei Testpostfächern. |

## Testdurchführung und Freigabe

- **Referenzdaten** · Je Fall eigener Vorgang, frische Fixture, keine echten Personendaten. DEV-Paket Mini-Zirkus 169 EUR, Selbstabholung in 30 Tagen. Rechenbeispiel Partyburg 199 EUR, Zubehör 30 EUR, Lieferung 40 EUR, Kaution 150 EUR ergibt 419 EUR. Bei Absage ohne Lieferaufwand ergeben sich 0, 114,50 oder 160,30 EUR. Modellfälle verwenden ganze Cent. 14 und 3 Kalendertage vor der bestätigten Übergabe zur gleichen Berliner Ortszeit (Europe/Berlin). Bis einschließlich der Grenze gilt die günstigere Stufe. Rundung bei halben Cent bleibt offen.
- **Testfolge** · Je Tabellenzeile Vorbedingung mit passendem Ausgangsstatus herstellen, Positiv- und Negativfall in frischen Vorgängen ausführen. Varianten in einer Zeile separat protokollieren. Für unterstützte digitale Wege jeweils Karte und PayPal, Anfrage und Direktweg, Lieferung und Abholung testen. Zusätzliche Varianten sind Privat/Gewerbe, Rabatt, mit/ohne Zubehör, kurzfristig/langfristig, gleicher Kunde mit zwei Buchungen und Barwechsel. Sofortzahlung, Pay by Bank, Überweisung und Klarna aus der Altserie bleiben eigene Profilprüfungen. Keine automatische Gleichsetzung mit Mandatsfähigkeit.
- **Nachweis je Lauf** · ID und Variante, Datum Europe/Berlin, Bearbeiter, Schicht, Commit, Pakethash, Testmethode, anonymisierte Referenz, Ausgangslage, Eingabe, Soll und Ist, DB und Kalendereinträge, Nachrichten je Empfänger, Betrag und Status, Ergebnis, Nachweisort, Rückbau. Ein fehlender Beleg ist offen. Bei Doppelwirkung, falschem Empfänger, unklarer Zuordnung oder Echtbetrieb sofort stoppen. Nur eigene Testdaten nach Abgleich entfernen. Keine vertraulichen Daten in GitHub.
- **Vor Freigabe einer Entwicklung** · Erst Nachweis der kritischen Annahmen im isolierten Prototyp, reale Testprofilnachweise für aktivierte Methoden und belegter Rückweg. Fehler #20 zuerst mit unverändertem Gegenbeispiel im isolierten Lösungstest schließen. Danach Peter den kleinsten rücksetzbaren Änderungssatz vorlegen. Keine Änderungen aus diesem Prüfauftrag am Anwendungscode, am Schema oder Deployment.
- **Vor einer Betriebsfreigabe** · Erst danach integrierte Version in geschütztem TEST je relevanter Variante mit tatsächlichem MySQL, Kalender, Webhook und beiden Testpostfächern prüfen. Jedes verpflichtende Szenario benötigt einen reproduzierbaren grünen Nachweis. Keine unerklärten Ausnahmen. End-to-End-Abnahme und Vertragsfreigabe kann ein lokales Modell nicht liefern.

## Offene Mollie-Nachweise

| Nr. | Prüffrage | Was die Prüfung leisten kann |
|---|---|---|
| 1 | 0 EUR für Miete und Storno | [Ersteinrichtung](https://docs.mollie.com/docs/recurring-payments) je Methode und echter Testprofilstatus. Zulässigkeit der Forderungsarten bleibt offen. |
| 2 | Einrichtung und Widerruf | [Preise](https://www.mollie.com/de/pricing) und kontospezifische Konditionen prüfen. Kein Gebührennachweis im Testmodus. |
| 3 | Inaktivität | Gültig, ungültig und unklar simulieren. Zeitablauf im Simulator beweist keine tatsächliche Laufzeit. |
| 4 | Mehrere Mandate | [Einzelwiderruf](https://docs.mollie.com/reference/revoke-mandate) für A und danach Testeinzug für B. Gleiches Zahlungsmittel und derselbe Kunde. |
| 5 | Miete plus Kaution | Beispiel 419 EUR als eine Zahlung prüfen. Die Vertragszulässigkeit bleibt separat offen. |
| 6 | Zustimmung und Ankündigung | Textversion und Zeitpunkt speichern. Kein Einzug ohne passende Erlaubnis. Rechtliche Prüfung bleibt offen. |
| 7 | Kautionsteilerstattung | [Erstattungen](https://docs.mollie.com/docs/refunds) für 150 bzw. 120 EUR aus 419 EUR, Rest und Status nachhalten. Kosten offen. |

[Technischer Testmodus](https://docs.mollie.com/reference/testing) · [Mietbedingungen](../../app/mietbedingungen/page.tsx) · [Stornostufen](../../lib/site-config.ts) · [Altserie](../ep-02/phase-1.md) · [Atlas1-A](https://github.com/pahlborn/huepfburg-verleih/issues/18) · [Atlas1-B](https://github.com/pahlborn/huepfburg-verleih/issues/19)


## Testmatrix vor Integration

P = regulärer Fall, N = Ausnahme. Die Spalte DEV benennt gezielte Zusatzläufe am Paket. Für übergreifende Regression siehe [Laufprotokoll](Laeufe.md). Alle integrierten Nachweise in TEST sind offen. Eine Zahl in M zählt ausschließlich [Modellproben](referenzmodell.py), die Teilregeln mit vereinfachten Eingaben prüfen.

| ID | Prozess | Block | Eingabe oder Ereignis | Erwartung | Altserie | DEV-Zusatz | M | TEST |
|---|---|---|---|---|---|---|---|---|
| PK-01-P | Verfügbarkeit | Atlas1-A | Freier Termin und erreichbare Dienste | Freie Auswahl, keine Reservierung | TC-001 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-01-N | Verfügbarkeit | Atlas1-A | DB oder Kalender nicht erreichbar | Keine Zusage, verständliche Störung, intern nachverfolgen | TC-001 | D10 bestanden | 1 | Offen |
| PK-02-P | Anfrage erfassen | Atlas1-A | Einmal gültig absenden | Eine Referenz, eine Vormerkung, kein Einzug | TC-005 | A bestanden | 1 | Offen |
| PK-02-N | Anfrage erfassen | Atlas1-A | Antwort verloren, identisch wiederholen | Gleiche Referenz, weder neue Sperre noch doppelte Mail | TC-005 | A bestanden | 1 | Offen |
| PK-03-P | Eingang kommunizieren | Atlas1-A | Beide Empfänger erreichbar | Kunde erhält Eingang, Vermieter Prüfauftrag | TC-005, TC-032, TC-033, TC-034 | D12 bestanden | 1 | Offen |
| PK-03-N | Eingang kommunizieren | Atlas1-A | Nur Vermietermail abgelehnt | Anfrage intern sichtbar, nur abgelehnten Versand nachholen | TC-005, TC-032, TC-033, TC-034 | A nur manuelle Wiederholung | 1 | Offen |
| PK-04-P | Konkurrenz um Termin | Atlas1-A | Zwei unterschiedliche verfügbare Termine | Beide genau einmal reserviert | TC-003, TC-004 | D09 bestanden | 1 | Offen |
| PK-04-N | Konkurrenz um Termin | Atlas1-A | Anfrage und Direktweg gleichzeitig für dieselbe Burg | Nur ein Gewinner, keine Zahlung des Verlierers | TC-003, TC-004 | A und D05/D06 Fehler #20 | 1 | Offen |
| PK-05-P | Preis und Warenkorb | Atlas1-A | Burg, Rabatt, Zubehör und Lieferung neu berechnen | Gleicher Preis auf Formular, Beleg und Server, Kaution separat ausgewiesen | TC-004 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-05-N | Preis und Warenkorb | Atlas1-A | Position entfernt oder Preis veraltet | Neuberechnung und erneute Zustimmung vor Weiterleitung | TC-004 | D11 falscher Preis abgewiesen. Warenkorb-Fokus separat rot | 1 | Offen |
| PK-06-P | Untergrund und Bestand | Atlas1-A | Benötigtes Material vollständig frei | Zeitraum und Stückzahl vormerken | TC-003 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-06-N | Untergrund und Bestand | Atlas1-A | Sechs benötigt, vier frei oder eigenes Schutzmaterial | Fehlmenge und Kundenklärung, keine automatische Sicherheitsfreigabe | TC-003 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-07-P | Telefon und Rückfrage | Atlas1-A | Telefonische Vormerkung mit Frist und Zuständigkeit | Bestand gehalten, Ergänzung über zugeordneten Link | TC-005 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-07-N | Telefon und Rückfrage | Atlas1-A | Frist ohne Antwort abgelaufen | Nur vorläufige Sperre lösen, Zuständigen informieren | TC-005 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-08-P | Entscheidung über Anfrage | Atlas1-A | Vermieter genehmigt nach erneuter Prüfung | Ein eindeutiger Link zur Einrichtung, noch kein Geldeingang | TC-005, TC-006, TC-040 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-08-N | Entscheidung über Anfrage | Atlas1-A | Vermieter lehnt ab, parallele Freigabe | Genau eine Entscheidung, bei Ablehnung Freigabe der Ressourcen und kein aktiver Link | TC-005, TC-006, TC-040 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-09-P | Einladung und Frist | Atlas1-A | Unbenutzter Link vor Frist, auch bei Zeitumstellung | Genau ein Start für richtige Buchung | TC-007, TC-008, TC-017, TC-018, TC-019, TC-020, TC-022 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-09-N | Einladung und Frist | Atlas1-A | Abgelaufen, ersetzt, fremd oder zwei Tabs | Kein unberechtigter Zweitstart, laufende Vorgänge vor Freigabe klären | TC-007, TC-008, TC-017, TC-018, TC-019, TC-020, TC-022 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-10-P | Direktbuchung | Atlas1-B | Vollständig geprüfte direkte Eingabe | Direkt zur Einrichtung des Mandats ohne vorzeitige Mietzahlung | TC-001, TC-002, TC-023, TC-024, TC-025, TC-026 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-10-N | Direktbuchung | Atlas1-B | Angebot geänderte Auswahl oder Methode nur für Sofortzahlung | Erneut prüfen, kein automatisches Umstellen auf Einzug | TC-001, TC-002, TC-023, TC-024, TC-025, TC-026 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-11-P | Karte einrichten | Atlas1-B | Testkarte bestätigt 0 EUR | Gültige zugeordnete Berechtigung, Mietsaldo offen | TC-023 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-11-N | Karte einrichten | Atlas1-B | Abbruch oder abgewiesene Authentifizierung | Keine verbindliche Zusage und keine Stornoforderung | TC-023 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-12-P | PayPal einrichten | Atlas1-B | PayPal im Profil für Erstzahlung verfügbar und bestätigt | Berechtigung zugeordnet, kein Mieteinzug | TC-002 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-12-N | PayPal einrichten | Atlas1-B | Verknüpfung fehlt oder Vorgang abgebrochen | Keine Zusage, verfügbare Alternative anbieten | TC-002 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-13-P | Bestätigung und Kalender | Atlas1-B | Freigegeben, verfügbar und Mandat gültig | Ein Vertrag, ein Kalendertermin und je eine Bestätigung, Saldo offen | TC-010, TC-016, TC-031, TC-032 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-13-N | Bestätigung und Kalender | Atlas1-B | Bestätigung ohne Mandat oder Kalenderfehler | Keine falsche Bestätigung, Konflikt sichtbar, keine zweite Buchung | TC-010, TC-016, TC-031, TC-032 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-14-P | Zwei Mandate je Kunde | Atlas1-B | Derselbe Kunde hat Buchungen A und B, A bar abschließen | B bleibt nach Widerruf von A nutzbar, A gesperrt | TC-027 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-14-N | Zwei Mandate je Kunde | Atlas1-B | A und B liefern dieselbe Mandats-ID | Kein pauschaler Widerruf, Fall zur Klärung blockieren | TC-027 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-15-P | Stille Prüfung | Atlas1-B | Bestätigte Buchung und Mandat gültig | Weder Abbuchung noch separate Mail | TC-035 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-15-N | Stille Prüfung | Atlas1-B | Mandat ungültig oder Statusabfrage fehlerhaft | Interner Hinweis, technische Fehler erneut prüfen, Buchung erhalten | TC-035 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-16-P | Terminerinnerung | Atlas1-A | Fünf Tage vorher bestätigt, Mandat gültig | Eine persönliche Mail mit Details, Wetterlink und passender Anfahrt oder Lieferdaten | TC-032, TC-033, TC-034 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-16-N | Terminerinnerung | Atlas1-A | Kurzfristige Buchung, Storno oder doppelter Zeitgeber | Keine doppelte oder veraltete Nachricht | TC-032, TC-033, TC-034 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-17-P | Zahlungshinweis | Atlas1-A | Eindeutig ungültig bei Versand | Optional erneuern oder bar zahlen in derselben Mail | TC-035 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-17-N | Zahlungshinweis | Atlas1-A | Status unbekannt oder nach Erneuerung gültig | Kein falscher Warnhinweis, kein gestrichener Satz | TC-035 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-18-P | Umbuchung | Atlas1-A | Freier zugelassener Ersatztermin | Bestand neu prüfen, Reservierung tauschen, Erinnerung aktualisieren | TC-004, TC-008 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-18-N | Umbuchung | Atlas1-A | Ziel inzwischen belegt | Original bleibt, keine Doppelreservierung | TC-004, TC-008 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-19-P | Stornostaffel | Atlas1-B | Absage genau 14 bzw. 3 Tage vor Übergabe | 0 bzw. 50 Prozent der rabattierten Miete mit Zubehör | TC-006 | K01–K30 im Modell bestanden, Anwendung offen | 2 | Offen |
| PK-19-N | Stornostaffel | Atlas1-B | Eine Sekunde unter 14 bzw. 3 Tagen | 50 bzw. 70 Prozent, keine Kaution oder Lieferpauschale in der Basis | TC-006 | K01–K30 im Modell bestanden, Anwendung offen | 2 | Offen |
| PK-20-P | Aufwand und Kulanz | Atlas1-B | Kostenpflichtige Absage mit einzeln belegtem Aufwand | Freigegebener Aufwand höchstens Lieferpreis, Nachweise berücksichtigen | TC-006 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-20-N | Aufwand und Kulanz | Atlas1-B | Doppelt erfasster oder unbelegter Aufwand | Kein automatischer Zusatzbetrag, manuelle Prüfung | TC-006 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-21-P | Storno abrechnen | Atlas1-B | Bestätigte Stornierung und freigegebene Forderung | Bestätigung und Bestand freigeben, nur offenen Betrag über erlaubten Weg abrechnen | TC-021, TC-030 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-21-N | Storno abrechnen | Atlas1-B | Fehlendes Mandat oder Einzug unklar | Bei sicher fehlender Deckung nach endgültigem Fehlschlag Rechnung, bei unklarem Status abwarten | TC-021, TC-030 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-22-P | Nichtabholung | Atlas1-B | Eigenverschulden geklärt | Miete abzüglich ersparter Aufwendungen und Wiedervermietung manuell prüfen | TC-006 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-22-N | Nichtabholung | Atlas1-B | Ursache unbekannt oder Verleih verhindert | Keine automatische Belastung oder Anwendung der 70-Prozent-Stufe | TC-006 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-23-P | Bar kassieren | Atlas1-B | Kein offener Einzug, Gesamtbetrag erhalten | Eine Quittung, Einzug gesperrt, exklusives Mandat beenden | TC-014, TC-027 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-23-N | Bar kassieren | Atlas1-B | Einzug läuft oder Widerruf scheitert | Bei offenem Einzug keine zweite Zahlung, bei Widerrufsfehler Sperre behalten und nachverfolgen | TC-014, TC-027 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-24-P | Digital kassieren | Atlas1-B | Übernahme, eine bestätigte Zahlung über alle Positionen | Gesamtbetrag bezahlt, Quittung, exklusives Mandat beenden | TC-009, TC-010, TC-011, TC-012, TC-013, TC-014, TC-015, TC-023 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-24-N | Digital kassieren | Atlas1-B | Abgelehnt, pending oder nur autorisiert | Kein Bezahltstatus, Barwechsel erst nach sicherem Ende, Vertrag bleibt | TC-009, TC-010, TC-011, TC-012, TC-013, TC-014, TC-015, TC-023 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-25-P | Rückkehr und Webhook | Atlas1-B | Webhook zuerst, Rückkehr fehlt oder wiederholt sich | Einmalige Verbuchung anhand Serverstatus, Betrag, Währung und Referenz | TC-016, TC-021, TC-027, TC-028, TC-029, TC-030 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-25-N | Rückkehr und Webhook | Atlas1-B | Veraltetes Ereignis, falscher Betrag oder Speicherabbruch | Kein Zweiteinzug, keine Freigabe neuer Belegung, Abgleich mit Referenz | TC-016, TC-021, TC-027, TC-028, TC-029, TC-030 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-26-P | Kalender und Zustellung | Atlas1-B | Kalender und beide Postfächer konsistent | Ein Termin, richtige Empfänger und eindeutige Referenzen | TC-031, TC-032, TC-033, TC-034, TC-035, TC-036, TC-037, TC-038, TC-039, TC-041, TC-042 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-26-N | Kalender und Zustellung | Atlas1-B | Zeitüberschreitung nach Übergabe an SMTP oder Kalender | Unklar kennzeichnen, vor Wiederholung abgleichen, keine Duplikate | TC-031, TC-032, TC-033, TC-034, TC-035, TC-036, TC-037, TC-038, TC-039, TC-041, TC-042 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-27-P | Rücknahme und Anschluss | Atlas1-A | Vollständig zurück, gereinigt und geprüft | Material nach dokumentierter Prüfung wieder freigeben | TC-003 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-27-N | Rücknahme und Anschluss | Atlas1-A | Verspätet, nass, defekt oder knapper Wechsel | Nächste Buchung prüfen, Bestand sperren und Verantwortliche erinnern | TC-003 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-28-P | Kaution digital | Atlas1-B | Beanstandungsfrei innerhalb der Prüfwoche | Teilrückzahlung nur der Kaution auf ursprüngliche Zahlung veranlassen | TC-010 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-28-N | Kaution digital | Atlas1-B | Begründeter Abzug oder zu hohe Erstattung | Restbetrag dokumentieren, Überzahlung blockieren, Kunde erhält Abrechnung | TC-010 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-29-P | Kaution nach Barzahlung | Atlas1-B | Vereinbarter Rückweg verifiziert | Eine belegte Rückzahlung, Status und Nachricht | TC-032 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-29-N | Kaution nach Barzahlung | Atlas1-B | Rückweg fehlt oder widersprüchlich | Manuell klären und erinnern, keine fremde Auszahlung | TC-032 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-30-P | Erstattung nachverfolgen | Atlas1-B | Erstattung erfolgreich abgeglichen | Ein Abschluss, Transaktion und Buchung verknüpft | TC-027, TC-028 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-30-N | Erstattung nachverfolgen | Atlas1-B | queued, pending, fehlende Antwort, failed oder Chargeback | Aktiv abgleichen, kein blinder neuer Auftrag, Konflikt intern sichtbar | TC-027, TC-028 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-31-P | TEST-Isolation | Atlas1-B | Freigegebene Testressourcen, Testmodus aktiv | Nur synthetische Daten und erlaubte Empfänger | TC-002, TC-030 | Kein eigener Paketnachweis in A/D | 1 | Offen |
| PK-31-N | TEST-Isolation | Atlas1-B | Falscher Modus, Kalender, Datenbank oder Postfach | Abbruch vor Außenwirkung, keine Zugangsdaten protokollieren | TC-002, TC-030 | D13 fehlende Kalender-ID bestanden | 1 | Offen |
| PK-32-P | Bestelländerung und Zugriff | Atlas1-A | Berechtigte Person aktualisiert eindeutige Buchung | Preis, Belegung und Zustimmungen erneut prüfen | TC-004, TC-007 | Kein eigener Paketnachweis in A/D | 2 | Offen |
| PK-32-N | Bestelländerung und Zugriff | Atlas1-A | Nicht zugeordneter Helfer oder alter Link | Keine Einsicht, Änderung oder Belastung | TC-004, TC-007 | Kein eigener Paketnachweis in A/D | 2 | Offen |

Die [wiederholbaren lokalen Prüfungen](Zusatztests.md) einschließlich ihrer Eingaben und Sollwerte sind getrennt von der Anwendung abgelegt.
