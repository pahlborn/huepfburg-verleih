# Vor dem Termin

[Kundenwege](README.md) · [Mandate und Rechnungen](mandate.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Ablauf im Zielbild** · [PK-15](#pk-15) Still prüfen → [PK-16](#pk-16) einmal erinnern → [PK-17](#pk-17) Zahlungshinweis nur bei eindeutig ungültigem Mandat in dieselbe Nachricht aufnehmen.

**Ziel V1.0.0** · Ist laut Code DEV 5165813 und TEST-02 4fa1770. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-15

**Stille Prüfung** · Verleih prüft vor Termin. Berechtigung still abfragen, Fehler intern verfolgen.

**Softwarestand** · Geplant. T−30 ist ein Vorschlag. Bei erkanntem unerwartetem Widerruf den Vermieter benachrichtigen. Bei später Erkennung nur den endgültig offenen fälligen Rest per Rechnung mit neuem Mollie-Zahlungslink abrechnen (M03/M20).

- **PK-15-P** · Bestätigte Buchung und Mandat gültig → Weder Abbuchung noch separate Mail.
- **PK-15-N** · Mandat ungültig oder Statusabfrage fehlerhaft → Interner Hinweis, technische Fehler erneut prüfen, Buchung erhalten.

[Terminerinnerung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7671644911) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-16

**Terminerinnerung** · Verleih erreicht Erinnerungszeitpunkt. Aktuelle Daten laden, eine Nachricht mit passendem Anfahrts- oder Lieferhinweis senden.

**Softwarestand** · Einstellbarer Fünf-Tage-Vorlauf beschlossen. Versandlogik geplant.

- **PK-16-P** · Fünf Tage vorher bestätigt, Mandat gültig → Eine persönliche Mail mit Details, Wetterlink und passender Anfahrt oder Lieferdaten.
- **PK-16-N** · Kurzfristige Buchung, Storno oder doppelter Zeitgeber → Keine doppelte oder veraltete Nachricht.

[Terminerinnerung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7671644911) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-17

**Zahlungshinweis** · Verleih erstellt Erinnerung. Aktuellen Mandatsstatus prüfen, optionalen Zahlungshinweis integrieren.

**Softwarestand** · Geplant. Keine eigene Erneuerungsmail und keine automatische Aufhebung.

- **PK-17-P** · Eindeutig ungültig bei Versand → Optional erneuern oder bar zahlen in derselben Mail.
- **PK-17-N** · Status unbekannt oder nach Erneuerung gültig → Kein Warnhinweis bei unklarem oder wieder gültigem Status.

[Terminerinnerung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7671644911) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
