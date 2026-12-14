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

**D4 · Drei Tage ab Eingang.** A geht Montag, 14.12.2026 um 10 Uhr in Berlin ein. Ohne frühere organisatorische Grenze endet die Vormerkung am Donnerstag, 17.12. um 10 Uhr. Bei notwendiger Entscheidung schon am Mittwoch um 15 Uhr gilt stattdessen dieser frühere Zeitpunkt. Für Burg und alle angefragten verfügbaren Teile gilt dieselbe Frist.

**Meldeplan bei unverändertem Standard.** Je Kanal und ausschließlich für Peter oder die von ihm bestimmte verantwortliche Person gilt im Beispiel A folgender Plan.

| Stufe | Europe/Berlin | Bedingung |
|---|---|---|
| Eingang | Montag, 14.12., 10 Uhr | Sofort einmal intern je Kanal |
| 24 Stunden vorher | Mittwoch, 16.12., 10 Uhr | Prüfung weiterhin offen |
| 6 Stunden vorher | Donnerstag, 17.12., 04 Uhr | Prüfung weiterhin offen |
| 1 Stunde vorher | Donnerstag, 17.12., 09 Uhr | Prüfung weiterhin offen |

Bei Erledigung am Mittwoch um 11 Uhr bleiben nur Eingang und erste Erinnerung je Kanal. Beide Donnerstagsmeldungen entfallen. Kein weiterer Versand durch einen verspäteten Auftrag. Der Ablauf selbst ist keine fünfte Erinnerungsstufe.

**Abweichender Konfigurationstest.** Nach Eingang von A wird nur für neue Fälle eine abweichende Testdauer von 24 Stunden eingestellt. B vom Montag 11 Uhr endet Dienstag 11 Uhr. A bleibt zunächst bis Donnerstag 10 Uhr bestehen. Bei zulässiger Einzelverlängerung von A auf Donnerstag 18 Uhr sind die alten Termine aufzuheben. Bei Verlängerung am Montagmittag liegen die neuen Erinnerungen am Mittwoch um 18 Uhr und Donnerstag um 12 und 17 Uhr. Die Eingangsmeldung wird nicht wiederholt. B bleibt unverändert.

**D3 · Schnellreservierung und 6/4/2.** Fiktiver eigener Testbestand von vier Matten, unabhängig von R1–R7. Keine Annahme über andere Komponenten.

| Schritt | Für den Vorgang gebunden | Im Pool frei | Offen |
|---|---|---:|---|
| Telefonisch Partyburg vormerken, Untergrund und Set unbekannt | Burg allein | 4 | Bedarf ungeklärt |
| Set für denselben Vorgang ergänzen | Burg + 4 | 0 | 6 benötigt, 2 fehlen |
| Unverändert erneut speichern | Burg + 4 | 0 | 2 fehlen, keine zweite Bindung |
| Berechtigte Person reduziert auf 3 | Burg + 3 | 1 | 3 fehlen, Änderung protokolliert |
| Bei unveränderter Verfügbarkeit wieder auf 4 erhöhen | Burg + 4 | 0 | 2 fehlen |

Anschließend getrennte Varianten ab dem letzten Stand prüfen.

- **Eigenanteil** – Vier Mietmatten und zwei eigene Matten getrennt festhalten. Zustimmung allein belässt die Lücke. Erst nach dokumentierter Eignungsprüfung für Modell und Standort ist die Schutzmenge gedeckt. Der Mietpool bleibt bei vier gebundenen Matten.
- **Nachkauf** – Zwei bestellte Matten bleiben erwartet. Bei Lieferverzug früh warnen. Nach Eingang und Freigabe vor Ablauf sind sechs einsatzbereit. Nur bei erfolgreicher erneuter Prüfung alle sechs binden. Keine automatische Bestellung.
- **Ablauf** – Lieferung bleibt aus. Am Fristende werden Partyburg und vier Matten frei. Die Wiedervorlage zum Einkauf bleibt unabhängig. Das weitere Vorgehen ohne Entscheidung ist offen. Auch bei späterem geprüftem Zugang bindet die alte Anfrage nichts. Vor neuer Zusage alle Ressourcen neu prüfen.

**PK-18 · Grenzbeispiel.** Ursprünglicher Mietbeginn 15.05.2027, 10 Uhr, Europe/Berlin. Eingang am 08.05. um 10 Uhr erfüllt den Mindestvorlauf, 10:01 Uhr ist zu spät. Der 13.08. liegt 90 Tage nach dem ursprünglichen Miettermin, der 14.08. außerhalb. Bei freier Burg, aber nur vier statt der vereinbarten sechs Matten am Ersatztermin bleibt die gesamte ursprüngliche Buchung bestehen. Diese Beispiele betreffen die reguläre Umbuchung ohne Angabe von Gründen.

## 2 · Abnahmeplan für eine spätere Implementierung

A01–A21 beschreiben das Sollverhalten. Es wurden im Konzeptauftrag keine System-, Geräte- oder Integrationstests durchgeführt.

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
| A10 | E-Mail und Google Kalender auf Peters iPhone mit separater Freigabe prüfen. Meldeplan bei offener Anfrage, Friständerung, vorzeitiger Entscheidung, Empfängerwechsel und verspätetem Wiederanlauf. | Vier interne Stufen je Kanal bei durchgehend offener Prüfung, zwei im Erledigungsbeispiel. Keine alten Termine nach Verschiebung. Keine Nachricht nach Erledigung. Keine Burgsperre. Unklare Zustellung in Prüfliste. |
| A11 | Anfrage, Direktweg, mehrfacher Webhook ohne Browserrückkehr, Methodenwechsel, unklarer Status, verspätetes paid, Storno vor und nach Ausgabe | Bindung je Auftrag nur einmal. Keine Freigabe wegen Browserabbruch. Endgültiges Scheitern löst einmal. Spätzahlung verdrängt niemanden. Keine zusätzliche Mail oder Zahlung. [TC-Matrix](../ep-02/phase-1.md) einschließlich blockierter Fälle weiterführen. |
| A12 | Vor Umstellung manuelle Sperren und Winterferien je Burg und Tag abgleichen. Danach Google-Termin anlegen, ändern oder löschen, Antwort verlieren, ETag oder Synchronisationsstand veralten lassen. | Keine Umstellung bei ungeklärter Differenz. Nach Umstellung ändert nur die Vermieteroberfläche verbindliche Sperren. Kein Storno, keine Freigabe und kein Doppeltermin durch Google. Fehler sichtbar und Wiederholung möglich. |
| A13 | Altauftrag mit und ohne Kalenderbezug, offene Zahlung und doppelter Import. Wiederanlauf nach Commit vor Versand. | Einmalige Zuordnung oder dokumentierte Ausnahme. Keine erneute Buchung, Zahlung oder unkontrollierte Nachricht. Rückweg ohne Verlust neuer Vorgänge nachweisen. |
| A14 | Helfer mit fremdem Link, abgelaufener Zuweisung, Rechteentzug und direktem API-Aufruf | Kein Zugriff auf fremde Einsätze, Kundendetails, Finanzen oder Einstellungen. Erlaubte Meldung mit Akteur und Zeitpunkt belegt. |
| A15 | Standardwerte ändern, Einzelausnahme vorschauen, Puffer unter verbindliche Grenze setzen | Nur neue Fälle übernehmen Standards. Vorher/Nachher samt Folgebuchungen sichtbar. Unzulässiger Eingriff serverseitig abgelehnt. |
| A16 | PK-07 · Schnellreservierung zuerst nur mit Burg, später mit Set, unveränderte Wiederholung und konkurrierende Ergänzung | Offener Bedarf erzeugt keine Vorabbindung. Nur Zusatzmengen neu prüfen. Eine Referenz, eine gemeinsame Frist, kein Doppelabzug. |
| A17 | PK-06 · 6/4/2 einschließlich manueller Änderung, Kundenklärung, Bestellung, verspäteter Lieferung und Ablauf | Alle Mengen und drei Varianten aus Abschnitt 1. Keine automatische Sicherheitsfreigabe. Keine Verlängerung durch Einkauf. |
| A18 | PK-18-P · Rechtzeitige Anfrage, Ersatz am 90. Tag vollständig frei, danach identische Wiederholung und zweiter Umbuchungswunsch | Einmal kostenfrei ohne Begründung wechseln. Bestand atomar tauschen, Kalender und Erinnerung einmal aktualisieren. Kein zweiter Verbrauch durch Wiederholung und keine zweite kostenfreie Regelumbuchung. |
| A19 | PK-18-N · Jeweils separat zu spät, Tag 91, Burg inzwischen belegt, Zubehör fehlt oder Abbruch vor Commit | Original einschließlich Zubehör, Erinnerungen und bisherigem Anspruch unverändert. Keine Doppelbindung. Wetteranfrage separat behandeln. |
| A20 | Manuelle Vollbuchung, Schnellreservierung und interne Sperre jeweils gegen parallele Onlineanfrage und Direktbuchung prüfen. Zusätzlich Ergänzung per persönlichem Link. | Burg und Datum vorbelegt. Höchstens eine Belegung derselben Ressource. Ergänzung nur im zugeordneten Vorgang. Interne Sperre ohne Kundenkontakt und Zahlung. |
| A21 | Interne Empfänger je Stufe, bei Vertretung, Friständerung, Ablehnung, Versandfehler und Wiederholung prüfen. Empfängerlisten und Kalendergäste kontrollieren. | Kein interner Hinweis erreicht jemals Kunden. Zur Anfrage nur Eingangsbestätigung und spätere Entscheidung. Keine Erinnerungen nach Erledigung, auch bei erneutem Versandversuch. Keine automatische Kundenentscheidung bei Ablauf. |

## 3 · Umsetzbare Pakete nach gesonderter Beauftragung

| Paket | Liefergegenstand und Abschluss | Abhängigkeit |
|---|---|---|
| EP-03.01a | Artikel, Einheiten, Zuordnung der austauschbaren Pools, Stücklistenversionen, Bericht über Nachweislücken. A01/A03. | D1 für Fachfreigabe. Synthetische Daten für Entwicklung. |
| EP-03.01b | Bestandsjournal, erwartete Zugänge, Ausfälle, Prüfungen und stichtagsbezogene Bestände. A02. | 01a. Schreibrechte nach D6. |
| EP-03.02a | Rein lesende Zeit- und Bedarfsrechnung mit Engpassanzeige und Beispieldaten. R1–R7, A05–A07. | 01a und bereitgestellter Bestandsauszug. Für echte Daten zusätzlich 01b. |
| EP-03.02b | Einsatzplanung, Störungsübersicht, Alternativen und Fristen für Ersatz. A05–A07/A15/A17. | 02a, D2/D4, Rechte aus #12. |
| EP-03.03a | Transaktionsfähiger Speicher, Bindungen, Wiederholungsschutz, Änderung und Rücknahme. A08/A13/A16–A20. | 01b und 02a, Teilvormerkung nach D3 und Sperren nach D5. |
| EP-03.03b | Prüfliste, Ausnahmen, Kalendertermin und E-Mail mit dauerhafter Verarbeitung. A09/A10/A14/A15/A17–A19/A21. | 03a, D4/D6, eigene Freigabe für Kanaltest. |
| EP-03.03c | Altbestandsabgleich, Kalenderkonflikte, Integration mit #5 und Warenkorb, Rückspielprobe. A04/A11–A14/A16–A21 und erneute Gesamtabnahme. | 02b, 03a/b, Bestandsaufnahme D1, Klärung D2, Vorgaben D3–D6, Abstimmung mit Atlas1-B und Atlas0. |

**Kleinste erste Lieferung** — 01a plus der lesende Kern von 02a mit fiktivem Bestandsauszug. Für einen gewählten Zeitraum zeigt die interne Ansicht je Artikel Bedarf, verfügbare Menge, Differenz, betroffene Vorgänge und fehlende Angaben. Abnahme mit A01, A03 und R1–R7. Keine schreibende Anbindung, keine Kundenanzeige, keine Änderung an Preisen oder Zusagen. Erst wenn die Vorschau fachlich stimmt, das Journal und die verbindliche Vergabe beauftragen.
