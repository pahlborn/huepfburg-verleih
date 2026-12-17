# Auswahl und Anfrage

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

> **Versionshinweis · 17.12.2026 · R01** · Für neue Vorgänge in [HB-DEV-020](https://github.com/pahlborn/huepfburg-verleih/issues/66) und [HB-DEV-021](https://github.com/pahlborn/huepfburg-verleih/issues/67) gilt die [Produktentscheidung vom 17.12.](https://github.com/pahlborn/huepfburg-verleih/issues/36). Die folgende Beschreibung bewahrt den bisherigen Stand, insbesondere PK-06/A04. Auf Hartfläche entfällt die Vorauswahl von Safety-Set 2. Eine unverbindliche Anfrage bewirkt keine Zahlung oder Vormerkung. Die [aktuelle Anleitung](../../dev/kalender/README.md) unterscheidet den regulären Weg von der Anfrage und beschreibt die geprüfte Übernahme.

**Ablauf im Zielbild** · [PK-01](#pk-01) Termin → [PK-05](#pk-05) Preis → [PK-06](#pk-06) Material → [PK-04](#pk-04) Konkurrenz → [PK-02](#pk-02) Anfrage → [PK-03](#pk-03) Eingang → bei Rückfragen [PK-07](#pk-07) Klärung → [PK-08](#pk-08) Entscheidung → bei Freigabe [PK-09](#pk-09) Einladung.

**Ziel V1.0.0** · DEV mit [HB-DEV-007](https://github.com/pahlborn/huepfburg-verleih/issues/34) auf Basis von `afd82b3`. Der konfigurierte Anfrageweg nutzt den Mollie-Testcheckout. Das Zielbild mit Mandat bleibt separat. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-01

**Verfügbarkeit** · Kunde wählt Burg und Zeitraum. Kalender und Sperren abfragen, freie Tage zeigen.

**Softwarestand** · Terminabfrage vorhanden. Ansehen allein hält nichts frei.

- **PK-01-P** · Freier Termin und erreichbare Dienste → Freie Auswahl, keine Reservierung.
- **PK-01-N** · DB oder Kalender nicht erreichbar → Keine Zusage, verständliche Störung, intern nachverfolgen.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-043¹ · EP-03 kein direkter Bezug

## PK-02

**Anfrage erfassen** · Kunde sendet Anfrage. Daten prüfen, Referenz vergeben, Termin vormerken.

**Softwarestand** · Dieselbe Anfrage behält ihre Referenz. Die V2-Vormerkung schützt den Termin auch bei verzögerter Kalenderanzeige.

- **PK-02-P** · Einmal gültig absenden → Eine Referenz, eine Vormerkung, kein Einzug.
- **PK-02-N** · Antwort verloren, identisch wiederholen → Gleiche Referenz, weder neue Sperre noch doppelte Mail.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-005 · EP-03 A08, A11

## PK-03

**Eingang kommunizieren** · Verleih erhält Anfrage. Eingang vom Prüfauftrag trennen, Zustellung je Empfänger verfolgen.

**Softwarestand** · Eingangsbestätigung und interner Prüfauftrag gehören zur gleichen Vormerkung. Eine Nachricht allein berechtigt niemanden zur Entscheidung. Bei unklarer SMTP-Übergabe zuerst die Zustellung klären.

- **PK-03-P** · Beide Empfänger erreichbar → Kunde erhält Eingang, Vermieter Prüfauftrag.
- **PK-03-N** · Nur Vermietermail abgelehnt → Anfrage intern sichtbar halten und nur den eindeutig abgelehnten Versand nachholen.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-005, TC-033, TC-034 · EP-03 A10, A21

## PK-04

**Konkurrenz um Termin** · Zwei Kunden konkurrieren. Unter gemeinsamer Sperre neu prüfen, erst danach extern handeln.

**Softwarestand** · Anfrage und Direktbuchung konkurrieren um dieselbe lokale Belegung je Burg. Eine Genehmigung übernimmt die Vormerkung ohne Freigabelücke. Auch bei unklarem Zahlungsstatus bleibt die Sperre wirksam.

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

**Softwarestand** · Das [Formular](../../components/booking/booking-panel.tsx) wählt Set 1 auf Rasen und Set 2 auf Hartfläche automatisch vor. Beide sind abwählbar. Entfernen und Leeren aktualisieren den Preis sofort. Der Auftrag enthält nur das gewählte Zubehör. Die gemeinsame Mengenprüfung ist noch offen.

### A04 · Eigene Absicherung auf Hartfläche

1. **Auswahl** · Ohne Set 2 wechselt eine zuvor gewählte Sofortzahlung zur Anfrage. Unter „Hinweise zum Aufstellort“ können Kunden ihre Lösung freiwillig beschreiben. Auch eine alte direkte API-Anfrage läuft durch die [Anfrageprüfung](../../worker/service.js). Bei fehlendem Prüfdienst bleibt der Zahlungsweg gesperrt.
2. **Eingang** · Die Burg wird vorgemerkt. Frist, Erinnerungen und Vorbereitung folgen [PK-07](#pk-07). Bei weniger als drei Berliner Kalendertagen bis zur geplanten Übergabe bitten wir um einen Anruf. Genau drei Tage lösen diese Bitte nicht aus. Die Vorbereitungsgrenze gilt unabhängig davon.
3. **Prüfung** · Der Vermieter sieht Untergrund, Zeitraum, Wunschzeit, Burg, Zubehör, Preis und Hinweise. Vor der Freigabe muss die berechtigte Person die Eignung der konkreten Eigenlösung ausdrücklich bestätigen. Telefonat und Text allein genügen nicht. Offenlassen und Ablehnen bleiben möglich.
4. **Entscheidung** · [PK-08](#pk-08) speichert die Entscheidung mit Bearbeiter, Serverzeit und Auswahlbezug. [PK-09](#pk-09) lädt erst danach zur Zahlung ein. Erst der ausdrückliche Zahlungsstart öffnet den Checkout. Preis, Zubehör und Belegung werden vor Freigabe und Start erneut geprüft.
5. **Änderung und Bestand** · Bereits eingereichte Vorgänge sind unveränderlich. Eine geänderte Auswahl braucht eine eigene Anfrage mit neuer Prüfung. Bestehende Belegungen bleiben geschützt. Bei abweichendem gespeicherten Stand sperrt der Server den alten Link und verwirft die Bestätigung beim nächsten Prüflauf oder Linkaufruf. Laufende Zahlungen werden weiter abgeglichen. Altreservierungen ohne Prüfablauf erscheinen nur zur persönlichen Klärung, ohne automatische Freigabe oder neue Einladung.

**Fachregel** · Set 1 auf Rasen empfehlen, Set 2 auf Hartfläche abwählbar vorauswählen. Die Eignung eigener Ausrüstung separat prüfen.

- **PK-06-P** · Benötigtes Material vollständig frei → Zeitraum und Stückzahl vormerken.
- **PK-06-N** · Sechs benötigt, vier frei oder eigenes Schutzmaterial → Fehlmenge und Kundenklärung, keine automatische Sicherheitsfreigabe.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A01, A02, A03, A04, A05, A17

## PK-07

**Telefon und Rückfrage** · Verleih nimmt Anruf an oder Prüfung bleibt offen. Vormerkung ergänzen, Frist überwachen, vor Vorbereitung persönlich klären.

**Softwarestand** · Bei der Onlineanfrage beginnt die interne Prüfung mit dem Eingang. Die Zahlungsfrist läuft erst nach Freigabe. Die telefonische Schnellreservierung bleibt ein separates Ziel.

1. Standardmäßig endet die Prüffrist nach drei Kalendertagen zur selben Berliner Ortszeit. Intern bei Eingang und standardmäßig 24, 6 und 1 Stunde vor Fälligkeit erinnern. Die Abstände sind einstellbar.
2. Bleibt die Entscheidung aus, verlängert sich die Prüfung jeweils um 24 Stunden. Je Verlängerung erhält der Kunde eine Verzögerungsmail. Der interne Verlängerungshinweis ersetzt die gleichzeitige Erinnerung. Nach der ersten erfolglosen Verlängerung die Vertrauensperson einmal einbeziehen.
3. An der Vorbereitungsgrenze hat persönliche Klärung Vorrang. Einmal um Anruf bitten und intern informieren, die Vormerkung bleibt bestehen. Eine kurzfristige Anfrage ist grundsätzlich zulässig. Details in den [Entscheidungen 4–7 und 16](disposition.md#offene-prüfung).

- **PK-07-P** · Telefonische Vormerkung mit Frist und Zuständigkeit → Bestand gehalten, Ergänzung über zugeordneten Link.
- **PK-07-N** · Interne Prüfung bleibt unbeantwortet → Vor der Vorbereitungsgrenze bei Fälligkeit um 24 Stunden verlängern und Bestand halten. An der Grenze einmal um Anruf bitten und intern informieren. Persönlich klären, Vormerkung erhalten.

[Korrektur PK-07-N](https://github.com/pahlborn/huepfburg-verleih/pull/21#issuecomment-7704632598) und [Fristen](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A09, A10, A16, A21, A22, A23, A24, A25, A26, A35, A36

## PK-08

**Entscheidung über Anfrage** · Verleih entscheidet. Berechtigung und Bestand erneut prüfen, Entscheidung einmal speichern.

**Softwarestand** · Die geschützte Vermieteransicht zeigt die Prüfaufgabe mit Zeitraum, Übergabeart, Preis, Zubehör, Konflikten, Fälligkeit und Bearbeitungsstand. Der Server prüft die Berechtigung je Person und Funktion. Bei konkurrierenden Entscheidungen zählt nur die zuerst verbindlich gespeicherte Entscheidung.

- **Freigabe in TC-005** · Preis, Belegung und Konflikte erneut prüfen. Die Vormerkung bleibt bestehen. Genau eine gültige Einladung zur Testzahlung, noch keine Buchungsbestätigung.
- **Ablehnung in TC-006** · Absage ohne Zahlung. Nur den zugehörigen Kalendertermin und die eigene Bindung lösen. Bei unklarer Kalenderwirkung die lokale Sperre bis zur Klärung behalten.
- **Zielbild** · Der Einrichtungslink für ein Mandat ist weiterhin geplant.

- **PK-08-P** · Vermieter genehmigt nach erneuter Prüfung → Ein eindeutiger Link zur Einrichtung, noch kein Geldeingang.
- **PK-08-N** · Vermieter lehnt ab, parallele Freigabe → Genau eine Entscheidung, bei Ablehnung Freigabe der Ressourcen und kein aktiver Link.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-005, TC-006, TC-040¹ · EP-03 A09, A23

## PK-09

**Einladung und Frist** · Kunde öffnet Einladung. Zuordnung, Frist und laufende Zahlung prüfen, gültigen Vorgang fortsetzen.

**Softwarestand** · Die Einladung gilt für genau eine Anfrage. Die Dauer ist konfigurierbar, Werte in den Tests sind synthetisch. Anzeige in Europe/Berlin. Die Linköffnung allein startet keine Zahlung.

| Situation | Folge im DEV-Anfrageweg |
|---|---|
| Gültig, noch unbenutzt | Erst der ausdrückliche Zahlungsstart führt zum Checkout für die Miete einschließlich gewählter Zusatzleistungen. Die Kaution bleibt separat. |
| Ersetzt oder unbenutzt ab Fristende | Kein Zahlungsstart. Ein ersetzter Link löst keine Sperre. Nach endgültigem Ablauf für eine neue Anfrage die Verfügbarkeit erneut prüfen. |
| Zahlung gestartet | Auch nach Fristende den Vorgang abgleichen. Nur einen weiterhin zahlbaren Checkout fortsetzen. Bei unklarem Ergebnis halten. |
| Verifiziert bezahlt | Bestehende Belegung als gebucht fortführen und je eine Bestätigung an Kunde und Verleih senden. |
| Endgültig erfolglos | Nur die zugehörige Bindung kontrolliert lösen. Späte Gutschriften nach Freigabe separat klären. |

[Abgleich und Zustellung](zahlung.md#pk-25) · [Isolierte Zahlungsprüfungen](../../tests/invitation-payment.mjs)

- **PK-09-P** · Unbenutzter Link vor Frist, auch bei Zeitumstellung → Genau ein Start für richtige Buchung.
- **PK-09-N** · Abgelaufen, ersetzt, fremd oder zwei Tabs → Kein unberechtigter Zweitstart, laufende Vorgänge vor Freigabe klären.

[Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug TC-007, TC-008, TC-009, TC-017, TC-018, TC-019, TC-020, TC-022, TC-036 · EP-03 A11

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
