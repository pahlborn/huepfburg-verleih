# EP-02 · Mandatsprüfung R02

[Gesamtkonzept](../produkt/README.md) · [Fachkonzept](../produkt/mandate.md) · [Backlog #57](https://github.com/pahlborn/huepfburg-verleih/issues/57) · [Prüfindex](../produkt/pruefindex.md)

## Umfang und Beleggrenzen

Der Katalog ergänzt den [Entwurf #28](https://github.com/pahlborn/huepfburg-verleih/blob/2190cb19b2eeef21e4ac89b8380c693e667fa7db/docs/ep-02/testkatalog.md). Die TC- und A-Nummern bleiben erhalten. M bezeichnet einen offenen Abnahmefall des Zielverfahrens. Die Kurzläufe SM-M prüfen ausgewählte Risiken. Eine erfolgreiche Vorauszahlung ist kein Nachweis einer Mandatseinrichtung.

[Externer Testnachweis vom 16.12.2026](https://github.com/pahlborn/huepfburg-verleih/issues/24#issuecomment-7778655192) mit synthetischen Daten im Mollie-Testmodus. Die Rücknavigation im Browser war eingeschränkt. Die API lieferte folgende Ergebnisse.

| Prozess | Versuch | Ergebnis und Grenze |
|---|---|---|
| PK-11-N | Einrichtung abbrechen | canceled, kein Mandat. Abgelehnte Authentifizierung separat offen. |
| PK-11-P/14-P | Gleicher Kunde und gleiche Karte, zwei Einrichtungen zu 0 € | Je ein gültiges, separat zugeordnetes Mandat. Zuordnung im Buchungssystem offen. |
| PK-15-P | Beide Mandate einzeln lesen | Beide gültig. Terminsteuerung und Fehlerweg offen. |
| PK-14/23 | A beenden und Einzug über A versuchen | Widerruf 204, Einzug 422, B blieb gültig. Barvermerk und Quittung offen. |
| PK-24 | Über B später einziehen, anschließend B beenden | Testzahlung bezahlt, Zuordnung bestätigt, danach keine Mandate gelistet. Integrierte Übergabe offen. |

## Rechnungslinks M22 und M23

**16.12.2026 · 18:56–19:00 MEZ · Atlas1-F** · Grundlage war der [Testkatalog ea8f8e3](https://github.com/pahlborn/huepfburg-verleih/blob/ea8f8e3ac0ec10238e767bbea4d954a759cde173/docs/ep-02/mandatstests.md). Separater Test mit synthetischen Rechnungen, Mollie Payment Links API und Pay by Bank im Testmodus. Alle drei bestätigten Zahlungen waren Einmalzahlungen ohne Mandat. Die Zuordnung wurde über die Zahlungsliste des jeweiligen Links und den Einzelabruf der Zahlung geprüft.

| Fall | Beobachtung im Mollie-Testmodus |
|---|---|
| M22 · A · 35 € | Zwei gleichzeitige Aufrufe ergaben einen offenen Vorgang und eine Fehlermeldung im zweiten Tab. Erst nach Bestätigung meldete die API einmal `paid`. Beim erneuten Öffnen erschien der Bezahlt-Hinweis. B blieb unverändert. |
| M23 · B · 60 € | Der ursprüngliche Link lief ohne Zahlung ab. Mollie sperrte ihn. Nach lokal angenommener Teilzahlung von 20 € wurde für dieselbe Rechnungsreferenz ein neuer Link über 40 € erstellt. Nach Auswahl von „Failed“ blieb der API-Status `open`. Erneutes Öffnen und anschließender Erfolg behielten dieselbe Zahlungs-ID. Danach erschien der Bezahlt-Hinweis. |
| M23 · C · 12 € | Die API meldete `pending`. Beim erneuten Öffnen blieb die Zahlungs-ID gleich. Der im Simulator nachgestellte späte Erfolg ergab genau einmal `paid`. |

**Folgerung für SM-M10 und SM-M11.** Bei parallelen Klicks den Status erneut abrufen. Bei `open` keinen Ersatz erzeugen. Bei `pending` oder unklarem Status weitere Zahlungsstarts sperren und den Anbieterstatus abgleichen. Ersatz erst nach sicherer Entwertung, Ausschluss offener Vorgänge und Prüfung des Restbetrags. Bei Saldo null keinen neuen Link anbieten.

**Nur lokal simuliert** wurden Versandfehler und Wiederzustellung, doppelte Statusmeldungen in wechselnder Reihenfolge, falsche Referenz, falscher Betrag oder falsche Währung, Salden und Mehrzahlung. Die integrierte Abnahme von M22/M23 und SM-M10/11 bleibt offen. Sie umfasst insbesondere Rechnungsversand, echte Webhooks und Rückkehr, dauerhafte einmalige Verbuchung, parallele Aufrufe und Ersatz nach endgültigem Fehlschlag.

## Abnahmekatalog

Priorisierungsvorschlag für [#57](https://github.com/pahlborn/huepfburg-verleih/issues/57) – M11 und M16 mittel, übrige Fälle hoch. Bei allen Rechnungsfällen auch mit einem technisch gültigen Mandat prüfen. Erwartet werden null Mandatseinzüge und eine aktive Zahlungsbestätigung durch den Kunden über einen eigenen Link pro Rechnung. M17-R in #57 bleibt als rechtliche Prüfung von Anspruch, Höhe und Zustimmung offen.

**Vorbereitung** – Isolierte Testdaten je Variante, zwei Buchungen A und B desselben Testkunden und eine fremde Buchung C. Bekannte Preisversion, eigener Kalenderbezug, Rollen mit und ohne Kassenrecht, kontrollierte Uhr in Europe/Berlin. Anbieter-, Kalender- und Mailfehler lokal simulieren. Externe Fälle nur in freigegebenem Testmodus mit synthetischen Daten. Keine erneute Anbieterprüfung ohne konkreten Anlass.

Für jede Zeile alle genannten Varianten einzeln protokollieren. Vorher und nachher Salden, Zuordnungen, Warnungen, Belege und Anzahl der Anbieteraufrufe vergleichen. B und C müssen bei Aktionen an A unverändert bleiben. Schreibaktionen wiederholen und nach Neustart erneut abgleichen. Keine doppelte Wirkung. M01/M02 sind Entscheidungsvorschläge. Sämtliche integrierten Nachweise in dieser Tabelle sind offen.

| Fall | PK | Anliegen | Ausgangslage und Handlung | Erwartetes Ergebnis |
|---|---|---|---|---|
| M01 | 11 | Kartenablauf bei Einrichtung | Karte läuft vor, am oder nach dem Einzugstag ab, Datum fehlt | Früheren Ablauf melden und Wechsel anbieten. Am Stichtag gültig bis Tagesende gemäß Anbieter prüfen. Fehlender Wert bleibt ungeklärt. |
| M02 | 15 | Stille Prüfung 30 Tage vorher | Langfristige Buchung, Uhr vor und auf T−30, Neustart, kurzfristige Buchung | Einmal je Termin ohne Belastung oder Kundenmail prüfen. Bei kürzerem Vorlauf keinen nachträglichen T−30-Lauf erzeugen. |
| M03 | 15/17 | Unerwarteten Widerruf melden | Gültig → widerrufen, zweimal abfragen, Vergleich mit planmäßig beendetem Mandat | Ein interner Hinweis an den Vermieter je unerwartetem Widerruf, keine automatische Stornierung. Bei eigenem Abschluss keine Warnung. |
| M04 | 11/14 | Karte wechseln | Neue Karte einrichten, einmal abbrechen, einmal bestätigen | Bei Abbruch bleibt die bisherige gültige Zuordnung. Nach Erfolg ist nur die neue Karte für diese Buchung nutzbar. |
| M05 | 14 | Mandat erneuern | Ungültiges Mandat ersetzen, alte Rückmeldung und Widerrufsfehler simulieren | Erst nach Prüfung umschalten. Altmandat lokal gesperrt halten, Fehler melden, fremde Buchung unverändert lassen. |
| M06 | 24 | Einzug trotz gültigem Mandat abgelehnt | Endgültige Ablehnung und offene Autorisierung vergleichen | Keine Quittung. Nur nach sicherem Fehlschlag Alternative zulassen. Fehlende Deckung nicht aus einem technischen Fehler ableiten. |
| M07 | 24 | Zusätzliche Authentifizierung | Anbieter verlangt Mitwirkung, Kunde bestätigt oder bricht ab | Kein neuer paralleler Einzug. Unterstützten Bestätigungsweg prüfen, andernfalls persönlich klären. Nur verifizierter Erfolg zählt. |
| M08 | 23/24 | Nach Fehlschlag bar kassieren | Endgültig fehlgeschlagener Einzug, Bargeld erhalten, zweimal bestätigen | Genau ein Barvermerk und eine Quittung. Digitalweg gesperrt, zugeordnetes Mandat beenden. |
| M09 | 23/25 | Barzahlung und Einzug konkurrieren | Zwei Bediener starten gleichzeitig, zusätzlich späten Erfolg nach gemeldetem Bargeld simulieren | Nur ein Zahlungsweg startet. Tatsächliche Doppelzahlung als Konflikt erfassen und Erstattung klären. Keine weitere Forderung. |
| M10 | 21 | Storno bei gültigem, fehlendem und widerrufenem Mandat | Kostenfreie und kostenpflichtige Absage, Wetterfall, Vorzahlung und ungeklärter Einzug | Nur positiven fälligen Rest ohne Kaution per Rechnung mit neuem Link abrechnen. Kein Einzug per Mandat. Bei null oder unklarem Zahlungsausgang kein Link. |
| M11 | 18 | Umbuchung über Kartenablauf hinaus | Termin verschieben, Tausch einmal scheitern lassen | Neues Datum gegen Karte prüfen, nach Tausch alten Prüfplan verwerfen. Bei Fehler Original samt Zuordnung behalten. |
| M12 | 05/24 | Preis oder Zubehör ändern | Preis erhöhen, reduzieren und Änderung ablehnen | Aufstellung und Zustimmung prüfen. Keine ungedeckte Mehrbelastung. Nur bestätigte Version abzüglich Zahlungen abrechnen. |
| M13 | 25/30 | Rückbelastung bearbeiten | Nach Zahlung Chargeback doppelt melden, Erstattung parallel prüfen | Ein Klärfall mit Zahlung und Gegenbuchung. Kein automatischer Neueinzug und keine doppelte Erstattung. |
| M14 | 23/24 | Widerruf nach Zahlung scheitert | Zeitüberschreitung beim Beenden, Neustart und späterer Abgleich | Zahlung und Sperre bleiben, Vermieter informieren. Nur Widerruf nach Statusprüfung nachholen, keine zweite Quittung. |
| M15 | 28/30 | Kaution nach Widerruf erstatten | Exklusives Mandat beendet, Voll- und Teilerstattung mit doppelter Rückmeldung | Originalzahlung zuordnen, nur Guthaben erstatten, Endstatus prüfen. Kein neues Mandat. Anbieterfähigkeit separat nachweisen. |
| M16 | 15/16 | Sechs bis zwölf Monate Vorlauf | Testuhr um 6 und 12 Monate vorziehen, Ablauf und Zeitumstellung einbeziehen | Termine nach Berliner Ortsdatum, Erinnerungen je Termin einmal. Ein Zeitmodell belegt keine reale Langzeitgültigkeit. |
| M17 | 10/11/13/24 | Zustimmung und Zweck | Ohne Zustimmung, fremde Buchung, Barwahl, Nachforderung und bestätigte Kartenwahl bei Übergabe vergleichen | Checkbox separat und leer. Nur reguläre Kartenzahlung bei Übergabe zulassen. Buchung, Fassung, Zeitpunkt und Betrag nachweisen. |
| M18 | 27/28/29 | Schaden und weitere Nachforderungen | 100 € Kaution, geprüfter Schaden 60/100/160 €, Rückgabe wiederholen | 40/0/0 € erstatten und nur im letzten Fall 60 € per Rechnung mit neuem Link anfordern. Kein Kartennachzug. Reinigung und Verspätung gesondert begründen. |
| M19 | 23 | Barzahlung bei Übergabe erfassen | Berechtigte Person bestätigt erhaltenen Betrag bei Abholung oder Lieferung, zweite Person ohne Recht | Betrag, Zeitpunkt, Person und Quittung speichern. Einzug sofort sperren und ausschließlich eigenes Mandat beenden. Unberechtigter Versuch wirkungslos. |
| M20 | 17/24/25 | Widerruf erst bei Fälligkeit bemerkt | Keine Vorwarnung, Mandat widerrufen oder ungültig, keine Barzahlung. Mit bereits bezahltem und unklarem Fall vergleichen | Vermieter benachrichtigen, nur bei sicher offenem Rest einmal Rechnung mit neuem Link senden. Späte Zahlung vor Versand erneut abgleichen. |
| M21 | 22 | Nichtabholung | 169 € Miete, 20 € erspart, 40 € Vorteil durch Weitervermietung. Gegenprobe mit ungeklärter Ursache oder Verhinderung durch Verleih | Nach manueller Freigabe 109 € ohne Kaution per Rechnung mit neuem Link. Bei ungeklärtem oder fehlendem Anspruch kein Versand. Kein automatischer 70-%-Ansatz. |
| M22 | 23/24/25 | Rechnung und Einmalzahlung | Zwei Rechnungen erzeugen, Link öffnen, Zahlung bestätigen, Rückkehr und Webhook vertauschen und wiederholen. Falsche Referenz, Betrag oder Währung einspielen | Getrennte Links. Öffnen bleibt ohne Zahlung. Nur passende bestätigte Zahlung einmal zuordnen und Saldo aktualisieren. Fremde Rechnung unverändert. Abweichung zur Klärung. |
| M23 | 25/30 | Wiederanlauf und Linkersatz | Mailfehler, Ablauf, Teilzahlung, parallele Klicks, ausstehende Bestätigung und späten Erfolg nachstellen | Gültigen Link erneut zustellen. Nur nach sicherer Entwertung und Abgleich Ersatz für den offenen Rest derselben Rechnung. Bei unklarer Zahlung sperren, bei Ausgleich keinen neuen Link. Mehrzahlung intern klären. |

## Smoke-Tests

**Heute ausführbar.** Nach dem statischen Build mit Python, Playwright und Chromium im Repository ausführen. Sämtliche Browseranfragen werden lokal beantwortet oder blockiert.

```bash
SITES_STATIC_EXPORT=1 pnpm exec next build
pnpm exec tsc --noEmit --incremental false
python3 tests/mandate-smoke.py
python3 tests/cart-ui.py
python3 tests/payment-ui.py
```

**SM-M00** prüft das Linkziel im Buchungsformular, die aktuelle separate Kaution, den per Tastatur aufklappbaren Zukunftstext, Widerruf, Zweckbindung und Rechnungslink bei 320, 390 und 1366 Pixeln. Kein Schreibaufruf. Der Warenkorb und die acht Statusansichten des bisherigen Zahlungswegs bleiben eigene Regressionstests. Den [Kurzlauf aus #36](https://github.com/pahlborn/huepfburg-verleih/issues/36#issuecomment-7777134866) mit TC-001/002/023/010/032 und isoliert TC-003/013/014 für die Checkout-Abnahme beibehalten.

**Zielverfahren ab Implementierung.** Nach jeder Änderung an Mandaten, Kasse oder Abrechnung und vor Freigabe mit einem frischen Bestand laufen lassen. Die folgenden Tests sind spezifiziert und noch nicht integriert ausgeführt.

| ID | Durchführung | Muss-Ergebnis |
|---|---|---|
| SM-M01 | Freigegebene Anfrage und Direktbuchung bis zur Einrichtung führen. Einmal abbrechen, einmal bestätigen, Rückkehr doppelt auslösen. | Ohne Mandat keine Bestätigung. Nach Zustimmung, gültiger Zuordnung und Annahme genau eine Buchung mit offenem Saldo. Keine Mietzahlung. |
| SM-M02 | Zwei Buchungen, A bar erfassen und zweimal bestätigen. B anschließend digital kassieren. | A einmal bezahlt und quittiert, nur A widerrufen. Kein Einzug über A. B einmal inklusive Kaution bezahlt, anschließend B beenden. |
| SM-M03 | Widerruf vor Termin zweimal abrufen. Technischen Abruffehler separat simulieren. | Ein Vermieterhinweis bei Widerruf, keine automatische Stornierung. Nur bei eindeutig ungültigem Mandat Hinweis in der regulären Erinnerung. Fehler intern nachprüfen. |
| SM-M04 | Widerruf oder ungültiges Mandat bei Übergabe, keine Barzahlung. Bezahlte und unklare Variante vergleichen. | Nur für sicher offenen fälligen Rest eine Rechnung mit neuem Zahlungslink. Kein Mandatseinzug. |
| SM-M05 | Gleichzeitigen Barabschluss und digitalen Start auslösen. Beim Beenden des Mandats Antwort verlieren und neu starten. | Eine wirksame Zahlung. Sichtbare Klärung, Einzugssperre bleibt bestehen. Kein erneutes Kassieren. |
| SM-M06 | Rückgabe mit 100 € verfügbarer Kaution und 160 € anerkanntem Schaden zweimal bestätigen. Gegenprobe mit 60 € Schaden. | Genau eine Rechnung mit eigenem Link über 60 € im ersten Fall, im zweiten 40 € Guthaben. Keine neue Kartenbelastung. |
| SM-M07 | Uhr über T−5 und Übergabe bewegen, Meldungen doppelt zustellen. Nach Freigabe von M01/M02 auch Kartenablauf und T−30 einbeziehen. | Höchstens eine reguläre Erinnerung, keine stille Belastung. Keine alte Aufgabe nach Terminwechsel. |
| SM-M08 | Angebot erhöhen, Zustimmung verweigern. Storno bei gültigem Mandat sowie Rückerstattung nach Widerruf prüfen. | Kein Mandatseinzug für Storno. Rechnung mit neuem Link für fälligen Rest und Erstattung getrennt ausweisen. Keine Wiederbelebung des Mandats. |
| SM-M09 | Storno, Nichtabholung und berechtigte Reinigungskosten jeweils bei gültigem Mandat prüfen. Nullsaldo gegenprüfen. | Je freigegebener offener Forderung genau eine Rechnung mit eigenem Link, keine Mandatsbelastung. Kein Link bei null. |
| SM-M10 | Rechnungslink zweimal öffnen, einmal aktiv bezahlen, Status doppelt melden. | Erst die Kundenbestätigung löst die Zahlung aus. Einmalige Zuordnung nach Anbieterabgleich, Rest null, kein weiterer Zahlungsstart. |
| SM-M11 | Versand wiederholen, Link ablaufen lassen und Ersatz bei ausstehendem bzw. endgültig gescheitertem Versuch anfordern. | Keine parallelen Zahlungswege. Ersatz nur nach sicherem Abgleich, alter Link unwirksam. Keine zweite Rechnung. |

**Auswertung** – Je Variante Commit, Datum und Uhrzeit, Ebene (lokal, Anbieter oder integriert), Ausgangszustand, Handlung, Soll, Ist, Beleg und Urteil (bestanden, fehlgeschlagen, blockiert oder offen) festhalten. Bei fremdem Widerruf, Doppelbelastung, falscher Rechnung oder unklarem Zahlungsausgang betroffenen Ablauf stoppen und persönlich abgleichen. Daten und Protokolle nur anonymisiert weitergeben.
