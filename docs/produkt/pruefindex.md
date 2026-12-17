# Prüfindex für V1.0.0

[Kundenwege](README.md) · [Mandate und Rechnungen](mandate.md) · [Disposition](disposition.md)

Der Index verknüpft Anforderungen, keine Ergebnisse. Ein Verweis kann nur einen Teilschritt betreffen. Zum Beispiel prüft TC-023 die Kartenzahlung im Direktweg, keine Einrichtung über 0 €. TC-006 betrifft die Ablehnung vor Vertragsschluss, kein Storno. TC-027 prüft doppelte Rückmeldungen, keinen getrennten Mandatswiderruf. Der [Zusatzkatalog M01–M23 und SM-M00–11](../ep-02/mandatstests.md) ergänzt Mandate, Kassieren, Rechnung und Erstattung. M21 behandelt Nichtabholung. Die integrierte Abnahme steht aus.

## EP-02

[Katalogentwurf #28](https://github.com/pahlborn/huepfburg-verleih/blob/2190cb19b2eeef21e4ac89b8380c693e667fa7db/docs/ep-02/testkatalog.md) · [Ursprüngliche Matrix](../ep-02/phase-1.md)

TC-001 bis TC-042 behalten ihre IDs. TC-037 bis TC-042 sind Vorschläge zu Statusmails, TC-043 bis TC-045 vorgeschlagene Ergänzungen. Der Katalog selbst wartet auf Freigabe.

| Fall | Prüfung und Prozessbezug |
|---|---|
| TC-001 | Direktbuchung für freien Termin · [PK-10](buchung.md#pk-10) |
| TC-002 | Zahlungsarten anzeigen · [PK-10](buchung.md#pk-10), [PK-31](zugriff.md#pk-31) |
| TC-003 | Zwei Kunden wählen dieselbe Burg gleichzeitig · [PK-04](auswahl.md#pk-04) |
| TC-004 | Preis oder Verfügbarkeit ändert sich · [PK-04](auswahl.md#pk-04), [PK-05](auswahl.md#pk-05), [PK-32](zugriff.md#pk-32) |
| TC-005 | Anfrage absenden und freigeben · [PK-02](auswahl.md#pk-02), [PK-03](auswahl.md#pk-03), [PK-08](auswahl.md#pk-08) |
| TC-006 | Anfrage ablehnen · [PK-08](auswahl.md#pk-08) |
| TC-007 | Zahlungslink in zwei Tabs öffnen · [PK-09](auswahl.md#pk-09), [PK-32](zugriff.md#pk-32) |
| TC-008 | Alten Link öffnen · [PK-09](auswahl.md#pk-09) |
| TC-009 | Offene Zahlung wieder aufrufen · [PK-09](auswahl.md#pk-09), [PK-24](zahlung.md#pk-24) |
| TC-010 | Erfolgreich bezahlen und zurückkehren · [PK-13](buchung.md#pk-13), [PK-24](zahlung.md#pk-24), [PK-25](zahlung.md#pk-25) |
| TC-011 | Gesamtzahlung endgültig fehlgeschlagen · [PK-24](zahlung.md#pk-24) |
| TC-012 | Einzelversuch scheitert, Checkout bleibt offen · [PK-24](zahlung.md#pk-24) |
| TC-013 | Gesamtzahlung endgültig abgebrochen · [PK-24](zahlung.md#pk-24) |
| TC-014 | Zahlung ausstehend oder Statusabruf gestört · [PK-24](zahlung.md#pk-24), [PK-25](zahlung.md#pk-25) |
| TC-015 | Betrag nur autorisiert · [PK-24](zahlung.md#pk-24) |
| TC-016 | Bezahlt, Browser vor Rückkehr geschlossen · [PK-13](buchung.md#pk-13), [PK-25](zahlung.md#pk-25) |
| TC-017 | Unbenutzten Link an der Fristgrenze öffnen · [PK-09](auswahl.md#pk-09) |
| TC-018 | Zahlung läuft über Fristende hinaus · [PK-09](auswahl.md#pk-09) |
| TC-019 | Nach endgültigem Ablauf neu buchen · [PK-09](auswahl.md#pk-09) |
| TC-020 | Zwischenzeitlich hat ein anderer Kunde gebucht · [PK-09](auswahl.md#pk-09) |
| TC-021 | Zahlung trifft nach Terminfreigabe ein · [PK-25](zahlung.md#pk-25) |
| TC-022 | Zeitumstellung oder kurzfristiger Mietbeginn · [PK-09](auswahl.md#pk-09) |
| TC-023 | Karte erfolgreich testen · [PK-10](buchung.md#pk-10) |
| TC-024 | Pay by Bank · [PK-10](buchung.md#pk-10) |
| TC-025 | Überweisung mit späterem Ergebnis · [PK-10](buchung.md#pk-10) |
| TC-026 | Klarna, falls angeboten · [PK-10](buchung.md#pk-10) |
| TC-027 | Doppelte Zahlungsrückmeldung bei gleichzeitiger Rückkehr · [PK-25](zahlung.md#pk-25) |
| TC-028 | Unterbrechung nach Zahlungsanlage vor Speicherung · [PK-25](zahlung.md#pk-25) |
| TC-029 | Alter Fehler trifft nach Neubuchung ein · [PK-25](zahlung.md#pk-25) |
| TC-030 | Betrag, Währung, Referenz oder Modus falsch · [PK-25](zahlung.md#pk-25), [PK-31](zugriff.md#pk-31) |
| TC-031 | Kalender fällt nach Zahlung aus · [PK-13](buchung.md#pk-13), [PK-26](zahlung.md#pk-26) |
| TC-032 | Bestätigung in beiden Postfächern prüfen · [PK-13](buchung.md#pk-13), [PK-26](zahlung.md#pk-26) |
| TC-033 | Versand an einen Empfänger scheitert eindeutig · [PK-03](auswahl.md#pk-03), [PK-26](zahlung.md#pk-26) |
| TC-034 | Versandbestätigung geht verloren · [PK-03](auswahl.md#pk-03), [PK-26](zahlung.md#pk-26) |
| TC-035 | Kunde fragt mit Vorgangsnummer nach · [PK-26](zahlung.md#pk-26) |
| TC-036 | Unbezahlte Reservierung läuft endgültig ab · [PK-09](auswahl.md#pk-09), [PK-26](zahlung.md#pk-26) |
| TC-037 | Vorschlag · Zahlung länger ungeklärt · [PK-26](zahlung.md#pk-26) |
| TC-038 | Vorschlag · Zahlung vor Versand der Statusmail bestätigt · [PK-26](zahlung.md#pk-26) |
| TC-039 | Vorschlag · Zahlung endgültig fehlgeschlagen und Termin freigegeben · [PK-26](zahlung.md#pk-26) |
| TC-040 | Vorschlag · Vermieter lehnt Anfrage ab · [PK-08](auswahl.md#pk-08), [PK-26](zahlung.md#pk-26) |
| TC-041 | Vorschlag · Erste Methode scheitert, zweite gelingt · [PK-10](buchung.md#pk-10), [PK-24](zahlung.md#pk-24), [PK-26](zahlung.md#pk-26) |
| TC-042 | Vorschlag · Doppelte Statusmeldung und vorübergehender Mailausfall · [PK-26](zahlung.md#pk-26) |
| TC-043 | Vorschlag · Verfügbarkeit nur ansehen (PK-01) · [PK-01](auswahl.md#pk-01) |
| TC-044 | Vorschlag · Kalenderanzeige nach Anfrage veraltet (PK-04, #20) · [PK-04](auswahl.md#pk-04) |
| TC-045 | Vorschlag · Falsche Testumgebung oder falscher Empfänger (PK-31) · [PK-31](zugriff.md#pk-31) |

## EP-03

[Abnahmefälle A01–A38](../ep-03/abnahme.md) · Keine Ausführungsbestätigung. Bestand, Abwesenheit und Berechtigungen wirken über mehrere Prozessschritte hinweg. Die Links führen zum fachlichen Einstieg.

| Fall | Prüfung und Prozessbezug |
|---|---|
| A01 | Bestand unbekannt oder null · [PK-06](auswahl.md#pk-06) |
| A02 | Bestandsbewegungen · [PK-06](auswahl.md#pk-06), [PK-27](rueckgabe.md#pk-27) |
| A03 | Stücklisten · [PK-05](auswahl.md#pk-05), [PK-06](auswahl.md#pk-06) |
| A04 | Eigenlösung · [PK-05](auswahl.md#pk-05), [PK-06](auswahl.md#pk-06) |
| A05 | Spitzenbedarf · [PK-06](auswahl.md#pk-06), [PK-27](rueckgabe.md#pk-27) |
| A06 | Wochenendwechsel · [PK-27](rueckgabe.md#pk-27) |
| A07 | Logistik · [PK-27](rueckgabe.md#pk-27) |
| A08 | Parallelzugriff · [PK-02](auswahl.md#pk-02), [PK-04](auswahl.md#pk-04) |
| A09 | Friständerung · [PK-07](auswahl.md#pk-07), [PK-08](auswahl.md#pk-08) |
| A10 | Interne Kanäle · [PK-03](auswahl.md#pk-03), [PK-07](auswahl.md#pk-07), [PK-26](zahlung.md#pk-26) |
| A11 | Zahlungsstatus und Belegung · [PK-02](auswahl.md#pk-02), [PK-09](auswahl.md#pk-09), [PK-10](buchung.md#pk-10), [PK-13](buchung.md#pk-13), [PK-21](aenderung.md#pk-21), [PK-24](zahlung.md#pk-24), [PK-25](zahlung.md#pk-25) |
| A12 | Kalenderabgleich · [PK-13](buchung.md#pk-13), [PK-26](zahlung.md#pk-26) |
| A13 | Altbestand und Neustart · [PK-25](zahlung.md#pk-25), [PK-26](zahlung.md#pk-26) |
| A14 | Helferrechte · [PK-32](zugriff.md#pk-32) |
| A15 | Ausnahmen und Puffer · [PK-27](rueckgabe.md#pk-27), [PK-32](zugriff.md#pk-32) |
| A16 | Schnellreservierung · [PK-07](auswahl.md#pk-07) |
| A17 | Fehlmenge · [PK-06](auswahl.md#pk-06) |
| A18 | Ersatztermin · [PK-18](aenderung.md#pk-18) |
| A19 | Originalschutz · [PK-18](aenderung.md#pk-18) |
| A20 | Manuelle Sperre · [PK-04](auswahl.md#pk-04) |
| A21 | Empfängerkreise · [PK-03](auswahl.md#pk-03), [PK-07](auswahl.md#pk-07), [PK-26](zahlung.md#pk-26) |
| A22 | Verlängerung · [PK-07](auswahl.md#pk-07) |
| A23 | Erledigung vor Frist · [PK-07](auswahl.md#pk-07), [PK-08](auswahl.md#pk-08) |
| A24 | Doppelte Fälligkeit · [PK-07](auswahl.md#pk-07) |
| A25 | Übernahmerecht · [PK-07](auswahl.md#pk-07), [PK-32](zugriff.md#pk-32) |
| A26 | Kurzfristige Anfrage · [PK-07](auswahl.md#pk-07) |
| A27 | Abwesenheitskonflikte · [PK-04](auswahl.md#pk-04) |
| A28 | Gleichzeitige Sperre · [PK-04](auswahl.md#pk-04) |
| A29 | Serien über Zeitwechsel · [PK-04](auswahl.md#pk-04) |
| A30 | Einzelausnahme · [PK-04](auswahl.md#pk-04) |
| A31 | Hinweg · [PK-32](zugriff.md#pk-32) |
| A32 | Rückweg · [PK-27](rueckgabe.md#pk-27), [PK-32](zugriff.md#pk-32) |
| A33 | Stornostichtag · [PK-19](aenderung.md#pk-19) |
| A34 | Umbuchungsstichtag · [PK-18](aenderung.md#pk-18) |
| A35 | Vorbereitungsgrenze · [PK-07](auswahl.md#pk-07) |
| A36 | Grenzmeldungen · [PK-07](auswahl.md#pk-07) |
| A37 | Rhythmuswechsel · [PK-04](auswahl.md#pk-04) |
| A38 | Einzelklärung · [PK-04](auswahl.md#pk-04) |
