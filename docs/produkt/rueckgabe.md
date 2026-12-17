# Rückgabe und Kaution

[Kundenwege](README.md) · [Mandate und Rechnungen](mandate.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Ablauf im Zielbild** · [PK-27](#pk-27) Rücknahme quittieren → Zustand innerhalb einer Woche prüfen → [PK-28](#pk-28) digitale oder [PK-29](#pk-29) vereinbarte Rückzahlung nach Barzahlung innerhalb dieser Woche veranlassen → [PK-30](#pk-30) Gutschrift abgleichen.

**Ziel V1.0.0** · Ist laut Code DEV 5165813 und TEST-02 4fa1770. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-27

**Rücknahme und Anschluss** · Verleih nimmt Material an. Eingang quittieren, prüfen und erst geeignete Teile freigeben.

**Softwarestand** · Mengenfreigabe und Anschlussprüfung geplant.

- **PK-27-P** · Vollständig zurück, gereinigt und geprüft → Material nach dokumentierter Prüfung wieder freigeben.
- **PK-27-N** · Verspätet, nass, defekt oder knapper Wechsel → Nächste Buchung prüfen, Bestand sperren und Verantwortliche erinnern.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A02, A05, A06, A07, A15, A32

## PK-28

**Für beide Zahlungswege (M18)** · Übersteigt der zu ersetzende Schaden die verfügbare Kaution, nur die offene Differenz in Rechnung stellen und einen neuen Mollie-Zahlungslink mitsenden. Keine neue Kartenbelastung.

**Kaution digital** · Verleih prüft digital gezahlte Kaution. Abzüge belegen und höchstens den offenen Kautionsbetrag erstatten.

**Softwarestand** · Im heutigen Checkout fehlt die Kaution. Digitale Teilerstattung geplant.

- **PK-28-P** · Beanstandungsfrei innerhalb der Prüfwoche → Teilrückzahlung nur der Kaution auf ursprüngliche Zahlung veranlassen.
- **PK-28-N** · Begründeter Abzug oder zu hohe Erstattung → Restbetrag dokumentieren, Überzahlung blockieren, Kunde erhält Abrechnung.

[Gemeinsame Zahlung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667724553) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-29

**Kaution nach Barzahlung** · Verleih prüft bar erhaltene Kaution. Rückweg vereinbaren, Empfänger prüfen und Auszahlung belegen.

**Softwarestand** · Überweisung als Rückweg ist ein Vorschlag. Festlegung offen.

- **PK-29-P** · Vereinbarter Rückweg verifiziert → Eine belegte Rückzahlung, Status und Nachricht.
- **PK-29-N** · Rückweg fehlt oder widersprüchlich → Manuell klären und erinnern, keine fremde Auszahlung.

[Gemeinsame Zahlung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667724553) und [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-30

**Erstattung nachverfolgen** · Verleih erwartet Gutschrift. Erstattungsreferenz prüfen und tatsächlichen Abschluss abgleichen.

**Softwarestand** · Nachverfolgung geplant. Zahlungseingang belegt keine Erstattung.

- **PK-30-P** · Erstattung erfolgreich abgeglichen → Ein Abschluss, Transaktion und Buchung verknüpft.
- **PK-30-N** · queued, pending, fehlende Antwort, failed oder Chargeback → Aktiv abgleichen, kein blinder neuer Auftrag, Konflikt intern sichtbar.

[Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
