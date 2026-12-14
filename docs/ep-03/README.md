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
| [D4 · Prüffrist](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7700749806) | Drei Tage ab Eingang als einstellbarer Standard. Bei kurzfristigen Anfragen gilt die frühere organisatorische Grenze. Begründete Einzelausnahmen möglich. [Interne Meldungen](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7700905042) bei Eingang und 24, 6 und 1 Stunde vor Ablauf sind als einstellbare Standards bestätigt. | Offen sind das weitere Vorgehen bei Ablauf ohne Entscheidung und betriebliche Vorlaufzeiten. |
| [D5 · Kalender](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654571785) | Variante B. Die Vermieteroberfläche führt die Disposition. Google zeigt Termine und erinnert. | Vor Umschaltung sämtliche bisherigen Belegungen und Sperren je Burg und Tag abgleichen. |
| [D6 · Berechtigungen](https://github.com/pahlborn/huepfburg-verleih/issues/12) | Einzelvergabe je Person und Funktionsbereich. Verwaltung delegierbar. | Personen, Vertretungen und konkrete Befugnisse benennen. |

**Beispiel für das Telefongespräch.** Zuerst wird nur die Partyburg vorgemerkt. Später kommt ein Set hinzu. Von sechs benötigten Matten sind vier frei. Dieselbe Vormerkung hält jetzt die Burg und vier Matten. Zwei bleiben offen. Eine erneute Bearbeitung bindet keine weiteren vier. Ob kundeneigene Matten geeignet sind, muss vor der Zusage geprüft werden.

**Bei einer Umbuchung** bleibt der ursprüngliche Termin einschließlich Zubehör gesichert, bis der Ersatz vollständig verfügbar ist und der Wechsel gelingt. [PK-18 und die Abnahmefälle](abnahme.md) zeigen die Fristgrenzen.

Als ersten Schritt empfehle ich die Bestandsaufnahme D1 und eine lesende Vorschau mit fiktiven Daten. Damit lassen sich Engpässe prüfen, ohne in laufende Buchungen einzugreifen. Dieser Entwurf erteilt keine Umsetzungs- oder Betriebsfreigabe.
