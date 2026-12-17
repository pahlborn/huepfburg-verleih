# Übergabe, Zahlung und Zustellung

[Kundenwege](README.md) · [Mandate und Rechnungen](mandate.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Ablauf im Zielbild** · [PK-23](#pk-23) Bar oder [PK-24](#pk-24) digital → bei digitaler Zahlung [PK-25](#pk-25) Status abgleichen → [PK-26](#pk-26) Kalender und Zustellung prüfen.

**Ziel V1.0.0** · Ist laut Code DEV 5165813 und TEST-02 4fa1770. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-23

**Bar kassieren** · Kunde möchte bei Übergabe bar zahlen. Offene Einzüge ausschließen, Betrag quittieren und weitere Belastung sperren.

**Softwarestand** · Im Ziel bei Abholung oder Lieferung den Barerhalt mit Betrag, Zeitpunkt und Person erfassen, quittieren und das eigene Mandat beenden (M19). Schon bezahlte Miete niemals nochmals kassieren.

- **PK-23-P** · Kein offener Einzug, Gesamtbetrag erhalten → Eine Quittung, Einzug gesperrt, exklusives Mandat beenden.
- **PK-23-N** · Einzug läuft oder Widerruf scheitert → Bei offenem Einzug keine zweite Zahlung, bei Widerrufsfehler Sperre behalten und nachverfolgen.

[Gemeinsame Zahlung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667724553) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-24

**Digital kassieren** · Kunde zahlt digital. Gesamtstatus prüfen, Zahlung einmal zuordnen und Beleg erstellen.

**Softwarestand** · Heute Checkout vor Bestätigung ohne Kaution. TC betreffen diesen Checkout, keine spätere Sammelzahlung.

- **PK-24-P** · Übernahme, eine bestätigte Zahlung über alle Positionen → Gesamtbetrag bezahlt, Quittung, exklusives Mandat beenden.
- **PK-24-N** · Abgelehnt, pending oder nur autorisiert → Kein Bezahltstatus, Barwechsel erst nach sicherem Ende, Vertrag bleibt.

[Gemeinsame Zahlung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667724553) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug TC-009, TC-010, TC-011, TC-012, TC-013, TC-014, TC-015, TC-041¹ · EP-03 A11

## PK-25

**Rückkehr und Webhook** · Kunde kehrt zurück oder Anbieter meldet Status. Serverseitig nachlesen, mit gespeichertem Auftrag vergleichen und einmal verbuchen.

**Softwarestand** · Abgleich vorgesehen. Unabhängige externe Zustellung und Wiederanlauf separat nachweisen.

- **PK-25-P** · Webhook zuerst, Rückkehr fehlt oder wiederholt sich → Einmalige Verbuchung anhand Serverstatus, Betrag, Währung und Referenz.
- **PK-25-N** · Veraltetes Ereignis, falscher Betrag oder Speicherabbruch → Kein Zweiteinzug, keine Freigabe neuer Belegung, Abgleich mit Referenz.

[Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug TC-010, TC-014, TC-016, TC-021, TC-027, TC-028, TC-029, TC-030 · EP-03 A11, A13

## PK-26

**Kalender und Zustellung** · Verleih verarbeitet Statuswechsel. Kalender abgleichen, Zustellung je Nachricht und Empfänger prüfen.

**Softwarestand** · Kalender und Mail angebunden. Statusmails bei Ausnahmen sind Vorschläge.

- **PK-26-P** · Kalender und beide Postfächer konsistent → Ein Termin, richtige Empfänger und eindeutige Referenzen.
- **PK-26-N** · Zeitüberschreitung nach Übergabe an SMTP oder Kalender → Unklar kennzeichnen, vor Wiederholung abgleichen, keine Duplikate.

[Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug TC-031, TC-032, TC-033, TC-034, TC-035, TC-036, TC-037¹, TC-038¹, TC-039¹, TC-040¹, TC-041¹, TC-042¹ · EP-03 A10, A12, A13, A21

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
