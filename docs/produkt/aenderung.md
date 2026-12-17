# Umbuchung, Absage und Nichtabholung

[Kundenwege](README.md) · [Mandate und Rechnungen](mandate.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Ablauf im Zielbild** · [PK-18](#pk-18) Umbuchung erhält die Buchung. Bei Absage [PK-19](#pk-19) Staffel → [PK-20](#pk-20) Aufwand → [PK-21](#pk-21) Abrechnung. Bei Nichtabholung zuerst [PK-22](#pk-22) Ursache klären, dann [PK-21](#pk-21) abrechnen.

**Ziel V1.0.0** · Ist laut Code DEV 5165813 und TEST-02 4fa1770. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-18

**Umbuchung** · Kunde wünscht Ersatztermin. Frist prüfen, Ziel vollständig sichern und Original im selben Schritt tauschen.

**Softwarestand** · Fachregel beschlossen. Automatischer Tausch mit Zubehör fehlt.

- **PK-18-P** · Freier zugelassener Ersatztermin → Bestand neu prüfen, Reservierung tauschen, Erinnerung aktualisieren.
- **PK-18-N** · Ziel inzwischen belegt → Original bleibt, keine Doppelreservierung.

[Umbuchung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7703400902) und [Stichtage](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A18, A19, A34

## PK-19

**Stornostaffel** · Kunde sagt regulär ab. Eingang mit Berliner Stichtagen vergleichen und Gebühr berechnen.

**Softwarestand** · Staffel in Bedingungen. Berechnung mit Lieferbezug und Abrundung als Soll prüfen.

- **PK-19-P** · Absage genau 14 bzw. 3 Tage vor dem maßgeblichen Bezugspunkt → 0 bzw. 50 Prozent der rabattierten Miete mit Zubehör.
- **PK-19-N** · Eine Sekunde unter 14 bzw. 3 Tagen → 50 bzw. 70 Prozent, keine Kaution oder Lieferpauschale in der Basis.

[Storno und Nichtabholung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667866764) und [Stichtage](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A33

## PK-20

**Aufwand und Kulanz** · Verleih prüft Zusatzkosten. Belege und geringeren oder fehlenden Schaden berücksichtigen.

**Softwarestand** · Manuelle Prüfung vorgesehen. Kein automatischer Zuschlag.

- **PK-20-P** · Kostenpflichtige Absage mit einzeln belegtem Aufwand → Freigegebener Aufwand höchstens Lieferpreis, Nachweise berücksichtigen.
- **PK-20-N** · Doppelt erfasster oder unbelegter Aufwand → Kein automatischer Zusatzbetrag, manuelle Prüfung.

[Storno und Nichtabholung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667866764) und [Stichtage](disposition.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

## PK-21

**Storno abrechnen** · Verleih bestätigt wirksame Absage. Ressourcen lösen, Vorzahlungen verrechnen, Rest getrennt verfolgen.

**Softwarestand** · Mandatseinzug bei Storno und Nichtabholung ist ausgeschlossen. [Rechnung mit Zahlungslink](mandate.md#rechnung-mit-neuem-zahlungslink) ist vorgesehen. Zahlungsabbruch ist kein Vertragsstorno.

- **PK-21-P** · Bestätigte Stornierung und freigegebene Forderung → Storno bestätigen, Bestand freigeben und nur den offenen fälligen Rest per Rechnung mit neuem Mollie-Zahlungslink abrechnen.
- **PK-21-N** · Gültiges Mandat oder Zahlung ungeklärt → Kein Mandatseinzug. Bei ungeklärtem Status vor Rechnung und Linkversand abgleichen.

[Storno und Nichtabholung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667866764) und [Stichtage](disposition.md) · TC-Bezug kein eigener Fall · EP-03 A11

## PK-22

**Nichtabholung** · Kunde erscheint nicht. Ursache ermitteln, Ersparnis und Weitervermietung anrechnen.

**Softwarestand** · Manuelle Einzelfallprüfung gemäß Bedingungen.

- **PK-22-P** · Eigenverschulden geklärt → Miete abzüglich ersparter Aufwendungen und Wiedervermietung manuell prüfen. Nur bei fälligem Rest Rechnung mit neuem Zahlungslink senden, keine Kaution.
- **PK-22-N** · Ursache unbekannt oder Verleih verhindert → Keine automatische Belastung oder Anwendung der 70-Prozent-Stufe.

[Storno und Nichtabholung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667866764) und [Stichtage](disposition.md) · TC-Bezug kein eigener Fall · EP-03 kein direkter Bezug

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
