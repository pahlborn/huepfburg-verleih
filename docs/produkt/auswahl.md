# Auswahl und Anfrage

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Ablauf im Zielbild** · [PK-01](#pk-01) Termin → [PK-05](#pk-05) Preis → [PK-06](#pk-06) Material → [PK-04](#pk-04) Konkurrenz → [PK-02](#pk-02) Anfrage → [PK-03](#pk-03) Eingang → bei Rückfragen [PK-07](#pk-07) Klärung → [PK-08](#pk-08) Entscheidung → bei Freigabe [PK-09](#pk-09) Einladung.

**Ziel V1.0.0** · Ist laut Code DEV 5165813 und TEST-02 4fa1770. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-01

**Verfügbarkeit** · Kunde wählt Burg und Zeitraum. Kalender und Sperren abfragen, freie Tage zeigen.

**Softwarestand** · Terminabfrage vorhanden. Ansehen allein hält nichts frei.

- **PK-01-P** · Freier Termin und erreichbare Dienste → Freie Auswahl, keine Reservierung.
- **PK-01-N** · DB oder Kalender nicht erreichbar → Keine Zusage, verständliche Störung, intern nachverfolgen.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-043¹ · EP-03 kein direkter Bezug

## PK-02

**Anfrage erfassen** · Kunde sendet Anfrage. Daten prüfen, Referenz vergeben, Termin vormerken.

**Softwarestand** · Kalendereintrag vorhanden. Lückenloser Schutz und identische Wiederholung bleiben Prüfbedarf.

- **PK-02-P** · Einmal gültig absenden → Eine Referenz, eine Vormerkung, kein Einzug.
- **PK-02-N** · Antwort verloren, identisch wiederholen → Gleiche Referenz, weder neue Sperre noch doppelte Mail.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-005 · EP-03 A08, A11

## PK-03

**Eingang kommunizieren** · Verleih erhält Anfrage. Eingang vom Prüfauftrag trennen, Zustellung je Empfänger verfolgen.

**Softwarestand** · Beide Versandwege angelegt. Gezieltes Nachholen gesondert absichern.

- **PK-03-P** · Beide Empfänger erreichbar → Kunde erhält Eingang, Vermieter Prüfauftrag.
- **PK-03-N** · Nur Vermietermail abgelehnt → Anfrage intern sichtbar halten und nur den eindeutig abgelehnten Versand nachholen.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-005, TC-033, TC-034 · EP-03 A10, A21

## PK-04

**Konkurrenz um Termin** · Zwei Kunden konkurrieren. Unter gemeinsamer Sperre neu prüfen, erst danach extern handeln.

**Softwarestand** · Offene Lücke nach Anfrage bei veralteter Sicht. Auch beide Reihenfolgen mit Zeitversatz prüfen.

- **PK-04-P** · Zwei unterschiedliche verfügbare Termine → Beide genau einmal reserviert.
- **PK-04-N** · Anfrage und Direktweg gleichzeitig für dieselbe Burg → Nur ein Gewinner, keine Zahlung des Verlierers.

[Abnahmehürde #20](https://github.com/pahlborn/huepfburg-verleih/issues/20) · TC-Bezug TC-003, TC-004, TC-044¹ · EP-03 A08, A20, A27, A28, A29, A30, A37, A38

## PK-05

**Preis und Warenkorb** · Kunde ändert Auswahl. Positionen aktualisieren, Rabatt und Endpreis auf dem Server prüfen.

**Softwarestand** · DEV ergänzt Entfernen und Leeren gegenüber 4fa1770. Neue Zustimmung bei Abweichung gesondert prüfen.

- **PK-05-P** · Burg, Rabatt, Zubehör und Lieferung neu berechnen → Gleicher Preis auf Formular, Beleg und Server, Kaution separat ausgewiesen.
- **PK-05-N** · Position entfernt oder Preis veraltet → Neuberechnung und erneute Zustimmung vor Weiterleitung.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-004 · EP-03 A03, A04

## PK-06

**Untergrund und Bestand** · Kunde nennt Untergrund. Set bestimmen, verfügbare Teile binden, Rest klären.

**Softwarestand** · Das [Formular](../../components/booking/booking-panel.tsx) wählt Set 1 auf Rasen und Set 2 auf Hartfläche automatisch vor. Beide sind abwählbar. Eine vollständige Mengenprüfung fehlt.

**Fachregel** · Set 1 auf Rasen empfehlen, Set 2 auf Hartfläche abwählbar vorauswählen. Die Eignung eigener Ausrüstung separat prüfen.

- **PK-06-P** · Benötigtes Material vollständig frei → Zeitraum und Stückzahl vormerken.
- **PK-06-N** · Sechs benötigt, vier frei oder eigenes Schutzmaterial → Fehlmenge und Kundenklärung, keine automatische Sicherheitsfreigabe.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A01, A02, A03, A04, A05, A17

## PK-07

**Telefon und Rückfrage** · Verleih nimmt Anruf an oder Prüfung bleibt offen. Vormerkung ergänzen, Frist überwachen, vor Vorbereitung persönlich klären.

**Softwarestand** · Schnellreservierung und Fristautomatik sind geplant. Keine Zahlungsfrist während interner Prüfung.

- **PK-07-P** · Telefonische Vormerkung mit Frist und Zuständigkeit → Bestand gehalten, Ergänzung über zugeordneten Link.
- **PK-07-N** · Interne Prüfung bleibt unbeantwortet → Vor der Vorbereitungsgrenze bei Fälligkeit um 24 Stunden verlängern und Bestand halten. An der Grenze einmal um Anruf bitten und intern informieren. Persönlich klären, Vormerkung erhalten.

[Korrektur PK-07-N](https://github.com/pahlborn/huepfburg-verleih/pull/21#issuecomment-7704632598) und [Fristen](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A09, A10, A16, A21, A22, A23, A24, A25, A26, A35, A36

## PK-08

**Entscheidung über Anfrage** · Verleih entscheidet. Berechtigung und Bestand erneut prüfen, Entscheidung einmal speichern.

**Softwarestand** · Freigabeverwaltung fehlt. TC-005 meint einen Zahlungslink, das Ziel einen Einrichtungslink.

- **PK-08-P** · Vermieter genehmigt nach erneuter Prüfung → Ein eindeutiger Link zur Einrichtung, noch kein Geldeingang.
- **PK-08-N** · Vermieter lehnt ab, parallele Freigabe → Genau eine Entscheidung, bei Ablehnung Freigabe der Ressourcen und kein aktiver Link.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-005, TC-006, TC-040¹ · EP-03 A09, A23

## PK-09

**Einladung und Frist** · Kunde öffnet Einladung. Zuordnung, Frist und laufende Zahlung prüfen, gültigen Vorgang fortsetzen.

**Softwarestand** · Einladungsweg geplant. Zahlungslink im Katalog und Einrichtung im Ziel auseinanderhalten. Konkrete Linkfrist offen.

- **PK-09-P** · Unbenutzter Link vor Frist, auch bei Zeitumstellung → Genau ein Start für richtige Buchung.
- **PK-09-N** · Abgelaufen, ersetzt, fremd oder zwei Tabs → Kein unberechtigter Zweitstart, laufende Vorgänge vor Freigabe klären.

[Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug TC-007, TC-008, TC-017, TC-018, TC-019, TC-020, TC-022, TC-036 · EP-03 A11

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
