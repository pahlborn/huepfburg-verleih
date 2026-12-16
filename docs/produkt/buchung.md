# Direktbuchung und Mandat

[Kundenwege](README.md) · [Mandate und Rechnungen](mandate.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Ablauf im Zielbild** · [PK-10](#pk-10) Direktweg oder Freigabe nach Anfrage → [PK-11](#pk-11) Karte oder [PK-12](#pk-12) PayPal → [PK-13](#pk-13) Bestätigung. Bei mehreren Aufträgen zusätzlich [PK-14](#pk-14) Zuordnung prüfen.

**Ziel V1.0.0** · Ist laut Code DEV 5165813 und TEST-02 4fa1770. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-10

**Direktbuchung** · Kunde bucht direkt. Verfügbarkeit sichern, passende Methode anbieten, Status auswerten.

**Softwarestand** · Heute sofort bezahlen. Die angebotenen Methoden belegen keine Mandatsfähigkeit.

- **PK-10-P** · Vollständig geprüfte direkte Eingabe → Direkt zur Einrichtung des Mandats ohne vorzeitige Mietzahlung.
- **PK-10-N** · Angebot geändert oder Methode nur für Sofortzahlung geeignet → Erneut prüfen, kein automatisches Umstellen auf Einzug.

[Mandatsvorbehalt](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7668596281) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug TC-001, TC-002, TC-023, TC-024, TC-025, TC-026, TC-041¹ · EP-03 A11

## PK-11

**Karte einrichten** · Kunde wählt Karte. Zustimmung einholen, Einrichtung prüfen und der Buchung zuordnen.

**Softwarestand** · Kartenzahlung betrifft heute den Mietbetrag. Einrichtung über 0 € im Mollie-Kartentest belegt, Einbindung offen.

- **PK-11-P** · Testkarte bestätigt 0 EUR → Gültige zugeordnete Berechtigung, Mietsaldo offen.
- **PK-11-N** · Abbruch oder abgewiesene Authentifizierung → Keine verbindliche Zusage und keine Stornoforderung.

[Mandatsvorbehalt](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7668596281) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-12

**PayPal einrichten** · Kunde wählt PayPal. Profil und Verfügbarkeit prüfen, Zustimmung der Referenz zuordnen.

**Softwarestand** · Verfügbarkeit der Einrichtung beim Anbieter offen. Sofortzahlung wäre kein Ersatznachweis.

- **PK-12-P** · PayPal im Profil für Erstzahlung verfügbar und bestätigt → Berechtigung zugeordnet, kein Mieteinzug.
- **PK-12-N** · Verknüpfung fehlt oder Vorgang abgebrochen → Keine Zusage, verfügbare Alternative anbieten.

[Mandatsvorbehalt](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7668596281) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-13

**Bestätigung und Kalender** · Verleih bestätigt. Status prüfen, Termin aktualisieren und beide Seiten informieren.

**Softwarestand** · Heute nach Zahlung. Im Ziel nach Annahme mit gültigem Mandat bei noch offener Miete.

- **PK-13-P** · Freigegeben, verfügbar und Mandat gültig → Ein Vertrag, ein Kalendertermin und je eine Bestätigung, Saldo offen.
- **PK-13-N** · Bestätigung ohne Mandat oder Kalenderfehler → Keine falsche Bestätigung, Konflikt sichtbar, keine zweite Buchung.

[Mandatsvorbehalt](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7668596281) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug TC-010, TC-016, TC-031, TC-032 · EP-03 A11, A12

## PK-14

**Zwei Mandate je Kunde** · Verleih schließt eine von zwei Buchungen ab. Exklusive Zuordnung prüfen, nur zugehörige Berechtigung beenden.

**Softwarestand** · Einzelwiderruf im Mollie-Kartentest belegt. Eingriff bei unklarer Zuordnung bleibt gesperrt.

- **PK-14-P** · Derselbe Kunde hat Buchungen A und B, A bar abschließen → B bleibt nach Widerruf von A nutzbar, A gesperrt.
- **PK-14-N** · A und B liefern dieselbe Mandats-ID → Kein pauschaler Widerruf, Fall zur Klärung blockieren.

[Mandatsvorbehalt](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7668596281) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
