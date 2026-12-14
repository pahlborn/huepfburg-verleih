# EP-03 · Was können wir für einen Termin zusagen?

**Entscheidungsvorlage für Peter · 14.12.2026 · [HB-DEV-005](https://github.com/pahlborn/huepfburg-verleih/issues/13)**

**Empfehlung** — Zuerst eine interne Bestandsvorschau mit geprüften Stücklisten bauen. Sie zeigt für jede Anfrage, welcher Artikel wann fehlt, welche Folgebuchung betroffen ist und bis wann Ersatz bereitstehen muss. Erst nach Abgleich der bestehenden Buchungen darf die Vorschau über Zusagen mitentscheiden. Das aktuelle System prüft Burgen nach Kalendertagen. Zwei getrennte Burgen können heute denselben Zubehörbestand beanspruchen.

[Datenmodell](technik.md) · [Buchung und Kalender](ablaeufe.md) · [Prüffälle und Arbeitspakete](abnahme.md) · [Betriebliche Beschlüsse #9](https://github.com/pahlborn/huepfburg-verleih/issues/9) · [Berechtigungen #12](https://github.com/pahlborn/huepfburg-verleih/issues/12)

## Drei Beispiele aus der Vermietung

**1. Zwei Burgen am selben Tag.** Angenommen, elf austauschbare Matten sind geprüft und verfügbar. Die Mini-Zirkus braucht fünf, die Partyburg sechs. Beide zusammen verbrauchen alle elf. Partyburg und Clown Standard brauchen zusammen zwölf. In der Vorschau steht „Eine Matte fehlt“ mit dem genauen Engpasszeitraum. Endet die Aufbereitung der ersten sechs Matten vor dem nächsten Packtermin, können dieselben sechs erneut mit. Das ist jeweils nur das Ergebnis für Matten. Fehlende Angaben zu anderen Komponenten verhindern eine Gesamtfreigabe. Elf ist ein Rechenbeispiel.

**2. Hartfläche mit eigener Absicherung.** Set 2 wird vorausgewählt. Der Kunde entfernt es, weil er eigenes Material hat. Der Preis sinkt wie bisher. Die Anfrage bleibt zur Sicherheitsprüfung offen. Die Auswahl allein belegt keine geeignete Lösung. Peter sieht den Rückfragegrund und die Entscheidungsfrist. Es läuft noch keine Zahlungsfrist. Falls nach der Klärung doch Mietzubehör gebraucht wird, müssen Bestand und Preis erneut geprüft und die Änderung abgestimmt werden.

**3. Samstag zurück, Sonntag wieder unterwegs.** Für Sonntag wurde zuerst gebucht. Am Samstag soll dieselbe Burg bis 19 Uhr vermietet werden. Auch bei Feierbeginn Sonntag 10 Uhr ist eine Einzelprüfung nötig. Muss der Sonntagskunde schon Samstag abholen, scheidet der Wechsel aus. Kommt die Burg nass zurück, zeigt die Disposition, wann sie spätestens trocken und geprüft sein muss und wen eine Verzögerung betrifft. Sie schlägt Ersatz oder eine abgestimmte Änderung vor. Keine automatische Absage.

## Was bereits feststeht

- Gemeinsame Bestände je austauschbarer Komponente. Set 1 auf Rasen empfehlen, Set 2 auf Hartfläche vorauswählen und bei geeigneter Eigenlösung abwählbar lassen. Keine zusätzliche Mietpflicht.
- Wochenendwechsel nur im Einzelfall. Samstagsrückgabe 18–20 Uhr, Feierbeginn Sonntag frühestens 10 Uhr. Lieferung und Selbstabholung bleiben möglich. Freiwillige Aufbauhilfe separat planen.
- Bei manueller Prüfung Burg und verfügbares angefragtes Zubehör gemeinsam befristet vormerken. Peter oder die von ihm bestimmte verantwortliche Person per E-Mail und Google Kalender erinnern. Betriebliche Regeln für neue Vorgänge einstellbar machen, begründete Ausnahmen pro Fall ermöglichen.
- Rechte einzeln je Person und Funktionsbereich vergeben. Keine festen Familienrollen.

## Entscheidungsstand und nächste Aufgaben

| Thema | Beschlossen oder vorgegeben | Noch zu tun |
|---|---|---|
| D1 · Bestandsaufnahme | Mengen und Austauschbarkeit müssen nachgewiesen sein. | Je Modell und Set Packlisten, Ballast, Grundausstattung und tatsächliche Bestände mit Stichtag prüfen. Bis dahin unbekannte Werte ausweisen. |
| D2 · Eigenlösung | Geeignete Eigenlösung zulässig. Keine automatische Sicherheitsfreigabe. | Rückfragen, Nachweis, Prüfer und Dokumentation festlegen. |
| [D3 · Fehlbestand](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7658106886) | Variante C mit A als Vorauswahl. Burg und verfügbare angefragte Teile gemeinsam vormerken. Berechtigte können die Bindung anpassen. Fehlmenge und Klärungsaufgabe bleiben sichtbar. | Je Fall Ergänzung durch den Kunden oder Nachkauf prüfen. Keine automatische Zusage oder Bestellung. |
| [D4 · Prüffrist](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7700749806) | Drei Tage ab Eingang als einstellbarer Standard. [Interne Meldungen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7700905042) bei Eingang und 24, 6 und 1 Stunde vor Ablauf. Danach im Regelfall wiederholt um 24 Stunden verlängern. | Betriebliche Vorlaufzeiten je Einsatz festlegen. An der Vorbereitungsgrenze gilt Entscheidung 16. |
| [D5 · Kalender](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654571785) | Variante B. Die Vermieteroberfläche führt die Disposition. Google zeigt Termine und erinnert. | Vor Umschaltung sämtliche bisherigen Belegungen und Sperren je Burg und Tag abgleichen. |
| [D6 · Berechtigungen](https://github.com/pahlborn/huepfburg-verleih/issues/12) | Einzelvergabe je Person und Funktionsbereich. Verwaltung delegierbar. | Personen, Vertretungen und konkrete Befugnisse benennen. |

## Was sich für den Betrieb ändert

**[5 · Verlängerung](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7701014718) und [6 · Vertrauensperson](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7701082423).** Bleibt die Prüfung offen, bleiben Burg und bereits vorgemerkte Teile gebunden. Nach drei Tagen verlängert sich die Prüfung erstmals um 24 Stunden, danach bei weiter ausbleibender Reaktion jeweils erneut um 24 Stunden. Je Verlängerung erhält der Kunde eine freundliche Verzögerungsmail. Peter wird bei Verlängerung sowie sechs und eine Stunde vor der nächsten Fälligkeit erinnert. An Tag vier kommt die hinterlegte Vertrauensperson hinzu. Sie erhält dadurch keine neuen Rechte. Der Miettermin bleibt unverändert.

**[7 · Kurzfristige Buchung](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7701483967).** Auch zwei Tage vor der Abholung ist eine Onlinebuchung möglich, wenn alle Prüfungen erfolgreich sind. Nur bei persönlichem Klärungsbedarf und weniger als drei Tagen Vorlauf bitten wir um Anruf. Eine wirksame Sperre bleibt verbindlich. Für bereits offene Prüfungen gilt die eigene Regel unter 16.

**[8 · Sperrart](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7701737811) und [10 · Dauer](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7702294292).** Eine Vollsperre am Samstag verhindert eine neue Miete von Freitag bis Sonntag. Bei reiner Übergabesperre ist sie möglich, wenn sämtliche Übergaben außerhalb liegen. Eine Rücknahme am Samstag scheidet dann aus. Beide Arten sind ganztägig oder stundenweise in Berliner Ortszeit möglich.

**[9 · Bestehende Buchungen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7701812039) und [11 · Serien](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7702396802).** Auch bei Konflikten lässt sich die Abwesenheit speichern. Bestätigte Buchungen bleiben bestehen. Peter sieht jeden Konflikt und erhält bis zur jeweiligen Klärung Erinnerungen. Neue kollidierende Zusagen sind gesperrt. Wiederkehrende Abwesenheiten behalten ihre Berliner Uhrzeit. Eine Ausnahme entfernt ausschließlich den gewählten Serientermin.

**Beispiel für das Telefongespräch.** Zuerst wird nur die Partyburg vorgemerkt. Später kommt ein Set hinzu. Von sechs benötigten Matten sind vier frei. Dieselbe Vormerkung hält jetzt die Burg und vier Matten. Zwei bleiben offen. Eine erneute Bearbeitung bindet keine weiteren vier. Ob kundeneigene Matten geeignet sind, muss vor der Zusage geprüft werden.

**[12 · Zeitwahl](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7702492602).** Peter legt die angebotenen Zeiten fest. Wer selbst abholt, wählt eine genaue Uhrzeit. Für die Anlieferung steht ein zweistündiges Fenster zur Wahl. In beiden Fällen kann der Kunde eine abweichende Zeit anfragen. Sie gilt erst nach Bestätigung. Für den [Rückweg gemäß Entscheidung 13](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7702576168) gilt das gleiche Prinzip. Wer selbst zurückbringt, wählt eine genaue Uhrzeit. Holt der Vermieter die Burg ab, wählt der Kunde ein zweistündiges Fenster. Auch hier sind die regulären Zeiten einstellbar und Wunschzeiten bestätigungspflichtig.

**[14 · Reguläres Storno](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7703366162) und [15 · Umbuchung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7703400902).** Bei Selbstabholung rechnen wir von der bestätigten Uhrzeit zurück. Bei Lieferung von 08:00 bis 10:00 Uhr ist 07:00 Uhr der Bezugspunkt. Für Storno zählen 14 und 3 Kalendertage, für die einmalige kostenfreie Umbuchung 7 Kalendertage zur gleichen Berliner Uhrzeit. Genau auf der Grenze gilt die günstigere Regel. Die Wetterregel bleibt separat.

**[16 · Unbeantwortete Anfrage](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7703761526).** Wenn die Vorbereitung spätestens beginnen müsste, erhält der Kunde einmal eine freundliche Anrufbitte anstelle einer weiteren Verzögerungsmail. Peter und die hinterlegte Vertrauensperson erhalten je einen internen Hinweis. Die Anfrage bleibt bis zur persönlichen Klärung offen. Keine automatische Absage, Zusage oder Verschiebung.

**[17 · Abwesenheitskonflikte](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7703811936).** Peter erhält für jeden ungelösten Konflikt zunächst wöchentlich, ab genau sieben Tagen vor dem jeweiligen Mietbeginn täglich eine Erinnerung. Bei späterer Erkennung gilt gleich der tägliche Rhythmus. Beide Intervalle sind einstellbar. Bei Mietbeginn um 08:00 Uhr wechselt der Rhythmus um 08:00 Uhr. Kunden erhalten keine Konflikthinweise. Jede Klärung beendet nur die zugehörigen Erinnerungen.

**Bei einer Umbuchung** bleibt der ursprüngliche Termin einschließlich Zubehör gesichert, bis der Ersatz vollständig verfügbar ist und der Wechsel gelingt. [PK-18 und die Abnahmefälle](abnahme.md) zeigen die Fristgrenzen.

Als ersten Schritt empfehle ich die Bestandsaufnahme D1 und eine lesende Vorschau mit fiktiven Daten. Damit lassen sich Engpässe prüfen, ohne in laufende Buchungen einzugreifen. Dieser Entwurf erteilt keine Umsetzungs- oder Betriebsfreigabe.
