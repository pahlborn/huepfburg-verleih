# Wie wird aus einer Auswahl eine Buchung?

**Ziel V1.0.0 · Grundstand 14.12.2026 mit [HB-DEV-007](https://github.com/pahlborn/huepfburg-verleih/issues/34) · [HB-DOK-001](https://github.com/pahlborn/huepfburg-verleih/issues/29)**

[Buchungs-Backlog](#buchungs-backlog-und-zahlungsbedingungen) · [Prozessgruppen](#sieben-wege-durch-die-prozesskarten) · [Disposition](disposition.md) · [Prüfindex](pruefindex.md)

**Eine Anfrage bestätigt den Eingang.** Erst die Prüfung durch den Verleih entscheidet über das weitere Vorgehen. **Bei der Direktbuchung** prüft der Server die Zahlung. Die Rückkehr vom Zahlungsanbieter allein bestätigt keinen Termin.

## DEV mit aktiviertem Anfrageverfahren

```mermaid
flowchart TB
  accTitle: Anfrage oder Direktbuchung
  accDescr: Eine Anfrage hält den Termin während der Prüfung. Nur bei Freigabe kann der Kunde die Zahlung starten. Danach gilt derselbe Statusabgleich wie im Direktweg.
  A[Termin und Preis prüfen] -->|Anfrage| C[Vormerkung]
  C --> D{Prüfauftrag}
  D -->|Offen| K[Erinnern und halten]
  K --> D
  D -->|Abgelehnt| L[Absage und eigene Vormerkung lösen]
  D -->|Freigegeben| M[Einladung]
  M -->|Unbenutzt abgelaufen| J[Freigeben]
  M -->|Kunde startet Zahlung| E[Checkout]
  A -->|Direkt| E[Checkout]
  E --> F{Status?}
  F -->|Bezahlt und gebucht| G[Bestätigung]
  F -->|Offen| I[Halten]
  F -->|Endgültig gescheitert| J[Freigeben]
```

**[Anfrage](auswahl.md#pk-02)** · Nach Preis- und Terminprüfung reserviert der Dienst im Kalender und stößt zwei Mails an. Es fließt kein Geld. Während der Prüfung bleibt der Termin geschützt. Nach [Freigabe](auswahl.md#pk-08) erhält der Kunde einen befristeten [Zahlungslink](auswahl.md#pk-09). Erst seine ausdrückliche Bestellung startet den Mollie-Testcheckout.

**[Direktbuchung](buchung.md#pk-10)** · Der Direktweg überspringt die interne Prüfung. Beide Wege verwenden dieselbe lokale Belegung. Der Checkout berechnet Miete, Zubehör und ggf. Lieferung. Die Kaution ist bei Übernahme fällig. Eine angebotene Zahlungsart wählen. Es geht um die tatsächliche Summe im Testmodus.

**[Rückkehr](zahlung.md#pk-25)** · Rückkehrseite und Webhook können unabhängig den Abgleich auslösen. Der Server prüft Zahlungs-ID, Referenz, Modus, EUR und Betrag. Bei offenem, reserviertem Vorgang mit gültigem Link denselben Checkout fortsetzen. Ohne zuordenbaren Vorgang Kontakt aufnehmen.

**[Abbruch](zahlung.md#pk-24)** · Ein geschlossenes Fenster oder gescheiterter Einzelversuch lässt das Gesamtergebnis offen. Erst bei aufgehobener Reservierung und endgültigem `failed`, `canceled` oder `expired` ist die Freigabe eindeutig. Dann neu auf Verfügbarkeit prüfen. Eine alte Rückmeldung darf keine neue Buchung lösen.

**[Zahlung ausstehend](zahlung.md#pk-25)** · Bei `pending`, bloßer Autorisierung oder Abrufstörung fehlt die Bestätigung. Prüfhinweis beachten, Status erneut abrufen, bei Bedarf mit Referenz nachfragen. Keine zweite Zahlung.

**[Bestätigung](buchung.md#pk-13)** · Die Rückkehrseite verlangt `paid` und „gebucht“. Der Dienst aktualisiert den Kalender und stößt Bestätigungen an beide Seiten an. Referenz und Termin prüfen. Bei spätem Zahlungseingang nach Freigabe muss der Verleih den Konflikt klären.

**[Doppelbuchungsschutz #20](https://github.com/pahlborn/huepfburg-verleih/issues/20)** · Seit `afd82b3` prüft der Dienst neben dem Kalender die gemeinsame V2-Belegung je Burg. Eine veraltete Kalenderliste allein kann keine zweite Buchung durchsetzen. [PK-04](auswahl.md#pk-04) bündelt die Gegenproben.

### Welcher Stand ist gemeint?

| Bezug | Geltungsbereich |
|---|---|
| [HB-DEV-007](https://github.com/pahlborn/huepfburg-verleih/issues/34) | Anfrageverfahren auf Basis von [afd82b3](https://github.com/pahlborn/huepfburg-verleih/tree/afd82b3). Nur DEV mit Testzahlung und getrennter Kaution. Keine Aussage über eine Bereitstellung. |
| [HB-DEV 5165813](https://github.com/pahlborn/huepfburg-verleih/tree/5165813) | Historischer Stand der übrigen Prozesskarten. [Warenkorb](../../components/booking/booking-panel.tsx) mit Einzelentfernung und bestätigtem Leeren. [Anfrage](../../worker/service.js), [Direktzahlung](../../worker/direct-payment.js) und [Rückkehr](../../app/zahlung/page.tsx) beschreiben den Code, keine Betriebsabnahme. |
| [HB-TEST-02 4fa1770](https://github.com/pahlborn/huepfburg-verleih/tree/4fa1770) | Historischer Bezug K01. Gleicher Zahlungs- und Rückkehrweg, zusätzliche Fehlerdiagnose und älterer Warenkorb. [Versionsprotokoll im Entwurf](https://github.com/pahlborn/huepfburg-verleih/blob/5c10ae7d4b5909dc1fdb6417a0ef5237807d0e02/docs/ep-02/testprotokolle/4fa1770b4b8a9ca2f30019b57b6930e495692e38.md) für Paket, Konfiguration, Komponenten und Einzelnachweise. Externe Webhook-Zustellung gesondert belegen. |
| HB-TEST-01 | Historischer Vorgänger auf demselben Host. Keine vollständige Versionszuordnung. Frühere Nachweise bleiben beim jeweiligen Lauf. |

[Umgebungsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7667912408) · Kein Zugriff auf den Betrieb für diesen Abgleich. V1.0.0 bezeichnet das Ziel, keine ausgelieferte Version.

## Buchungs-Backlog und Zahlungsbedingungen

[Gesamtkonzept für Kartenmandate](mandate.md) · [Arbeitsliste auf GitHub #57](https://github.com/pahlborn/huepfburg-verleih/issues/57) · [Testfälle und Smoke-Tests](../ep-02/mandatstests.md) · [Kundenfassung](../../app/mietbedingungen/page.tsx#L85)

| Offene Umsetzung und Prüfung | Fälle |
|---|---|
| Gültigkeit, Vorlauf, Terminwechsel und Langzeitbuchung | M01, M02, M11, M16 |
| Benachrichtigung bei Widerruf, Kartenwechsel und Erneuerung | M03–M05 |
| Fehlgeschlagener Einzug, Authentifizierung, Barwechsel und Parallelzugriff | M06–M09 |
| Storno, Preisänderung und Zustimmung | M10, M12, M17 |
| Rückbelastung, Widerrufsfehler und Erstattung | M13–M15 |
| Restrechnung für Schaden, Barvermerk und spät erkannter Widerruf | M18–M20 |
| Nichtabholung, Rechnungslink, Zahlungszuordnung und Wiederanlauf | M21–M23 |

**Mandat nur bei Übergabe.** Bei Storno, Nichtabholung, offenem Rest nach Widerruf oder ungültigem Mandat sowie berechtigten Nachforderungen erhält der Kunde eine [Rechnung mit neuem Mollie-Zahlungslink](mandate.md#rechnung-mit-neuem-zahlungslink). Er bestätigt die Zahlung selbst.

## Geplanter Ablauf

```mermaid
flowchart TB
  accTitle: Buchung und späteres Kassieren
  accDescr: Freigegebene Anfrage und Direktweg führen zur Einrichtung. Bei der Übergabe wird einmal kassiert. Nach Rückgabe und Prüfung folgt die Kautionsabrechnung.
  A[Freigabe] --> C[Mandat einrichten]
  B[Direktweg] --> C
  C -->|Ungeklärt| D[Offen halten]
  C -->|Gültig und Buchung angenommen| E[Bestätigen]
  E --> F[Erinnern]
  F --> G{Übergabe}
  G -->|Bar| H[Quittieren]
  G -->|Digital| I[Einzug prüfen]
  H --> W[Einzug sperren und eigenes Mandat beenden]
  I -->|Bezahlt| W
  I -->|Unklar| U[Persönlich abgleichen]
  I -->|Widerruf erkannt| V[Vermieter informieren]
  V -->|Fälliger Rest sicher offen| R[Rechnung erstellen]
  W --> J[Rückgabe und Prüfung]
  J --> K[Kaution abrechnen]
  K -->|Berechtigte Restforderung| R
  E -->|Storno oder Nichtabholung| P[Anspruch und Restbetrag prüfen]
  P -->|Fällig und offen| R
  R --> Z[Neuen Link mit Rechnung senden]
  Z --> Y[Kunde bestätigt Zahlung]
  Y --> X[Zahlung mit Rechnung abgleichen]
```

**Fachvorgabe** ist ein gemeinsamer Zahlungsschritt mit getrennten Positionen für Miete und Kaution. Barzahlung bleibt möglich. **Geplant** ist eine Zahlungsberechtigung (Mandat) auch für spätere Barzahler. Nach Zustimmung, wirksamer Einrichtung und Annahme folgt die Bestätigung. Vor dem Termin erinnert der Verleih einmal. Bei Übergabe kassiert er bar oder digital, nach Rückgabe prüft er das Material und rechnet die Kaution ab. Die Einrichtung über 0 € bezahlt keine Miete. Der [Kartentest](mandate.md) bestätigt den Einzelwiderruf beim Anbieter. Die Integration steht aus. Die heutigen [Mietbedingungen](../../app/mietbedingungen/page.tsx) nennen für die Kaution bar oder Überweisung. Zahlungsweg und Wortlaut vor Umstellung gemeinsam klären.

### Sieben Wege durch die Prozesskarten

| Ich möchte … | Prozessgruppe |
|---|---|
| einen Termin finden, anfragen oder vormerken | [01–09 · Auswahl, Bestand und Prüfung](auswahl.md) |
| die Buchung und die Berechtigung verstehen | [10–14 · Direktweg und Mandat](buchung.md) |
| wissen, wer vor dem Termin informiert wird | [15–17 · Erinnerungen](termin.md) |
| verschieben, absagen oder eine Nichtabholung klären | [18–22 · Änderungen und Kosten](aenderung.md) |
| kassieren oder einen Zahlungsstatus klären | [23–26 · Übergabe, Zahlung und Zustellung](zahlung.md) |
| Material zurücknehmen und die Kaution abrechnen | [27–30 · Rückgabe und Erstattung](rueckgabe.md) |
| Testgrenzen und Berechtigungen prüfen | [31–32 · Zugriff und Änderungen](zugriff.md) |

[Disposition und alle 17 Entscheidungen](disposition.md) · [Prüfindex nach TC- und A-ID](pruefindex.md)

**Leseschlüssel** · Für jede Karte gilt die dort angegebene Codefassung. P bezeichnet den regulären Fall, N eine Alternative oder Störung. Beide sind Erwartungen aus dem [Prozessentwurf #21](https://github.com/pahlborn/huepfburg-verleih/blob/598d23841deb7aebb46c39ce51b37cbedf88065f/docs/hb-qa-001/README.md), aktualisiert nach den angegebenen Entscheidungen. Sie beschreiben keine Testergebnisse. Die [EP-03-Konzeption](../ep-03/README.md) konkretisiert die Disposition. Offene technische Lösungen und Vorschläge sind keine Freigaben.

[HB-DEV-007 · Prüfablauf, Konfiguration und Rückweg](../ep-02/dev007.md)
