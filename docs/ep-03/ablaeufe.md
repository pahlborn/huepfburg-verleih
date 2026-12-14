# Buchung, Fristen und Kalender

[Modell und Zeitrechnung](technik.md) · [Prüffälle](abnahme.md) · [Entscheidungen](README.md)

## 1 · Zustandswechsel ohne doppelte Bindung

Auftrag, Zahlung, physischer Zustand und Kalenderabgleich haben eigene Zustände. Ein Auftrag hält dieselbe Bindung über die Phasen hinweg. Die Bezeichnung „bestätigt“ beschreibt hier die Disposition. Wann ein Vertrag entsteht, bleibt im Buchungskonzept zu entscheiden.

| Ereignis | Wirkung auf die Disposition | Schutz |
|---|---|---|
| Entwurf, Vorschau, Warenkorb leeren | Keine Bindung | #11 bleibt lokal. Kein Storno über den Warenkorb. |
| Prüfanfrage | Burg und verfügbare angefragte Teile bis zu einem gemeinsamen Zeitpunkt vormerken. Prüfgrund, offene Mengen und nächste Aufgabe zeigen. | Bei fehlender Burg keine scheinbar erfolgreiche Vormerkung. Bei Teildeckung D3 anwenden. Keine Zahlungsfrist. |
| Eigenlösung auf Hartfläche | Abwahl zulassen, Rückfrage offen. Kein entferntes Set berechnen oder verdeckt blocken. | Nur nach dokumentierter Prüfung weiter. Bei geänderter Auswahl Stückliste, Termin und Preis neu prüfen. |
| Fachlich freigegeben | Vollständigkeit und Frist unter Sperre prüfen. In derselben Transaktion Bindung in die nächste Phase übernehmen, interne Erinnerungen beenden. | Keine Lücke. Erst dann ggf. eigener Zahlungstermin nach beschlossener Regel. Keine neue Zahlungsart oder Zahlungslink-Funktion voraussetzen. |
| Direkter Testweg aus #5 | Nur für vollständig prüfbare Fälle. Vor Checkout Burg und Artikel zusammen binden. | Bei Prüfgrund den direkten Weg anhalten. Bis zur Integration keine automatische Umleitung oder Kundenmail einführen. |
| Zahlung offen, pending, authorized, unbekannt oder Antwort verloren | Bindung halten und denselben Vorgang abgleichen. | Weder Browserabbruch, fehlende Rückkehr, Methodenwechsel noch ein einzelner Fehlversuch beweisen endgültiges Scheitern. Keine neue Belastung. |
| Verifiziertes paid | Bestehende Bindung als bestätigt fortführen. Bereits verarbeitet ergibt dasselbe Resultat. | Anbieter-ID, Referenz, Modus, Währung und Betrag prüfen. Später Zahlungseingang nach Freigabe ist ein Konflikt. Keine Rückeroberung des Termins. |
| Gesamtzahlung endgültig failed, canceled oder expired | Nur bei eindeutig zugeordnetem, abschließend erfolglosem Vorgang ohne bestätigte Buchung, andere laufende Zahlung oder Ausgabe einmalig lösen. Ein Fehlversuch bei bestehender Buchung hebt sie nicht auf. | Unstimmigkeit sperrt Freigabe. Kundenfrist allein beendet keine laufende Zahlung. |
| Interne Prüffrist erreicht | Bei weiter ausbleibender Reaktion im Regelfall die bestehende Vormerkung lückenlos um 24 Stunden verlängern. Bei jeder Fälligkeit zuerst die Vorbereitungsgrenze prüfen. | Keine Freigabe, Absage, Zusage, Zahlungsaufforderung oder Verschiebung des Miettermins allein durch Fristablauf. Vorbereitungsgrenze gesondert behandeln. |
| Ablehnung oder Stornowunsch | Zulässige Ablehnung vor Zahlung löst die Vormerkung. Sonst Klärfall bis autorisierter Entscheidung und Zahlungsabgleich. | Storno, Erstattung und physische Rücknahme getrennt. Ausgegebene Teile bleiben bis zur Rücknahme und Prüfung gesperrt. |
| Ausgabe, Teilrückgabe, Aufbereitung, Abschluss | Gebundene Menge unverändert bis zur tatsächlichen Freigabe oder Umbuchung auf Defekt bzw. Verlust. | Prüfung je Teilmenge. Keine Freigabe durch bloßes Mietende oder Löschen im Kalender. |

### Manuelle Vorgänge im führenden Kalender

[Variante C](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654649907) erlaubt berechtigten Personen drei Einstiege. Bei Einstieg aus einer Burg und einem Datum diese Werte vorbelegen. Für alle drei Wege einschließlich späterer Ergänzungen dieselbe serverseitige Konfliktprüfung und dieselben Ressourcensperren wie bei Onlineanfragen und Direktbuchungen verwenden. Eine Vorbelegung ist keine Zusage.

| Vorgang | Daten und Wirkung |
|---|---|
| Vollständige Buchung | Alle Kundendaten, Burg, Zeitraum, Übergabe und Zubehör erfassen. Vor Bindung die gesamte Belegung einschließlich Puffer prüfen. |
| Befristete Schnellreservierung | Name, Telefonnummer, Burg und Zeitraum genügen. Fehlende Angaben über einen persönlichen, dem Vorgang zugeordneten Link ergänzen. Status und Berechtigung erneut prüfen. Kein neuer Auftrag. |
| Interne Sperre | Zeitraum und betroffene Ressourcen für Wartung, Eigenbedarf oder Urlaub blockieren. Ohne Kundenbezug, Kundenkommunikation oder Zahlung. Eine bereits als Ausfall erfasste Wartung nicht zweimal abziehen. |

### Zeitwahl für Hin- und Rückweg · Entscheidungen 12–13

Peter konfiguriert reguläre Angebote in der Vermieteroberfläche. Kunden wählen für die Selbstabholung eine exakte angebotene Uhrzeit, etwa 09:30 Uhr, oder für die Anlieferung ein angebotenes zweistündiges Fenster, etwa 08:00–10:00 Uhr. Beispiele legen keine Geschäftszeiten fest. Die Auswahl durchläuft die regulären Prüfungen. Bei der Sperrprüfung auch die operative Dauer der Übergabe berücksichtigen. Ein einzelner Zeitpunkt ist kein leeres Zeitintervall.

Für den [Rückweg](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7702576168) legt Peter ebenfalls die regulären Angebote fest. Kunden wählen für die eigene Rückgabe eine exakte Uhrzeit, bei Abholung durch den Vermieter ein zweistündiges Fenster. Beide Angaben in die Prüfung der Rücknahme, der Aufbereitung und der Folgebuchung einbeziehen.

Alle vier Wege erlauben eine abweichende Wunschzeit als Anfrage. Diese als unbestätigt ausweisen, vor Annahme gegen Belegung, Sperren und Logistik prüfen und erst nach Bestätigung als vereinbart anzeigen. Eine frühere Vereinbarung bleibt bis dahin bestehen. Bei weniger als drei Tagen Vorlauf und notwendiger persönlicher Klärung um Anruf bitten. Die Bestätigung für den Hinweg bestätigt keinen offenen Rückgabewunsch und umgekehrt.

### Neue kurzfristige Anfrage · Entscheidung 7

Den Vorlauf bis zur geplanten Abholung oder Lieferung bestimmen. Bei weniger als drei Tagen bleiben die regulären Prüfungen für Verfügbarkeit, Sicherheit und Logistik bestehen. Ein freier, vollständig prüfbarer Vorgang darf online weiterlaufen. Bei echtem persönlichem Klärungsbedarf, etwa einer ungeprüften Eigenlösung, um direkten Anruf bitten. Der Anruf ist keine Freigabe. Eine kollidierende Sperre verhindert die Zusage auch telefonisch. Bei genau drei Tagen greift die Sonderbitte nicht. Bestehende Buchungen und Stornoregeln bleiben unberührt.

### Abwesenheit speichern und prüfen · Entscheidungen 8–11

1. Peter wählt Vollsperre oder reine Übergabesperre, jeweils für einen ganzen Tag oder ein Zeitfenster in Europe/Berlin. Bei Serie jedes Vorkommen einzeln behandeln. Einzelne Termine ausnehmen, ohne andere Einträge zu verändern.
2. Zwei halboffene Fenster überlappen, wenn jeder Beginn vor dem Ende des jeweils anderen liegt. Auch ein Termin, der vor der Sperre beginnt und erst währenddessen endet, kollidiert. Eine reine Randberührung belegt keine gemeinsame Zeit. Operative Puffer separat prüfen.
3. **Vollsperre** verhindert eine neue Vermietung, deren Mietzeit die Sperre schneidet. **Übergabesperre** prüft jedes Zeitfenster für Ausgabe, Lieferung, Abholung und Rücknahme. Laufende Miete darf die Abwesenheit überbrücken, wenn alle diese Vorgänge außerhalb liegen und alle übrigen Prüfungen erfüllt sind. Für fehlende Zeitangaben keine konfliktfreie Übergabe unterstellen.
4. Abwesenheit auch bei bestehenden bestätigten Buchungen speichern. Ab Speicherung die gewählte Regel bei jeder neuen Zusage erzwingen. Bestehende Buchungen und Mengen unverändert lassen. Je betroffenem Vorgang einen sichtbaren Konflikt mit Sperre, Zeitraum und betroffener Leistung führen. Peter bis zur individuellen Klärung erinnern. Keine automatische Absage, Umbuchung oder Kundenmeldung.
5. Bei paralleler Zusage und Sperre dieselbe Disposition unter Sperre erneut lesen. Ist die Zusage zuerst bestätigt, bleibt sie mit Konflikt bestehen. Ist die Abwesenheit zuerst gespeichert, kommt keine kollidierende Zusage zustande. Auch nach erfolgreicher Vorschau beim Abschluss erneut prüfen.
6. Bei Klärung oder Ausnahme nur die betroffenen Konflikte neu bewerten. Überholte Erinnerungen einzeln beenden. Unabhängige Sperren, noch offene Konflikte und bestätigte Buchungen bleiben wirksam. Eine Klärung hebt die Sperre für andere Anfragen nicht auf.

### Interne Erinnerungen an Peter · Entscheidung 17

Für jeden offenen Konflikt einzeln den Mietbeginn der betroffenen Buchung ermitteln. Die [Entscheidung zum Rhythmus](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7703811936) gilt unabhängig vom Beginn der Abwesenheit und von den Storno- und Umbuchungsfristen.

1. Vor dem Umschaltzeitpunkt wöchentlich erinnern. Sieben Tage vor Mietbeginn zur gleichen Berliner Uhrzeit beginnt einschließlich dieses Zeitpunkts der tägliche Rhythmus. Bei Anlieferung keinen Stundenabzug anwenden. Beide Intervalle sind einstellbar.
2. Keine Wochenaufgabe ab der Schwelle fortführen. Beim Wechsel die nächste Tagesfälligkeit einplanen, auch wenn der nächste Wochentermin später läge. Treffen beide Termine zusammen, nur einen Hinweis auslösen. Bei Erkennung innerhalb der letzten sieben Tage sofort täglich planen, ohne nachträgliche Wochenmeldung.
3. Vor Versand Konfliktstatus, aktuelle Planversion und bereits bearbeitete Fälligkeit prüfen. Nach einer wirksamen Umbuchung betroffene Sperren und Termine neu bewerten. Bei Klärung ausstehende Aufträge nur für diesen Konflikt beenden. Weitere Konflikte derselben Person bleiben aktiv. Weder Kunden noch Vertrauensperson erhalten diese Hinweise.

### Schnellreservierung und Fehlmenge · PK-06/07

1. [Schnellreservierung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654894024) im Gespräch anlegen. Untergrund und einzelne Extras können bereits bekannt sein oder offenbleiben. Freie Burg befristet vormerken. Für ungeklärtes Zubehör weder vorsorglich blocken noch Verfügbarkeit zusagen. Offenen Bedarf und bekannte Engpässe sofort anzeigen.
2. Beim Ergänzen über denselben Vorgang bisherige eigene Bindungen einmal aus der Vergleichsrechnung herausnehmen. Zielmengen prüfen und ersetzen, nur den Unterschied neu binden oder lösen. Die ursprüngliche Frist läuft weiter. Bei konkurrierender Änderung Revision erneut lesen. Eine durch ausdrückliche Entscheidung beendete Vormerkung nicht still reaktivieren.
3. [D3 · Variante C mit A als Vorauswahl](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7658106886). Partyburg braucht im Beispiel sechs Matten. Vier sind über den ganzen Zeitraum verfügbar. Im manuellen Prüffall standardmäßig Burg und vier Matten bis zur gemeinsamen Frist vormerken. Zwei fehlen. Berechtigte dürfen die Vormerkung nach erneuter Kapazitätsprüfung anpassen. Fehlmenge, Zuständigkeit und Klärung bleiben sichtbar. Keine automatische Vollzusage.
4. Mit dem Kunden klären, ob vier Mietmatten mit zwei eigenen Matten die konkrete Schutzfläche abdecken können. Modell und Standort prüfen. Bloße Zustimmung genügt nicht. Vereinbarte Mietmenge und kundenseitige Ergänzung getrennt dokumentieren. Eine ungeprüfte Lösung hält die Aufgabe offen. Keine automatische Preisableitung aus einer Teilmenge.
5. Bei mehr als zwei bis drei Wochen Vorlauf bevorzugt Peter Nachbeschaffung. Das ist eine einstellbare Orientierung. Maßgeblich sind erste Ausgabe, tatsächliche Lieferfrist und Eingangskontrolle, einschließlich nötiger Vorbereitung vor der Ausgabe. Bestellung bewusst auslösen. Bei Lieferverzug früh warnen, Engpass, Alternativen und spätesten Bestelltermin aktualisieren. Erst geprüfter Eingang erhöht die verfügbare Menge. Vor zusätzlicher Bindung erneut rechnen.
6. Einkauf und Prüffrist bleiben getrennt. Bei ausbleibender Reaktion bleiben die Partyburg und vier Matten über jeden regulären Verlängerungstermin hinweg gebunden. Die zwei fehlenden Matten bleiben offen. Eine Bestellwiedervorlage verlängert die Vormerkung nicht selbst. Vor zusätzlicher Bindung erneut prüfen.

### Stichtage für reguläre Stornierung und Umbuchung · Entscheidungen 14–15

Maßgeblich ist der Eingang der Erklärung. Bei Selbstabholung gilt die bestätigte Uhrzeit. Bei Anlieferung eine Stunde vom Beginn des bestätigten Lieferfensters abziehen. Alle Stichtage vom jeweiligen Bezugspunkt in Kalendertagen zur gleichen Ortszeit in Europe/Berlin zurückrechnen.

- [PK-19 · Storno](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7703366162) · Bis einschließlich des 14-Tage-Stichtags gelten 0 %, anschließend bis einschließlich des 3-Tage-Stichtags 50 %, erst danach 70 % für die reguläre Absage vor Übergabe. Der Stundenabzug erzeugt keinen zusätzlichen Stornoschluss am Liefertag. Bemessungsgrundlage und separate Wetterregel bleiben unverändert.
- [PK-18 · Umbuchung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7703400902) · Ein Eingang genau sieben Kalendertage vor dem Bezugspunkt ist fristgerecht. Die 90 Tage für den Ersatztermin zählen weiterhin ab dem ursprünglichen Miettermin. Weder Erinnerungen noch der tatsächliche Mietbeginn werden durch den Stundenabzug vorverlegt.

### Umbuchung · PK-18

[Beschluss vom 14.12.2026](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7700652825) · Einmal kostenfrei ohne Angabe von Gründen, wenn die Anfrage spätestens am unten beschriebenen Sieben-Tage-Stichtag eingeht und der Ersatztermin verfügbar ist. Die 90 Tage für den Ersatztermin zählen ab dem ursprünglich vereinbarten Miettermin. Weder Anfrage noch Bearbeitung verschieben diesen Bezugspunkt. Schlechtwetter separat behandeln.

- Vorprüfung von Anspruch, Eingang und Ersatztermin. Die Originalbindung bleibt vollständig bestehen. Verfügbarkeit von Burg, gesamtem Zubehör, Personal, Transport und Puffern am Ziel einschließlich beider Nachbartermine prüfen. D3 erlaubt hier keine automatische Teilumbuchung.
- Unmittelbar vor Abschluss unter den gemeinsamen Sperren beide Zeitpläne und die Revision erneut prüfen. Bei Überlappung die eigene Bindung einmal anrechnen. Nur bei vollständigem Erfolg in einer Transaktion die Bindungen tauschen, den Anspruch als verbraucht vermerken, Revision erhöhen und die Aktualisierung des Kalendereintrags und der Erinnerungen beauftragen.
- Fehlt am Ziel Zubehör, ist die Burg inzwischen belegt oder scheitert die Transaktion, bleiben Originaltermin, Mengen, Anspruch und Erinnerungen unverändert. Alternativen zur Abstimmung anzeigen. Identische Wiederholung liefert das bekannte Ergebnis. Ein späterer Google-Fehler löst keinen zweiten Tausch aus.

## 2 · Schnittstellen und Gleichzeitigkeit

Vorgeschlagene Verträge, keine neu bereitgestellten Endpunkte.

| Grenze | Eingabe → Ergebnis |
|---|---|
| GET /api/termine | Tagesansicht kompatibel halten. Eine stundenweise Übergabesperre darf nicht den gesamten Miettag als belegt melden. Für die endgültige Prüfung konkrete Zeiten verwenden. Keinen unbekannten Zubehörbedarf als allgemeine Burgsperre ausgeben. |
| Verfügbarkeitsvorschau | Burg, Miettage, Untergrund, Extras, Übergabeart, Feierbeginn und Zeitfenster → möglich, Prüfung erforderlich, nicht verfügbar oder Daten fehlen. Intern zusätzlich Engpassintervalle und Alternativen. Kein Reservierungsversprechen. |
| POST /api/bestellen | Wiederholungsschlüssel und geprüfte Eingaben → dieselbe Referenz oder nachvollziehbarer Konflikt. Serverseitig Preis, Stückliste, Zeit und Verfügbarkeit erneut bestimmen. Keine vom Browser gelieferte Freigabe akzeptieren. |
| Interne Befehle | Bestandsbewegung, Friständerung, Entscheidung, Ausgabe, Rücknahme, Freigabe oder Storno mit Akteur, erwarteter Revision, Grund und eindeutiger Befehls-ID → neue Revision oder Konflikt. Vor Änderung Vorschau der Folgen. |
| Zahlungsadapter | Bestehende Webhook- und Statuswege aus #5 verwenden denselben Abgleich. Anbieterstatus samt geprüftem Bezug → einmalige fachliche Zustandsänderung. Keine zweite Zahlung aus der Bestandsverwaltung. |
| Hintergrundverarbeitung | Fälligkeiten, Kalenderaufträge, Benachrichtigungen und Abweichungen → protokollierter Ausgang, Folgetermin oder manuelle Aufgabe. |

**Transaktionsgrenze für die spätere Integration**

1. Derselbe Schlüssel und derselbe Inhalt liefern das vorhandene Ergebnis. Gleicher Schlüssel mit anderem Inhalt wird abgewiesen. Befehls-ID und Inhaltsprüfsumme dauerhaft eindeutig speichern. Konkurrierende Erstversuche über den eindeutigen Eintrag koordinieren.
2. Auf einer Verbindung eine kurze InnoDB-Transaktion öffnen. Betroffene Dispositionsbereiche einschließlich Serien, Aufträge, konkrete Burgen und sämtliche alten und neuen Poolzeilen in einer festgelegten Reihenfolge je Typ und ID sperren. Auch leere Pools benötigen eine vorhandene Sperrzeile. Fehlende Stammdaten stoppen die Zusage. Nur vorhandene Buchungszeilen zu sperren würde zwei erste Buchungen durchlassen.
3. Unter den Sperren mit aktuellen sperrenden Lesezugriffen Revision, Dispositionsstand, Frist, Vorgänger, Nachfolger und Kapazitätskurve neu prüfen. Bei erweitertem Sperrbedarf neu starten. Alle Schreiber einschließlich Fristablauf, manueller Korrektur und Zahlungsabgleich verwenden dasselbe Verfahren. Bei technischem Sperrkonflikt zurückrollen und begrenzt mit derselben Befehls-ID wiederholen. Keine Teilbuchung durch technischen Fehler.
4. Auftrag in booking_objects mit Versionsprüfung, Bindungen, Journal und ausgehende Aufträge zusammen festschreiben. Dazu den Adapter aus storage.cjs später um eine verbindungsgebundene Transaktion ergänzen. Unabhängige Einzelupdates reichen nicht. Bei fehlender Kapazität kein Checkout. Die Teilvormerkung nach D3 bleibt ein einziger atomarer Prüfvorgang.
5. Erst nach Commit externe Dienste ansprechen. Nach Absturz über gespeicherte Aufträge fortsetzen. Vor einer Wiederholung unklarer externer Effekte anhand der Korrelation abgleichen. Eine Datenbanktransaktion kann weder Google noch Mollie oder SMTP zurückrollen.

**Beispiel für das Rennen** — Zwei Anfragen für Party und Clown sperren unterschiedliche Burgen, aber dieselbe Zeile des Mattenpools. Die zweite wartet. Nach der ersten Bindung sieht sie fünf freie Matten und kann sechs nicht zusagen. Im manuellen Prüffall schlägt D3 die fünf verfügbaren Matten vor. Eine bleibt offen. Bricht die erste vor Commit ab, bleiben elf. Ein erneuter Aufruf derselben Bestell-ID erhöht den Bedarf nicht.

## 3 · Interne Frist und Erinnerungen

### Erste Prüfung

Grundlagen aus #9 · [Vormerkung](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652344561) · [Kanäle](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652371279) · [Ausnahmen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652442498) · [Einstellungen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7652455214)

- In der Vermieteransicht Standarddauer, Erinnerungsabstände, Übergaben, Logistikpuffer und getrennte Zahlungsfristen versionieren. Neue Regeln nur für neue Fälle. Sicherheitsvorgaben bleiben bindend. Frühere Vorgänge behalten ihre Werte.
- [D4 · Standard sind drei Tage ab Eingang](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7700749806). Für Burg und alle vorgemerkten Teile gilt dieselbe Prüffrist. Frühere organisatorische Grenzen gesondert beachten. Während der internen Prüfung läuft keine Zahlungsfrist des Kunden. Bei manueller Friständerung Ortszeit, alt/neu, nächste Meldungen, Folgen für Folgetermine und Begründung zeigen.
- [Bestätigte interne Benachrichtigungen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7700905042) über **E-Mail und Google Kalender** an Peter oder die von ihm bestimmte verantwortliche Person. Einstellbare Standards sind die sofortige Eingangsmeldung und bei noch offener Prüfung die Erinnerungen **24 Stunden, 6 Stunden und 1 Stunde vor Ablauf**. Referenz, Miettermin, Prüfgrund, geschützter Entscheidungslink und Ablauf in Berliner Zeit. Offene Vorgänge nach Fälligkeit sortieren.
- Für den Eingang eine sofortige interne Meldung je Kanal vorsehen. Für die Vorlaufzeiten einen separaten transparenten Fristtermin zum Entscheidungszeitpunkt mit persönlichen Erinnerungen vorsehen. Keine Burgcodes, Kundendetails oder Gäste. Unter der Kalenderidentität der zuständigen Person konfigurieren und die Zustellung dort nachweisen. Der Eintrag eines Dienstkontos allein belegt keine Benachrichtigung.
- Bei Erledigung ausstehende Nachrichten und Termin sofort aufheben. Bei Änderung der Frist oder Zuständigkeit alte Aufgaben und Termine entwerten, Version erhöhen und nur offene Stufen für den richtigen Empfänger neu planen. Den Eingang nicht erneut melden. Bereits versandte Hinweise lassen sich nicht zurückholen. Alte Links zeigen nach Rechteprüfung den aktuellen Stand. Bei kurzer Restfrist als Vorschlag überholte Stufen zu höchstens einer dringenden Meldung bündeln.

### Wiederholte Verlängerung und Vertrauensperson · Entscheidungen 5–6

- **Regelfall an Tag 3.** Bleibt die Reaktion aus, den bisherigen Fälligkeitstermin um 24 Stunden verschieben und die Verlängerungsnummer erhöhen. Dazu im selben Datenbankvorgang die Frist der bestehenden Bindung fortschreiben und die neuen Nachrichten vormerken. Keine zwischenzeitliche Freigabe oder zweite Belegung. Ein verspäteter Hintergrundlauf darf keine Lücke erzeugen.
- **An Tag 4** läuft die erste Verlängerung ab. Ist die Prüfung weiterhin unbearbeitet, erneut verlängern und zusätzlich die frei konfigurierbare Vertrauensperson informieren. Entscheidend ist das Ende der ersten 24-stündigen Verlängerung, auch bei individuell abweichendem Anfangstermin. Peter erhält weiterhin seine Meldungen. Bei vorheriger Erledigung entfällt der Hinweis. Keine wiederholte automatische Eskalation an dieselbe Person bei jedem weiteren Zyklus vorsehen.
- **Jeder weitere Zyklus.** Solange die Reaktion ausbleibt und die Vorbereitungsgrenze nicht entgegensteht, jeweils um weitere 24 Stunden verlängern. Peter erhält je Zyklus per E-Mail und Google Kalender den Verlängerungshinweis und die Erinnerungen sechs und eine Stunde vor der neuen Fälligkeit. Der Verlängerungshinweis zählt zugleich als 24-Stunden-Erinnerung. Den internen Kalendertermin aktualisieren und keine zweite gleichzeitige Meldung erzeugen.
- **Je Verlängerung eine Kundenmail.** Erste Nachricht als Textvorschlag aus [Entscheidung 5](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7701014718) „Vielen Dank für Ihre Geduld. Die Prüfung Ihrer Anfrage dauert leider etwas länger als erwartet. Wir bemühen uns, Ihnen so bald wie möglich eine verbindliche Rückmeldung zu geben. Sie müssen dafür nichts weiter tun.“ Folgemeldung beispielsweise „Wir prüfen Ihre Anfrage weiterhin und melden uns, sobald wir Ihnen verbindlich antworten können. Vielen Dank für Ihre Geduld. Sie müssen nichts weiter tun.“ Keine internen Gründe, Aufgaben oder Zahlungslinks. Eingangsbestätigung und spätere Entscheidung bleiben eigene Nachrichten.
- **Rechte.** Der [Vertrauenshinweis](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7701082423) erteilt keine Berechtigung. Nur die nötigen Informationen versenden. Vor Einsicht, Übernahme und Entscheidung jeweils die individuell erteilten Rechte prüfen. Bei fehlenden Rechten verbleibt der Vorgang beim bisherigen Verantwortlichen. Ein Hinweis oder das Öffnen des Links zählt nicht als Erledigung.
- **Manuelle Bearbeitung.** Je nach Entscheidung den Zyklus beenden oder ausdrücklich neu terminieren. Überholte Fristversionen ungültig machen. Eine abgeschlossene Prüfung nie nachträglich verlängern. Interne Erinnerungen gehen zu keinem Zeitpunkt an Kunden. Die separate [Kundenerinnerung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7671644911) für bestätigte Buchungen mit fünf Tagen einstellbarem Vorlauf bei Umbuchung aktualisieren.
- **Wiederholungsschutz.** Bei jeder Fälligkeit Zustand, Version und bisherige Fälligkeit unter gemeinsamer Sperre prüfen. Nur die erste passende Ausführung schreibt die neue Version. Wiederholungen derselben Aufgabe dürfen weder eine weitere Verlängerung noch neue Versandaufträge erzeugen. Vor Zustellung Zustand, Empfänger und Gültigkeit erneut prüfen. Unklare Zustellung zuerst abgleichen, fehlgeschlagene einzeln nachholen. Ausfälle sichtbar machen. Der Planungsdienst muss unabhängig von Browser und App-Aktivität arbeiten.

### Letztmöglicher Vorbereitungsbeginn · Entscheidung 16

Die [Regel für bereits offene Prüfanfragen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7703761526) greift beim Erreichen der tatsächlichen Vorbereitungsgrenze, auch wenn die nächste reguläre Fälligkeit später liegt. Die Anrufbitte für kurzfristige Neuanfragen nach Entscheidung 7 bleibt davon unabhängig.

1. Aktuellen Stand unter Sperre lesen. Bei rechtzeitig erledigter Anfrage alle Grenzmeldungen unterdrücken. Bei weiterhin unbeantworteter Anfrage einmal in „persönliche Klärung“ wechseln. Bei zeitgleicher Fälligkeit hat dieser Übergang Vorrang vor Verlängerung und Vertrauensmeldung an Tag 4. Reguläre Aufgaben entwerten. Auch beim Wiederanlauf keine überholte Standard-Verzögerungsmail senden.
2. Einmal freundlich um telefonische Kontaktaufnahme bitten. Textvorschlag „Ihre Anfrage ist noch offen. Bitte rufen Sie uns unter [Telefonnummer] an, damit wir gemeinsam klären können, ob wir Ihren Wunschtermin noch ermöglichen können.“
3. Peter und die hinterlegte Vertrauensperson jeweils einmal intern informieren, auch wenn beide bereits frühere Zyklushinweise erhalten haben. Keine neuen Übernahmerechte. Bei Teilfehler nur den eindeutig fehlgeschlagenen Versand erneut anstoßen. Bei unklarer Zustellung zuerst abgleichen.
4. Die Anfrage und ihre bisherige Vormerkung bis zur persönlichen Klärung offen halten. Keine automatische Bestandsfreigabe, Absage, Zusage, Zahlungsaufforderung oder Verschiebung des Miettermins. Vor einer persönlichen Zusage Machbarkeit und Verfügbarkeit erneut prüfen.

## 4 · Kalender, Altvorgänge und Berechtigungen

**[D5 · Variante B](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654571785).** Nach der geprüften Umstellung ist der Dispositionskalender der Vermieteroberfläche führend. Berechtigte bearbeiten dort Buchungen, verbindliche Sperren, Zubehörmengen, Puffer, Lieferungen und Personaleinsätze. Die Datenbank prüft und speichert diese Änderungen. Google dient ausschließlich der Anzeige und persönlichen Erinnerung.

**Vor dem Wechsel** bleibt die heutige Google-Auswertung erhalten. Offene und künftige Aufträge, lokale Holds und sämtliche wirksamen Kalenderbelegungen einschließlich manueller Sperren, Serien, [ALLE] und Hüpfburg-Winterferien je Umgebung zuordnen. Referenz, Zeitraum, Burg und Zahlungsstatus prüfen. Eindeutige Treffer nur einmal übernehmen. Bei unklarer historischer Ausstattung keine heutige Stückliste unterstellen. Unklare, doppelte oder verwaiste Treffer manuell klären. Die alte und die geplante Verfügbarkeit für jede Burg und jeden Tag des Buchungshorizonts vergleichen. Auch spätere wirksame Sperren erfassen. Abweichungen einzeln begründen und freigeben lassen. Bei ungeklärten Differenzen keine Umschaltung. Den bisherigen Schreibpfad und den neuen Versandauftrag nie gleichzeitig für denselben Vorgang aktivieren.

**Nach dem Wechsel** erzeugt ein neuer manueller Google-Termin keine verbindliche Sperre. Änderungen und Löschungen in Google stornieren keine Buchung, ändern keine Disposition und geben keinen Bestand frei. Abweichungen anzeigen und aus dem führenden Stand korrigieren. Ein Terminlink öffnet den Vorgang erst nach Anmeldung und Rechteprüfung. Interne Fristerinnerungen getrennt halten.

- Eigene Termine über ID und private Referenz zuordnen. Bei unklarer Anlage erst lesen. Änderungen nur gegen erwartetes ETag. Fehler und letzten erfolgreichen Abgleich sichtbar machen. Wiederholung auf denselben Termin beziehen. Eine gestörte Anzeige verändert keine Kapazität.
- Kalender seitenweise abgleichen. Änderungen inklusive Absagen und Serieninstanzen zur Abweichungsprüfung lesen. Fortschritt erst nach vollständiger Verarbeitung speichern. Ungültiger Synchronisationsstand erfordert vollständigen Neuabgleich in einer getrennten Sicht. Kein Rückimport als Buchungsänderung.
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
