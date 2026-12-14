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

**D4 · Drei Tage ab Eingang.** A geht Montag, 14.12.2026 um 10 Uhr in Berlin ein. Bei ausreichend später Ausgabe wird die Prüfung am Donnerstag, 17.12. um 10 Uhr erstmals fällig. Für Burg und alle gebundenen Teile gilt dieselbe Frist. Die Vorbereitungsgrenze wird in A26 gesondert behandelt.

**Meldeplan bei unverändertem Standard.** Je Kanal und ausschließlich für Peter oder die von ihm bestimmte verantwortliche Person gilt im Beispiel A folgender Plan.

| Stufe | Europe/Berlin | Bedingung |
|---|---|---|
| Eingang | Montag, 14.12., 10 Uhr | Sofort einmal intern je Kanal |
| 24 Stunden vorher | Mittwoch, 16.12., 10 Uhr | Prüfung weiterhin offen |
| 6 Stunden vorher | Donnerstag, 17.12., 04 Uhr | Prüfung weiterhin offen |
| 1 Stunde vorher | Donnerstag, 17.12., 09 Uhr | Prüfung weiterhin offen |

Bei Erledigung am Mittwoch um 11 Uhr bleiben nur Eingang und erste Erinnerung je Kanal. Beide Donnerstagsmeldungen entfallen. Kein weiterer Versand durch einen verspäteten Auftrag. Die Verlängerungsmeldung gehört nur zum nächsten Zyklus.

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
- **Weiterhin offen** – Die Lieferung bleibt aus. Bei ausbleibender Reaktion bleiben Partyburg und vier Matten durchgehend gebunden. Die zwei fehlenden Matten bleiben offen. Die Wiedervorlage zum Einkauf läuft unabhängig. Bei späterem Zugang erst nach Prüfung neu verfügbare Mengen zuordnen.

**PK-18 · Grenzbeispiel.** Bestätigte Selbstabholung und ursprünglicher Mietbeginn 15.05.2027, 10 Uhr, Europe/Berlin. Eingang am 08.05. um 10 Uhr erfüllt den Mindestvorlauf, 10:01 Uhr ist zu spät. Der 13.08. liegt 90 Tage nach dem ursprünglichen Miettermin, der 14.08. außerhalb. Bei freier Burg, aber nur vier statt der vereinbarten sechs Matten am Ersatztermin bleibt die gesamte ursprüngliche Buchung bestehen. Diese Beispiele betreffen die reguläre Umbuchung ohne Angabe von Gründen.

### Entscheidungen 5–6 · Fortsetzung von Beispiel A

Für diesen Fall bleibt die Prüfung unbearbeitet. Die Ausgabe liegt deutlich nach den Prüfterminen. Die Zeiten gelten für Berlin. Die Zahl der Verzögerungsmails ist kumuliert und umfasst keine Eingangsbestätigung.

| Fälligkeit um 10 Uhr | Neuer Termin um 10 Uhr | Peter je Kanal | Verzögerungsmails | Vertrauensperson |
|---|---|---|---:|---|
| Do 17.12. · Tag 3 | Fr 18.12. | Do 10 Uhr, Fr 04 und 09 Uhr | 1 | Noch kein Hinweis |
| Fr 18.12. · Tag 4 | Sa 19.12. | Fr 10 Uhr, Sa 04 und 09 Uhr | 2 | Erster zusätzlicher Hinweis |
| Sa 19.12. · Tag 5 | So 20.12. | Sa 10 Uhr, So 04 und 09 Uhr | 3 | Kein zweiter Hinweis aus dem Ereignis von Tag 4 |

Jeder Termin um 10 Uhr in der Spalte für Peter ist Verlängerung und 24-Stunden-Hinweis in einem. Variante mit Erledigung am Freitag um 09:59 Uhr: Die erste Verzögerungsmail bleibt die einzige. Keine zweite Verlängerung, keine Meldung um 10 Uhr und keine Information an die Vertrauensperson. Die Entscheidung bestimmt die weitere Bindung.

### Entscheidungen 8–11 · Abwesenheiten in Europe/Berlin

Die Beispiele setzen erfolgreiche sonstige Prüfungen voraus. „Möglich“ bezieht sich ausschließlich auf die geprüfte Sperre.

| Samstag gesperrt | Neue Miete oder Übergabe | Vollsperre | Reine Übergabesperre |
|---|---|---|---|
| Ganztägig | Freitag bis Sonntag, Ausgabe Freitag, Rücknahme Sonntag | Blockiert | Möglich |
| Ganztägig | Freitag bis Samstag, Rücknahme Samstag 11 Uhr | Blockiert | Blockiert |
| 13–17 Uhr | Freitag bis Sonntag, alle Übergaben außerhalb | Blockiert | Möglich |
| 13–17 Uhr | Samstag 09–12 Uhr, sämtliche Leistungen vor 13 Uhr | Möglich | Möglich |
| 13–17 Uhr | Mietbeginn 12:30 Uhr, Lieferfenster 12:30–14:30 Uhr | Blockiert | Blockiert |
| 13–17 Uhr | Miete endet mit Rücknahme um 13 Uhr oder beginnt mit Ausgabe um 17 Uhr, sonst kein Kontakt zum Sperrfenster | Möglich | Möglich |

**Serienprobe.** Drei Mittwoche von 16 bis 19 Uhr. Die Sommerzeit beginnt zwischen dem zweiten und dritten Termin. Am mittleren Mittwoch bleibt zusätzlich eine unabhängige Vollsperre von 17 bis 18 Uhr bestehen.

| Datum 2027 | Berliner Zeit | UTC vor Ausnahme | Nach Ausnahme |
|---|---|---|---|
| 17. März | 16–19 Uhr | 15–18 Uhr | Serie unverändert |
| 24. März | 16–19 Uhr | 15–18 Uhr | Nur Serienvorkommen entfernt. Unabhängige Sperre 17–18 Uhr Ortszeit bleibt. |
| 31. März | 16–19 Uhr | 14–17 Uhr | Serie unverändert |

Am 24. März ist eine Ausgabe von 16:15 bis 16:45 Uhr durch diese beiden Sperren nicht mehr eingeschränkt. Eine neue Miete von 17:15 bis 17:45 Uhr bleibt blockiert. Eine bereits bestätigte Buchung in diesem Zeitraum bleibt erhalten und ihr Konflikt mit der unabhängigen Sperre bleibt offen. Gegenprobe jeweils mit Voll- und Übergabesperre als Serie.

### Entscheidungen 14–17 · Vergleich der Zeitpunkte

Fiktiver Mietbeginn am Samstag, 03.04.2027 um 08:00 Uhr. Bestätigte Anlieferung 08:00–10:00 Uhr. Zum Vergleich eine andere Buchung mit Selbstabholung und Mietbeginn 09:30 Uhr am selben Tag. Alle Uhrzeiten gelten für Europe/Berlin. Die Zeitumstellung am 28. März liegt zwischen den Stichtagen.

| Ereignis | Lieferung | Selbstabholung | Erwartung an der Grenze |
|---|---|---|---|
| Bezug für Storno und Umbuchung | 03.04., 07:00 | 03.04., 09:30 | Nur bei Lieferung eine Stunde früher |
| PK-19 · 14 Tage | 20.03., 07:00 | 20.03., 09:30 | Genau dann 0 %, eine Minute später 50 % |
| PK-19 · 3 Tage | 31.03., 07:00 | 31.03., 09:30 | Genau dann 50 %, eine Minute später 70 % |
| PK-18 · 7 Tage | 27.03., 07:00 | 27.03., 09:30 | Genau dann fristgerecht, eine Minute später verspätet |
| Konflikterinnerung · 7 Tage | 27.03., 08:00 | 27.03., 09:30 | Ab diesem Moment täglich, ohne Stundenabzug |

**Kontrollpunkt 27.03. um 07:30 Uhr.** Bei der Lieferung ist die reguläre Umbuchungsfrist bereits verstrichen. Der Konflikt liegt noch im Wochenrhythmus. Von 27.03. 08:00 Uhr bis 03.04. 08:00 Uhr vergehen wegen des Zeitwechsels 167 Stunden. Ein pauschaler Abzug von 168 Stunden würde hier den Wechsel um eine Stunde vorziehen.

**Zwei unabhängige Konflikte bei derselben Abwesenheit.** Für K1 gilt die Lieferung aus der Tabelle. Eine Wochenmeldung ist am 20.03. um 08:00 Uhr fällig. Am 27.03. um 08:00 Uhr fallen rechnerisch die nächste Wochenmeldung und die erste Tagesmeldung zusammen. Peter erhält genau einen Hinweis. K2 betrifft die Selbstabholung und wird erst am 29.03. um 09:30 Uhr erkannt. Sofort in den Tagesrhythmus einsteigen. K1 wird am 29.03. um 12:00 Uhr gelöst. Am 30.03. bleibt nur die Erinnerung für K2 um 09:30 Uhr aktiv. Keine Kundenmeldung.

**Persönliche Klärung statt Verlängerung.** Variante von Beispiel A mit Vorbereitungsgrenze am 18.12.2026 um 10:00 Uhr, zeitgleich mit Tag 4. Bei weiter offener Anfrage eine Anrufbitte an den Kunden und je ein interner Hinweis an Peter und Vertrauensperson. Die erste Verzögerungsmail vom Vortag bleibt die einzige. Keine parallele zweite Verzögerungsmail oder doppelte Information an die Vertrauensperson. Bei Erledigung um 09:59 Uhr entfallen alle drei Grenzmeldungen. Gegenprobe mit Vorbereitungsgrenze bereits um 09:30 Uhr und noch offener Anfrage. Die drei Meldungen werden dann um 09:30 Uhr fällig, um 10:00 Uhr folgt keine weitere Nachricht.

## 2 · Abnahmeplan für eine spätere Implementierung

A01–A38 beschreiben das Sollverhalten. Es wurden im Konzeptauftrag keine System-, Geräte- oder Integrationstests durchgeführt.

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
| A09 | Gleichzeitige Friständerung, Entscheidung und Fälligkeit. Kurze Restfrist. Zeitumstellung. | Genau eine gültige Revision. Obiges Fristbeispiel erfüllt. Keine Kundenfrist während interner Prüfung. Keine Freigabe durch Fälligkeit. |
| A10 | E-Mail und Google Kalender auf Peters iPhone mit separater Freigabe prüfen. Meldeplan bei offener Anfrage, Friständerung, vorzeitiger Entscheidung, Empfängerwechsel und verspätetem Wiederanlauf. | Vier interne Stufen je Kanal vor der ersten Verlängerung, zwei im Erledigungsbeispiel. Keine alten Termine nach Verschiebung. Keine Nachricht nach Erledigung. Keine Burgsperre. Unklare Zustellung in Prüfliste. |
| A11 | Anfrage, Direktweg, mehrfacher Webhook ohne Browserrückkehr, Methodenwechsel, unklarer Status, verspätetes paid, Storno vor und nach Ausgabe | Bindung je Auftrag nur einmal. Keine Freigabe wegen Browserabbruch. Endgültiges Scheitern löst einmal. Spätzahlung verdrängt niemanden. Keine zusätzliche Mail oder Zahlung. [TC-Matrix](../ep-02/phase-1.md) einschließlich blockierter Fälle weiterführen. |
| A12 | Vor Umstellung manuelle Sperren und Winterferien je Burg und Tag abgleichen. Danach Google-Termin anlegen, ändern oder löschen, Antwort verlieren, ETag oder Synchronisationsstand veralten lassen. | Keine Umstellung bei ungeklärter Differenz. Nach Umstellung ändert nur die Vermieteroberfläche verbindliche Sperren. Kein Storno, keine Freigabe und kein Doppeltermin durch Google. Fehler sichtbar und Wiederholung möglich. |
| A13 | Altauftrag mit und ohne Kalenderbezug, offene Zahlung und doppelter Import. Wiederanlauf nach Commit vor Versand. | Einmalige Zuordnung oder dokumentierte Ausnahme. Keine erneute Buchung, Zahlung oder unkontrollierte Nachricht. Rückweg ohne Verlust neuer Vorgänge nachweisen. |
| A14 | Helfer mit fremdem Link, abgelaufener Zuweisung, Rechteentzug und direktem API-Aufruf | Kein Zugriff auf fremde Einsätze, Kundendetails, Finanzen oder Einstellungen. Erlaubte Meldung mit Akteur und Zeitpunkt belegt. |
| A15 | Standardwerte ändern, Einzelausnahme vorschauen, Puffer unter verbindliche Grenze setzen | Nur neue Fälle übernehmen Standards. Vorher/Nachher samt Folgebuchungen sichtbar. Unzulässiger Eingriff serverseitig abgelehnt. |
| A16 | PK-07 · Schnellreservierung zuerst nur mit Burg, später mit Set, unveränderte Wiederholung und konkurrierende Ergänzung | Offener Bedarf erzeugt keine Vorabbindung. Nur Zusatzmengen neu prüfen. Eine Referenz, eine gemeinsame Frist, kein Doppelabzug. |
| A17 | PK-06 · 6/4/2 einschließlich manueller Änderung, Kundenklärung, Bestellung, verspäteter Lieferung und Verlängerung | Alle Mengen und drei Varianten aus Abschnitt 1. Keine automatische Sicherheitsfreigabe. Keine Verlängerung durch Einkauf. |
| A18 | PK-18-P · Rechtzeitige Anfrage, Ersatz am 90. Tag vollständig frei, danach identische Wiederholung und zweiter Umbuchungswunsch | Einmal kostenfrei ohne Begründung wechseln. Bestand atomar tauschen, Kalender und Erinnerung einmal aktualisieren. Kein zweiter Verbrauch durch Wiederholung und keine zweite kostenfreie Regelumbuchung. |
| A19 | PK-18-N · Jeweils separat zu spät, Tag 91, Burg inzwischen belegt, Zubehör fehlt oder Abbruch vor Commit | Original einschließlich Zubehör, Erinnerungen und bisherigem Anspruch unverändert. Keine Doppelbindung. Wetteranfrage separat behandeln. |
| A20 | Manuelle Vollbuchung, Schnellreservierung und interne Sperre gegen parallele Onlineanfrage und Direktbuchung prüfen. Beide Sperrarten ganztägig und stundenweise gemäß Tabelle, auch Rücknahme Samstag und Lieferung ab 12:30 Uhr. | Burg und Datum vorbelegt. Ergänzung nur im zugeordneten Vorgang. Keine kollidierende Neuzusage. Abwesenheit auch bei Bestandskonflikt speichern, keine automatische Kundenmeldung oder Zahlung. |
| A21 | Interne Empfänger je Stufe, bei Vertretung, Friständerung, Ablehnung, Versandfehler und Wiederholung prüfen. Empfängerlisten und Kalendergäste kontrollieren. | Kunden erhalten Eingangsbestätigung, je Verlängerung eine eigene Verzögerungsmail und danach die Entscheidung. Keine internen Hinweise an Kunden. Keine Erinnerungen nach Erledigung. |
| A22 | Tag 3 bis 5 aus Beispiel A ohne Reaktion, parallel eine konkurrierende Anfrage auf dieselben Ressourcen | Jeweils 24 Stunden Verlängerung. Burg und vier Matten lückenlos gebunden. Drei Kundenmails, je Zyklus drei interne Stufen pro Kanal. Keine Freigabe, Absage, Zusage, Zahlungsaufforderung oder Terminverschiebung. |
| A23 | Erledigung an Tag 4 um 09:59 Uhr. Fälligkeit danach verspätet verarbeiten. Separat manuell neu terminieren. | Keine nachträgliche Verlängerung oder Vertrauensmeldung. Bei Neuplanung zählen nur neue Fälligkeiten. |
| A24 | Dieselbe Fälligkeit an Tag 3 und Tag 4 jeweils zweimal parallel und nach Neustart verarbeiten | Pro Fälligkeit ein Zustandswechsel und eine Verzögerungsmail. Keine doppelte 24-Stunden-Meldung. An Tag 4 ein zusätzlicher Vertrauenshinweis. |
| A25 | Vertrauensperson ohne Übernahmerecht versucht Übernahme, danach Gegenprobe mit individuell berechtigter Person | Benachrichtigung erteilt keine Rechte. Unberechtigte Übernahme abweisen, Zuständigkeit bleibt erhalten. Berechtigte Aktion protokollieren. Peters Zyklus läuft bis zur Bearbeitung. |
| A26 | Neue Anfrage 48 Stunden vor Abholung oder Lieferung, jeweils frei ohne Prüfgrund, mit echter Rückfrage oder mit wirksamer Sperre. Gegenprobe genau drei Tage. Getrennt offene Vormerkung an der Vorbereitungsgrenze. | Frei und prüfbar online möglich. Nur mit persönlichem Klärungsbedarf unter drei Tagen um Anruf bitten. Keine kollidierende Zusage. Bei bereits offener Anfrage an der Vorbereitungsgrenze gilt A35–A36. |
| A27 | Zwei bestätigte Buchungen mit unterschiedlichen Burgen und Rücknahmen um 14 und 16 Uhr. Übergabesperre 13–17 Uhr speichern. Neue Anfrage für dritte Burg mit Ausgabe 15 Uhr. Ersten Konflikt klären. | Speicherung erfolgreich. Beide Buchungen unverändert, zwei einzeln sichtbare Konflikte, keine neue kollidierende Zusage. Nur die Erinnerung für den ersten Konflikt endet. Peter erhält weiterhin Erinnerungen für den zweiten. |
| A28 | Parallel eine Sperre und eine kollidierende Buchung speichern. Beide Reihenfolgen mit beiden Sperrarten prüfen. | Zuerst bestätigte Buchung bleibt als Konflikt bestehen. Zuerst gespeicherte Sperre verhindert die neue Zusage. Keine automatische Absage oder Umbuchung. |
| A29 | Drei Mittwoche über den Zeitwechsel gemäß Serienprobe erzeugen. Zweiten Termin ausnehmen, dieselbe Ausnahme wiederholen. | Erster und dritter Termin bleiben 16–19 Uhr Ortszeit mit unterschiedlichen UTC-Grenzen. Kein zweiter Löschvorgang oder Ausfall der übrigen Serie. |
| A30 | Am ausgenommenen Mittwoch unabhängige Sperre und bestätigte Buchung prüfen. Zusätzlich ganztägige Serie mit beiden Sperrarten prüfen. | Nur die ausgenommene Serienwirkung entfällt. Unabhängige Belegung, Konflikt und Erinnerung bleiben. Für übrige Tage gilt dieselbe Prüfung wie bei Einzelterminen. |
| A31 | Konfigurierte Selbstabholung 09:30 Uhr und Anlieferung 08–10 Uhr wählen. Jeweils abweichende Wunschzeit anfragen. Gegenprobe mit Sperre am Wunschtermin. | Reguläre Auswahl als Zeitpunkt bzw. Zweistundenfenster erkennbar. Sonderwunsch bis zur Bestätigung offen. Kollision verhindert Zusage. Bestehende Vereinbarung bleibt bis zur erfolgreichen Änderung erhalten. |
| A32 | Rückgabe durch den Kunden um 11 Uhr und Abholung durch den Vermieter von 15 bis 17 Uhr als konfigurierbare Beispiele wählen. Jeweils einen abweichenden Wunsch während einer Rücknahmesperre anfragen. | Exakte Uhrzeit bzw. Zweistundenfenster getrennt vom Hinweg prüfen. Beide Wünsche bleiben bis zur Bestätigung offen. Die Sperre verhindert eine kollidierende Zusage. Vor Bestätigung eines freien Ersatzes Aufbereitung und Folgebuchung prüfen. |
| A33 | PK-19 · Beide Übergabearten an den 14- und 3-Tage-Grenzen prüfen, jeweils eine Minute vorher, genau dann und eine Minute später. | Vorher und an der Grenze günstigere Stufe, danach nächste Stufe gemäß Tabelle. Kein zusätzlicher Stornoschluss. Wetterregel separat. |
| A34 | PK-18 · Beide Übergabearten am 7-Tage-Stichtag und eine Minute danach. Lieferung zusätzlich um 07:30 Uhr prüfen. | Eingang auf der Grenze fristgerecht. Später kein Anspruch aus der regulären Regel. Keine Verschiebung des 90-Tage-Bezugs oder der Konflikterinnerung. |
| A35 | Weiter offene Anfrage an der Vorbereitungsgrenze, einmal zeitgleich mit Tag 4 und einmal zwischen Fälligkeiten. Dieselbe Aufgabe zweimal verarbeiten. | Genau eine freundliche Anrufbitte ohne Dringlichkeitszusatz und je ein interner Hinweis an Peter und Vertrauensperson. Keine Standard-Verzögerungsmail. Anfrage bleibt offen. Keine automatische Entscheidung oder Terminverschiebung. |
| A36 | Eine Minute vorher erledigen, alte Aufgabe erneut ausführen. Separat im offenen Fall nur einen internen Versand eindeutig scheitern lassen. | Bei Erledigung keine der drei Meldungen. Im Fehlerfall nur fehlgeschlagenen Hinweis nachholen. Keine doppelte Kundenmail. |
| A37 | K1 unmittelbar vor und genau am siebten Tag prüfen, Wochen- und Tagesauftrag gleichzeitig und wiederholt ausführen. Folgefälligkeit über Zeitwechsel prüfen. | Bis 07:59 Uhr wöchentlich. Ab 08:00 Uhr täglich. Ein Hinweis am Übergang, nächste Tagesmeldung am 28.03. um 08:00 Uhr Berliner Zeit. Nur Peter. |
| A38 | K2 später erkennen, K1 einzeln lösen, alte K1-Aufgabe zustellen lassen. Danach K2 lösen. Intervalle in gesonderter Variante ändern. | K2 sofort täglich. Nach Klärung von K1 nur K2 aktiv, nach beiden keine Hinweise. Einstellbare Intervalle ohne Doppelversand. Keine Kundennachrichten. |

## 3 · Umsetzbare Pakete nach gesonderter Beauftragung

| Paket | Liefergegenstand und Abschluss | Abhängigkeit |
|---|---|---|
| EP-03.01a | Artikel, Einheiten, Zuordnung der austauschbaren Pools, Stücklistenversionen, Bericht über Nachweislücken. A01/A03. | D1 für Fachfreigabe. Synthetische Daten für Entwicklung. |
| EP-03.01b | Bestandsjournal, erwartete Zugänge, Ausfälle, Prüfungen und stichtagsbezogene Bestände. A02. | 01a. Schreibrechte nach D6. |
| EP-03.02a | Rein lesende Zeit- und Bedarfsrechnung mit Engpassanzeige und Beispieldaten. R1–R7, A05–A07. | 01a und bereitgestellter Bestandsauszug. Für echte Daten zusätzlich 01b. |
| EP-03.02b | Einsatzplanung, Störungsübersicht, Alternativen und Fristen für Ersatz. A05–A07/A15/A17/A26–A32/A35–A38. | 02a, D2/D4, Rechte aus #12. |
| EP-03.03a | Transaktionsfähiger Speicher, Bindungen, Wiederholungsschutz, Änderung und Rücknahme. A08/A13/A16–A20/A22–A24/A27–A30. | 01b und 02a, Teilvormerkung nach D3 und Sperren nach D5. |
| EP-03.03b | Prüfliste, Ausnahmen, Kalendertermin und E-Mail mit dauerhafter Verarbeitung. A09/A10/A14/A15/A17–A19/A21–A27/A30/A35–A38. | 03a, D4/D6, eigene Freigabe für Kanaltest. |
| EP-03.03c | Altbestandsabgleich, Kalenderkonflikte, Integration mit #5 und Warenkorb, Rückspielprobe. A04/A11–A14/A16–A38 und erneute Gesamtabnahme. | 02b, 03a/b, Bestandsaufnahme D1, Klärung D2, Vorgaben D3–D6, Abstimmung mit Atlas1-B und Atlas0. |

**Kleinste erste Lieferung** — 01a plus der lesende Kern von 02a mit fiktivem Bestandsauszug. Für einen gewählten Zeitraum zeigt die interne Ansicht je Artikel Bedarf, verfügbare Menge, Differenz, betroffene Vorgänge und fehlende Angaben. Abnahme mit A01, A03 und R1–R7. Keine schreibende Anbindung, keine Kundenanzeige, keine Änderung an Preisen oder Zusagen. Erst wenn die Vorschau fachlich stimmt, das Journal und die verbindliche Vergabe beauftragen.
