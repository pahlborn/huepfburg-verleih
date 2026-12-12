# Nachweis und Umsetzungsvorschlag

[Übersicht](README.md) · [Datenmodell](technik.md) · [Zustände und Schnittstellen](ablaeufe.md)

## 1 · Nachgerechnete Beispiele

Fiktiver Ausgangswert für jede Zeile separat **elf einsatzbereite Matten**. M = Mini-Zirkus (5), P = Partyburg (6), C = Clown Standard (6). Alle Zeiten sind Ortszeiten eines Beispieltages und enthalten das Packen und die Aufbereitung. Am rechten Rand endet die Bindung. Andere Komponenten sind hier bewusst ausgeklammert.

| Fall | Belegung in Stunden | Spitzenbedarf bzw. Ausfall | Kleinster Rest | Ergebnis |
|---|---|---:|---:|---|
| R1 | M 08–14, P 09–16 | 5 + 6 | 0 | 09–14 vollständig ausgelastet |
| R2 | P 08–14, C 09–16 | 6 + 6 | −1 | Eine Matte fehlt 09–14 |
| R3 | P 08–14, C 15–20 | 6 | 5 | Wechsel mit einer Stunde Reserve |
| R4 | P 08–14, C 14–20 | 6 | 5 | Grenzfall ohne Lücke, nur nach tatsächlicher Freigabe und erfüllten Puffern |
| R5 | P 08–14, C 14–20, M 10–18 | 6 + 5 | 0 | Bedarf wechselt um 14 Uhr. Eine pauschale Summe von 17 wäre falsch. |
| R6 | M 08–14, P 09–16, ein unabhängiger Ausfall 11–14 | 5 + 6 + 1 | −1 | Beide Dispositionen zur Klärung zeigen. Keine automatische Auswahl des Verlierers. |
| R7 | P bis 16 statt 14 ab 08, C 15–20 | 6 + 6 | −1 | Konflikt 15–16 trotz vorher passender Planung aus R3 |

Rechenweg je Zeitgrenze: alle Mengen addieren, für die Beginn ≤ Grenze < Ende gilt. Diese Summe von elf abziehen. Minimum und Zeitraum festhalten. In R6 zählt der Ausfall genau einmal. Bei einer bereits ausgegebenen verlorenen Matte müsste zuerst die zugehörige Bindung entsprechend reduziert werden.

**Beschaffungsbeispiel zu R7.** Der Bedarf beginnt um 15 Uhr. Bei fiktiv vier Stunden Lieferzeit und einer Stunde Eingangsprüfung wäre 10 Uhr die späteste Bestellung ohne weitere Reserve. Eine erst um 14 Uhr erkannte Verspätung lässt diese Option ausscheiden. Partnerbestand und abgestimmte Verschiebung prüfen. Unbestätigte Lieferungen lösen keinen Konflikt auf.

**Wochenendbeispiel.** Samstag Rückgabe 19 Uhr, Aufbereitung bis 21 Uhr. Sonntag Prüfung 07:30–08:00, Fahrt 08:00–08:45, Zugang und Aufbau bis 09:30, abschließende Kontrolle bis 09:45, Feier 10 Uhr. Bei verfügbarer Person verbleiben 15 Minuten bis Feierbeginn. Die Rechnung allein erteilt keine Freigabe. Bei erforderlicher Trocknung bis 09 Uhr scheitert der geplante Fahrtbeginn. In beiden Buchungsreihenfolgen identische Beurteilung.

**Fristbeispiel.** A geht Montag 10 Uhr bei 24 Stunden Standard ein, B Montag 11 Uhr nach Wechsel auf 12 Stunden. A endet Dienstag 10 Uhr, B Montag 23 Uhr. Nur A wird auf Dienstag 18 Uhr verlängert, sofern organisatorisch zulässig. Die alten Aufgaben für Dienstag 04, 09 und 10 Uhr dürfen weder erinnern noch lösen. Bei sechs und einer Stunde Vorlauf sind Dienstag 12 und 17 Uhr die neuen Erinnerungen. Diese Zahlen sind ausschließlich Testdaten.

## 2 · Abnahmeplan für eine spätere Implementierung

Die folgenden Prüfungen sind Sollverhalten. Es wurden im Konzeptauftrag keine System-, Geräte- oder Integrationstests durchgeführt.

| ID | Versuch | Erwartung |
|---|---|---|
| A01 | Anfangsbestand unbekannt, alternativ gezählte null. Ballast bei Set 2 unbekannt. | Unbekannt, nachgewiesene Fehlmenge und fehlende Stücklistendaten unterscheiden. Kein grünes Gesamtergebnis. |
| A02 | Bestellung angekündigt, Teilzugang, Prüfung, Reparatur, Verlust, Wiederfund und doppelte Meldung | Nur geprüfte Mengen verfügbar. Historie zum Stichtag reproduzierbar. Keine negative physische Stückzahl oder Doppelbuchung der Korrektur. |
| A03 | Jedes Modell mit beiden Sets, Set-Wechsel, zwei Miettage, neue Stücklistenversion | Jeweils 5/6/6 Matten einmalig. Keine Verdopplung von Set 1. Historische Buchung behält bestätigten Stand. Tagespreise unverändert. |
| A04 | Rasen, Hartfläche, Abwahl per Papierkorb, Eigenlösung, erneute Auswahl | Empfehlung und Vorauswahl wie bisher. Preis sofort korrekt, alte Prüfbestätigung ungültig. Rückfrage bleibt bis dokumentierter Klärung. Kein erzwungener Zusatzverkauf. |
| A05 | R1–R7, Teilrückgabe, verspätete Freigabe und Ausfall während bestehender Zusagen | Exakte Engpasszeit, Menge, betroffene Referenzen und spätester Ersatztermin. Kein Doppelabzug. Fehlende Prüfung verhindert Ausgabe. |
| A06 | Wochenende in beiden Reihenfolgen mit Rückgabe 17:59, 18:00, 20:00, 20:01 und Feier 09:59 oder 10:00 | Unter den Testwerten erfüllen 18:00 und 20:00 bei Feierbeginn ab 10 Uhr die Zeitbedingung. Immer Einzelprüfung. Vorabendabholung ausgeschlossen. |
| A07 | Selbstabholung und Lieferung, fehlender Helfer, Nässe, Aufbauhilfe, betreute Aufbereitung vor Ort | Unmögliche Zeitkette markieren. Keine Selbstabholung ohne Einsatzbereitschaft. Keine Nutzung vor Freigabe. Hilfe ohne Lieferkosten oder Änderung der Übergabeart. |
| A08 | Zwei Datenbankverbindungen starten R2 gleichzeitig, auch ohne bestehende Bindungszeilen. Zusätzlich gleicher Schlüssel, geänderter Inhalt und Abbruch vor Commit. | Höchstens eine vollständige Zusage. Keine verwaisten Teilbindungen. Identische Wiederholung liefert dieselbe Referenz. Geänderter Inhalt wird zurückgewiesen. |
| A09 | Gleichzeitige Friständerung, Freigabe und Ablauf. Kurze Restfrist. Zeitumstellung. | Genau eine gültige Revision. Obiges Fristbeispiel erfüllt. Höchstens eine dringende Sammelmeldung. Keine Kundenfrist während interner Prüfung. Abgelaufene Bindung nur nach Neuprüfung. |
| A10 | Synthetische Anfrage mit gesonderter Freigabe auf Peters iPhone. Termin verschieben, früh erledigen, unverändert auslaufen lassen, Versand unterbrechen. | E-Mail und Google-Kalender-App je Stufe prüfen. Keine Gäste oder Burgsperre durch den Fristtermin. Veraltete Hinweise entfallen. Unklare Zustellung in Prüfliste. Offene Rückmeldung bleibt sichtbar. |
| A11 | Anfrage, Direktweg, mehrfacher Webhook ohne Browserrückkehr, Methodenwechsel, unklarer Status, verspätetes paid, Storno vor und nach Ausgabe | Bindung je Auftrag nur einmal. Keine Freigabe wegen Browserabbruch. Endgültiges Scheitern löst einmal. Spätzahlung verdrängt niemanden. Keine zusätzliche Mail oder Zahlung. [TC-Matrix](../ep-02/phase-1.md) einschließlich blockierter Fälle weiterführen. |
| A12 | Fremde Sperre, Winterferien, verschobener eigener Termin, verlorene Antwort, veralteter ETag, ungültiger Synchronisationsstand | Keine Doppelzählung, kein stilles Überschreiben. Abgleich wiederholbar. Betroffene Zusage bis Klärung gesperrt. |
| A13 | Altauftrag mit und ohne Kalenderbezug, offene Zahlung und doppelter Import. Wiederanlauf nach Commit vor Versand. | Einmalige Zuordnung oder dokumentierte Ausnahme. Keine erneute Buchung, Zahlung oder unkontrollierte Nachricht. Rückweg ohne Verlust neuer Vorgänge nachweisen. |
| A14 | Helfer mit fremdem Link, abgelaufener Zuweisung, Rechteentzug und direktem API-Aufruf | Kein Zugriff auf fremde Einsätze, Kundendetails, Finanzen oder Einstellungen. Erlaubte Meldung mit Akteur und Zeitpunkt belegt. |
| A15 | Standardwerte ändern, Einzelausnahme vorschauen, Puffer unter verbindliche Grenze setzen | Nur neue Fälle übernehmen Standards. Vorher/Nachher samt Folgebuchungen sichtbar. Unzulässiger Eingriff serverseitig abgelehnt. |

## 3 · Umsetzbare Pakete nach gesonderter Beauftragung

| Paket | Liefergegenstand und Abschluss | Abhängigkeit |
|---|---|---|
| EP-03.01a | Artikel, Einheiten, Zuordnung der austauschbaren Pools, Stücklistenversionen, Bericht über Nachweislücken. A01/A03. | D1 für Fachfreigabe. Synthetische Daten für Entwicklung. |
| EP-03.01b | Bestandsjournal, erwartete Zugänge, Ausfälle, Prüfungen und stichtagsbezogene Bestände. A02. | 01a. Schreibrechte nach D6. |
| EP-03.02a | Rein lesende Zeit- und Bedarfsrechnung mit Engpassanzeige und Beispieldaten. R1–R7, A05–A07. | 01a und bereitgestellter Bestandsauszug. Für echte Daten zusätzlich 01b. |
| EP-03.02b | Einsatzplanung, Störungsübersicht, Alternativen und Fristen für Ersatz. A05–A07/A15. | 02a, D2/D4, Rechte aus #12. |
| EP-03.03a | Transaktionsfähiger Speicher, Bindungen, Wiederholungsschutz, Änderung und Rücknahme. A08/A13. | 01b und 02a, D3/D5. |
| EP-03.03b | Prüfliste, Ausnahmen, Kalendertermin und E-Mail mit dauerhafter Verarbeitung. A09/A10/A14/A15. | 03a, D4/D6, eigene Freigabe für Kanaltest. |
| EP-03.03c | Altbestandsabgleich, Kalenderkonflikte, Integration mit #5 und Warenkorb, Rückspielprobe. A04/A11–A14 und erneute Gesamtabnahme. | 02b, 03a/b, Entscheidungen D1–D6, Abstimmung mit Atlas1-B und Atlas0. |

**Kleinste erste Lieferung** — 01a plus der lesende Kern von 02a mit fiktivem Bestandsauszug. Für einen gewählten Zeitraum zeigt die interne Ansicht je Artikel Bedarf, verfügbare Menge, Differenz, betroffene Vorgänge und fehlende Angaben. Abnahme mit A01, A03 und R1–R7. Keine schreibende Anbindung, keine Kundenanzeige, keine Änderung an Preisen oder Zusagen. Erst wenn die Vorschau fachlich stimmt, das Journal und die verbindliche Vergabe beauftragen.
