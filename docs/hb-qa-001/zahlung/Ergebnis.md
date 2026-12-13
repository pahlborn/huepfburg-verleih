# HB-QA-001 · Zahlungszustände M2 · Laufbericht

13.12.2026, 14:39 Europe/Berlin · Python 3.12.16 · SQLite 3.53.1 · `python3 probe.py` · Exit 0

**13 von 13 lokalen Modellfällen bestanden.** Das Zahlungsmodell verwendet echte Dateitransaktionen und öffnet für jeden Schritt eine neue Verbindung. Die Antworten der Zahlungsseite sind synthetisch. Der Fall PK-25-N wurde nach dem ersten Lauf verschärft, sodass beide Vorgänge zugleich offen sind. Alle Angaben gelten für den erneuten vollständigen Lauf.

| Kennung aus [Plan.md](Plan.md) | Beobachtung |
|---|---|
| PK-14-P/N | Exklusive Zuordnung erlaubte A bar und B digital. Dieselbe Mandatsreferenz blockierte beide zur Klärung. |
| PK-23-P/N | Genau eine Barbuchung, auch ohne Widerrufsantwort blieb die Einzugssperre bestehen. Bei laufendem Einzug blieb Bar gesperrt. |
| PK-23-N.M2-R | 50 von 50 gleichzeitigen Versuchen mit zwei Verbindungen hatten genau einen Gewinner und einen Buchungssatz. 8 Mal bar, 42 Mal digital. Die Verteilung ist zufällig. |
| PK-24-P/N | 419 EUR einmal gebucht. Autorisierung allein ließ keinen Barwechsel zu. Nach endgültigem Fehlschlag blieb es trotz altem Erfolg bei einem lokalen Barbeleg. |
| PK-24-N.M2-L | Nach Barzahlung erzeugten zwei gleichzeitige digitale Erfolgsmeldungen und eine dritte nach erneutem Verbindungsaufbau genau einen offenen Fall. Der falsche Operationsbezug blieb ohne Wirkung. Nur der Barbeleg über 419 EUR wurde verbucht. Kein Erstattungsauftrag. |
| PK-25-P/N | Zwei konkurrierende Erfolgsereignisse und eine Wiederholung ergaben eine Buchung. Abweichende Zuordnung, Vorgang, Betrag oder Währung bewirkten keine Verbuchung. |
| PK-30-P/N/N-F | Jeweils 120 oder 150 EUR einmal verrechnet. Bei fehlender Antwort blieb der Rückzahlungsauftrag offen. Erst der modellierte Abgleich schloss ihn ab. Nach Fehlschlag keine neue Auszahlung. |

**Nachtrag M2-L.** Der neue Test schlug vor Umsetzung mit Exit 1 am fehlenden offenen Klärungsfall fehl. Die Fassung mit Test vor Umsetzung hatte den SHA-256 `12e13f0e3f6e38d910112a9529660e29722127a2569d2c4cbc78ffc20aeec863`. Danach erhielt das Modell eine persistierte Operationsreferenz und eine offene Aufgabe je Buchung, Operation und Grund. Eine SQLite-Eindeutigkeitsbedingung verhindert Mehrfachanlage. Der zweite vollständige Lauf bestand einschließlich Klärungsfall.

**Grenzen.** Ein Neustart bedeutet hier Wiederöffnen der Datei, kein Prozessabsturz. Die Sperre gilt lokal für eine SQLite-Datei. SQLite serialisiert die Schreiber. Es gab keinen Test mit mehreren Servern, MySQL, Anwendung, Mollie oder echten Webhooks. Pro Buchung nur ein digitaler Versuch und eine Erstattung. Erneute Versuche brauchen eigene Operations-IDs. Der offene Klärungsfall ist aus der lokalen Datenbank abrufbar. Er löst weder Benachrichtigung noch automatische Rückzahlung aus. Eine tatsächliche Doppelbelastung beim Anbieter ist damit nicht ausgeschlossen. Der Widerruf ist nur als Status abgebildet. Keine Freigabe für Betrieb oder Implementierung.

- Plan SHA-256 `f9f16f032ccc92c4b60aed8cee2175688adeed08aaf27fbf29b8faa9505d21fa`
- Probe SHA-256 `0300891bae73a2350c7ac8d00ed624dc18b5a3a329c0facfa11b9a12b08411bc`
