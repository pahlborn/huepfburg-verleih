# Testgrenzen und Zugriff

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Ablauf im Zielbild** · [PK-31](#pk-31) Vor externen Tests die Umgebung prüfen. [PK-32](#pk-32) Vor jedem Zugriff die Berechtigung und vor jeder Änderung die betroffene Buchung prüfen.

**Ziel V1.0.0** · Ist laut Code DEV 5165813 und TEST-02 4fa1770. Die P/N-Fälle zeigen das Soll aus [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md) mit den unten genannten Präzisierungen. TC nennen vergleichbare Teilprüfungen, A die geplanten Abnahmen. ¹ Vorschlag ohne Freigabe.

## PK-31

**TEST-Isolation** · Prüfteam plant externen Schritt. Freigabe, Version, Konfiguration und alle Ziele vorab vergleichen.

**Softwarestand** · Betriebsregel. Vollständiger automatischer Schutz ist nicht belegt.

- **PK-31-P** · Freigegebene Testressourcen, Testmodus aktiv → Nur synthetische Daten und erlaubte Empfänger.
- **PK-31-N** · Falscher Modus, Kalender, Datenbank oder Postfach → Abbruch vor Außenwirkung, keine Zugangsdaten protokollieren.

[Projektregeln](../../AGENTS.md) und [Katalogentwurf](https://github.com/pahlborn/huepfburg-verleih/pull/28) · TC-Bezug TC-002, TC-030, TC-045¹ · EP-03 kein direkter Bezug

## PK-32

**Bestelländerung und Zugriff** · Verleih oder Helfer öffnet Auftrag. Einzelrecht und Version prüfen, Änderung erneut bestätigen lassen.

**Softwarestand** · Feingranulare Rechte und Änderungsablauf geplant. Warenkorbänderung allein reicht nicht.

- **PK-32-P** · Berechtigte Person aktualisiert eindeutige Buchung → Preis, Belegung und Zustimmungen erneut prüfen.
- **PK-32-N** · Nicht zugeordneter Helfer oder alter Link → Keine Einsicht, Änderung oder Belastung.

[Disposition und Beschlüsse](disposition.md) · TC-Bezug TC-004, TC-007 · EP-03 A14, A15, A25, A31, A32

---

[Kundenwege](README.md) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)
