# Buchung, Fristen und Kalender

[Modell und Zeitrechnung](technik.md) · [Prüffälle](abnahme.md) · [Entscheidungen](README.md)

## 1 · Zustandswechsel ohne doppelte Bindung

Auftrag, Zahlung, physischer Zustand und Kalenderabgleich haben eigene Zustände. Ein Auftrag hält dieselbe Bindung über die Phasen hinweg. Die Bezeichnung „bestätigt“ beschreibt hier die Disposition. Wann ein Vertrag entsteht, bleibt im Buchungskonzept zu entscheiden.

| Ereignis | Wirkung auf die Disposition | Schutz |
|---|---|---|
| Entwurf, Vorschau, Warenkorb leeren | Keine Bindung | #11 bleibt lokal. Kein Storno über den Warenkorb. |
| Prüfanfrage | Burg und verfügbare benötigte Teile bis zu einem gemeinsamen Zeitpunkt vormerken. Prüfgrund, offene Mengen und nächste Aufgabe zeigen. | Bei fehlender Burg keine scheinbar erfolgreiche Vormerkung. Bei Teildeckung D3 anwenden. Keine Zahlungsfrist. |
| Eigenlösung auf Hartfläche | Abwahl zulassen, Rückfrage offen. Kein entferntes Set berechnen oder verdeckt blocken. | Nur nach dokumentierter Prüfung weiter. Bei geänderter Auswahl Stückliste, Termin und Preis neu prüfen. |
| Fachlich freigegeben | Vollständigkeit und Frist unter Sperre prüfen. In derselben Transaktion Bindung in die nächste Phase übernehmen, interne Erinnerungen beenden. | Keine Lücke. Erst dann ggf. eigener Zahlungstermin nach beschlossener Regel. Keine neue Zahlungsart oder Zahlungslink-Funktion voraussetzen. |
| Direkter Testweg aus #5 | Nur für vollständig prüfbare Fälle. Vor Checkout Burg und Artikel zusammen binden. | Bei Prüfgrund den direkten Weg anhalten. Bis zur Integration keine automatische Umleitung oder Kundenmail einführen. |
| Zahlung offen, pending, authorized, unbekannt oder Antwort verloren | Bindung halten und denselben Vorgang abgleichen. | Weder Browserabbruch, fehlende Rückkehr, Methodenwechsel noch ein einzelner Fehlversuch beweisen endgültiges Scheitern. Keine neue Belastung. |
| Verifiziertes paid | Bestehende Bindung als bestätigt fortführen. Bereits verarbeitet ergibt dasselbe Resultat. | Anbieter-ID, Referenz, Modus, Währung und Betrag prüfen. Später Zahlungseingang nach Freigabe ist ein Konflikt. Keine Rückeroberung des Termins. |
| Gesamtzahlung endgültig failed, canceled oder expired | Nur bei eindeutig zugeordnetem, abschließend erfolglosem Vorgang ohne andere laufende Zahlung oder Ausgabe einmalig lösen. | Unstimmigkeit sperrt Freigabe. Kundenfrist allein beendet keine laufende Zahlung. |
| Interne Frist erreicht | Nur noch offene Prüfvormerkung freigeben. Vorgang als „Frist abgelaufen – Rückmeldung offen“ führen und Peter informieren. | Keine automatische Ablehnung. Späte Zusage nur nach neuer Prüfung. Keine Freigabe laufender Zahlungen oder bestätigter Buchungen. |
| Ablehnung oder Stornowunsch | Zulässige Ablehnung vor Zahlung löst die Vormerkung. Sonst Klärfall bis autorisierter Entscheidung und Zahlungsabgleich. | Storno, Erstattung und physische Rücknahme getrennt. Ausgegebene Teile bleiben bis zur Rücknahme und Prüfung gesperrt. |
| Ausgabe, Teilrückgabe, Aufbereitung, Abschluss | Gebundene Menge unverändert bis zur tatsächlichen Freigabe oder Umbuchung auf Defekt bzw. Verlust. | Prüfung je Teilmenge. Keine Freigabe durch bloßes Mietende oder Löschen im Kalender. |

## 2 · Schnittstellen und Gleichzeitigkeit

Vorgeschlagene Verträge, keine neu bereitgestellten Endpunkte.

| Grenze | Eingabe → Ergebnis |
|---|---|
| GET /api/termine | Bestehende Tagesansicht kompatibel halten. Keinen unbekannten Zubehörbedarf als allgemeine Burgsperre ausgeben. |
| Verfügbarkeitsvorschau | Burg, Miettage, Untergrund, Extras, Übergabeart, Feierbeginn und Zeitfenster → möglich, Prüfung erforderlich, nicht verfügbar oder Daten fehlen. Intern zusätzlich Engpassintervalle und Alternativen. Kein Reservierungsversprechen. |
| POST /api/bestellen | Wiederholungsschlüssel und geprüfte Eingaben → dieselbe Referenz oder nachvollziehbarer Konflikt. Serverseitig Preis, Stückliste, Zeit und Verfügbarkeit erneut bestimmen. Keine vom Browser gelieferte Freigabe akzeptieren. |
| Interne Befehle | Bestandsbewegung, Friständerung, Entscheidung, Ausgabe, Rücknahme, Freigabe oder Storno mit Akteur, erwarteter Revision, Grund und eindeutiger Befehls-ID → neue Revision oder Konflikt. Vor Änderung Vorschau der Folgen. |
| Zahlungsadapter | Bestehende Webhook- und Statuswege aus #5 verwenden denselben Abgleich. Anbieterstatus samt geprüftem Bezug → einmalige fachliche Zustandsänderung. Keine zweite Zahlung aus der Bestandsverwaltung. |
| Hintergrundverarbeitung | Fälligkeiten, Kalenderaufträge, Benachrichtigungen und Abweichungen → protokollierter Ausgang, Folgetermin oder manuelle Aufgabe. |

**Transaktionsgrenze für die spätere Integration**

1. Derselbe Schlüssel und derselbe Inhalt liefern das vorhandene Ergebnis. Gleicher Schlüssel mit anderem Inhalt wird abgewiesen. Befehls-ID und Inhaltsprüfsumme dauerhaft eindeutig speichern. Konkurrierende Erstversuche über den eindeutigen Eintrag koordinieren.
2. Auf einer Verbindung eine kurze InnoDB-Transaktion öffnen. Betroffene Aufträge, konkrete Burgen und sämtliche alten und neuen Poolzeilen in einer festgelegten Reihenfolge je Typ und ID sperren. Auch leere Pools benötigen eine vorhandene Sperrzeile. Fehlende Stammdaten stoppen die Zusage. Nur vorhandene Buchungszeilen zu sperren würde zwei erste Buchungen durchlassen.
3. Unter den Sperren mit aktuellen sperrenden Lesezugriffen Revision, Kalenderstand, Frist, Vorgänger, Nachfolger und Kapazitätskurve neu prüfen. Bei erweitertem Sperrbedarf neu starten. Alle Schreiber einschließlich Fristablauf, manueller Korrektur und Zahlungsabgleich verwenden dasselbe Verfahren. Bei Konflikt zurückrollen und begrenzt mit derselben Befehls-ID wiederholen. Keine Teilbuchung durch technischen Fehler.
4. Auftrag in booking_objects mit Versionsprüfung, Bindungen, Journal und ausgehende Aufträge zusammen festschreiben. Dazu den Adapter aus storage.cjs später um eine verbindungsgebundene Transaktion ergänzen. Unabhängige Einzelupdates reichen nicht. Bei fehlender Kapazität kein Checkout. Eine ausdrücklich erlaubte Teilvormerkung bleibt ein einziger atomarer Prüfvorgang.
5. Erst nach Commit externe Dienste ansprechen. Nach Absturz über gespeicherte Aufträge fortsetzen. Vor einer Wiederholung unklarer externer Effekte anhand der Korrelation abgleichen. Eine Datenbanktransaktion kann weder Google noch Mollie oder SMTP zurückrollen.

**Beispiel für das Rennen** — Zwei Anfragen für Party und Clown sperren unterschiedliche Burgen, aber dieselbe Zeile des Mattenpools. Die zweite wartet. Nach der ersten Bindung sieht sie fünf freie Matten und kann sechs nicht zusagen. Bricht die erste vor Commit ab, bleiben elf. Ein erneuter Aufruf derselben Bestell-ID erhöht den Bedarf nicht.

## 3 · Interne Frist und Erinnerungen

Grundlagen aus #9 · [Vormerkung](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652344561) · [Kanäle](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652371279) · [Ausnahmen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652442498) · [Einstellungen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652455214)

- In der Vermieteransicht Standarddauer, Erinnerungsabstände, Übergaben, Logistikpuffer und getrennte Zahlungsfristen versionieren. Neue Regeln nur für neue Fälle. Sicherheitsvorgaben bleiben bindend. Frühere Vorgänge behalten ihre Werte.
- Fristvorschlag ist das frühere Ende aus Eingang plus Standarddauer und spätester organisatorisch möglicher Entscheidung. Ist bereits keine Zeit mehr übrig, dringende Klärung statt rückwirkender Sperre. Individuelle Verkürzung oder Verlängerung mit Ortszeit, alt/neu, nächsten Meldungen, Folgen für Folgetermine und Begründung. Unmögliche Verlängerung nur nach tragfähiger Neuplanung.
- Offene Vorgänge nach Fälligkeit sortieren. Eingangsmail an Peter mit Referenz, Miettermin, Grund, geschütztem Entscheidungslink und Ablauf. Konfigurierbare Stufen. Überholte Stufen zu höchstens einer dringenden Meldung bündeln. Jede Änderung erhöht die Fristversion. Aufgaben eindeutig je Vorgang, Version, Stufe, Kanal und Empfänger. Vor Versand und Freigabe Version, Zeit und offenen Zustand nochmals prüfen. Bei Gleichstand ist ab Fristende eine neue Kapazitätsprüfung erforderlich.
- Ein separater, transparenter interner Termin zum Entscheidungszeitpunkt, ohne Burgcode, Kundendetails oder Gäste. Unter Peters eigener Kalenderidentität konfigurieren oder dort wirksame Kalenderstandards nachweisen. Beim Verschieben denselben Termin aktualisieren, nach Entscheidung entfernen. Bereits zugestellte Hinweise lassen sich nicht zurückholen. Alter Link zeigt immer den aktuellen Stand. Kein zusätzlicher Push-Dienst.
- Dauerhaft fällige Aufträge unabhängig von Browser und App-Aktivität abarbeiten. Wiederanlauf holt Fälligkeiten nach. Ausfall der Verarbeitung sichtbar überwachen. Fehlgeschlagene Zustellungen erneut einplanen, unklaren Versand zuerst abgleichen. Keine pauschale Zusage einer exakt einmaligen externen Zustellung.

## 4 · Kalender, Altvorgänge und Berechtigungen

**Ziel nach gesonderter Freigabe.** Die Datenbank entscheidet über Kapazität. Google zeigt die Disposition an und meldet externe Sperren. Bis zur Umschaltung bleibt die heutige Kalenderlogik maßgeblich. Den bisherigen Schreibpfad und den neuen Versandauftrag nie gleichzeitig für denselben Vorgang aktivieren.

- Eigene Termine über ID und private Referenz zuordnen. Sie belegen keine zweite Einheit. Bei unklarer Anlage erst lesen. Änderungen nur gegen erwartetes ETag. Gelöschte oder verschobene eigene Termine als Konflikt behandeln, keine automatische Freigabe oder blinde Rückschreibung.
- Manuelle Sperren und Winterferien nach heutiger Semantik berücksichtigen. Neue manuelle Buchung ohne Stückliste sperrt betroffene Burg und löst Zuordnungsaufgabe aus. Betroffene Poolverfügbarkeit bis zur Klärung als unsicher markieren. Unbekannte Titel zur Sichtung vorlegen, keine Mengen aus Freitext ableiten. Änderungen und Löschungen erst nach Zuordnung übernehmen. Fristkalender getrennt halten.
- Kalender seitenweise abgleichen. Änderungen inklusive Absagen und Serieninstanzen verarbeiten, Fortschritt erst nach vollständiger Verarbeitung speichern. Ungültiger Synchronisationsstand erfordert vollständigen Neuabgleich in einer getrennten Sicht. Bestehende Sperren dabei behalten. Bei Ausfall, überaltertem Stand oder widersprüchlicher Zuordnung automatische Zusagen im betroffenen Bereich stoppen. Fehler mit Alter, Verantwortlichem und Wiederholungsstatus zeigen.
- Ein gleichzeitiger manueller Google-Eintrag lässt sich durch SQL-Sperren nicht ausschließen. Verbindliche Zusagen erfordern deshalb D5. Entsteht trotzdem ein Konflikt, beide Vorgänge erhalten und zur Entscheidung vorlegen. Keine stillen Überschreibungen.
- Vor einer Umstellung offene und künftige Aufträge, lokale Holds und Kalenderereignisse je Umgebung lesend abgleichen. Referenz, Zeitraum, Burg und Zahlungsstatus prüfen. Eindeutige Treffer nur einmal übernehmen. Bei unklarer historischer Ausstattung keine heutige Stückliste unterstellen. Verwaiste, doppelte, unvollständige und ungeklärte Fälle in eine Prüfliste. Bis zur Klärung konservativ sperren.
- Spätere Umstellung erst nach gesicherter Rückspielprobe, Parallelvergleich ohne Schreibwirkung, kurzer Schreibpause, letztem Differenzabgleich und Freigabe. Bei Rückkehr neue Zusagen stoppen, seit Umschaltung angefallene Buchungen und Zahlungsereignisse abgleichen und Sperren nachführen. Keine alte Sicherung über neuere Vorgänge schreiben. Bei unvollständigem Abgleich im manuellen Modus bleiben.

**Rechte gemäß [#12](https://github.com/pahlborn/huepfburg-verleih/issues/12).** Beschlossen ist individuelle Konfiguration je Person und Bereich. Folgende Aufteilung ist ein Vorschlag.

| Bereich | Erlaubnis und Grenze |
|---|---|
| Verwaltung | Eigene Konten, Peter konfiguriert einzelne Befugnisse und kann Verwaltung delegieren. Vorlagen allein verleihen keine Rechte. Rechteänderungen protokollieren und Widerruf unmittelbar prüfen. |
| Disposition | Anfragen, Fristen, Einsatzplanung und Freigaben separat schaltbar. Bestandskorrektur und Stammdatenpflege eigenständig berechtigen. Keine implizite Erstattung. |
| Helfer | Nur zugewiesener Einsatz im erlaubten Zeitraum mit notwendigen Zeit-, Orts-, Kontakt- und Packdaten. Übergabe, Rückgabe, Schaden und Fehlmenge melden. Keine fremden Aufträge, Kalkulationen, Finanzdaten, Einstellungen oder eigenständige Freigabe. |
| Finanzen und Dienste | Erstattung, Zahlungsabgleich und technische Synchronisation getrennt autorisieren. Dienste nur für ihren Zweck. |

Server prüft bei jedem Lesen und Schreiben Identität, Aktion, Objekt, Zuweisung und Zeitfenster. Standardmäßig verweigern. Keine vollständigen heutigen Kalenderbeschreibungen an Helfer freigeben. Benachrichtigungen und Links erweitern keine Rechte. Keine Kundendetails im Bestandsjournal. Personenbezug und Aufbewahrung vor Umsetzung festlegen.

**Technische Referenzen** · [InnoDB-Sperrlesevorgänge](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html) · [Nutzerbezogene Erinnerungen](https://developers.google.com/workspace/calendar/api/concepts/reminders) · [Kalenderabgleich und ungültige Synchronisationstoken](https://developers.google.com/workspace/calendar/api/guides/sync). Tatsächliche Datenbankversion, Rechte und Kalenderzugänge vor einer Umsetzung separat prüfen.
