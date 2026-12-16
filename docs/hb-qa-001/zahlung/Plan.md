# HB-QA-001 · Zahlungszustände M2

Vorabplan vom 13.12.2026 · DEV · nur isoliertes Modell. Separate temporäre SQLite-Datei je Fall, synthetische Eingaben, keine Dienste oder Zugangsdaten. Wiederholung mit `python3 probe.py` in diesem Ordner. Der erste Fehler bricht den Lauf mit Fehlerstatus ab. Die Kennung M2 unterscheidet diese Fälle vom früheren Referenzmodell.

Ausgangspunkt sind zwei bestätigte Buchungen A und B derselben Person. Je Buchung 419 EUR einschließlich 150 EUR Kaution, intern in Cent. Das Modell verlangt je Buchung eine exklusive Einzugserlaubnis. Antworten des Anbieters sind angenommene Eingaben. Finanzielle Wirkung bedeutet immer einen lokalen Buchungssatz.

| ID | Vorbedingung und Ereignis | Erwartung |
|---|---|---|
| PK-14-P.M2 | Getrennte Mandate, A bar, Widerruf von A bestätigt, B digital | A gesperrt, B einmal digital verbucht |
| PK-14-N.M2 | Dieselbe Mandatsreferenz für beide | Klärung, weder Einzug noch Widerruf |
| PK-23-P.M2 | Barzahlung zweimal bestätigen, Widerruf ohne Rückmeldung, Datenbank wieder öffnen | Ein Barbeleg, offener Widerruf sichtbar, kein Einzug |
| PK-23-N.M2 | Digitaler Einzug offen, Barversuch | Bar blockiert, keine Buchung bis zur Klärung |
| PK-23-N.M2-R | 50 Runden mit separaten Verbindungen, gleicher Start für Bar und Digital | Je Runde genau ein erfolgreicher Weg, nach Zahlungsabschluss je ein Buchungssatz |
| PK-24-P.M2 | Digitaler Einzug, Zahlbestätigung | Genau 419 EUR, Widerruf vorgemerkt |
| PK-24-N.M2 | Bloße Autorisierung, anschließend endgültiger Fehlschlag | Zuerst kein Barwechsel, danach Barabschluss möglich, alter Erfolg erzeugt keine zweite Verbuchung |
| PK-25-P.M2 | Rückkehr und Webhook gleichzeitig, anschließend Dublette | Ein Erfolg, ein Buchungssatz |
| PK-25-N.M2 | Falsche Referenz, Währung, Vorgang oder Betrag, danach korrekter Erfolg und spät gemeldeter Fehler | Keine falsche Verbuchung, alter Fehler öffnet Zahlung nicht erneut |
| PK-30-P.M2 | 120 EUR Kaution zurück nach 30 EUR Abzug, Abschluss zweimal | Genau eine Erstattung von 120 EUR, 299 EUR verbleiben |
| PK-30-N.M2 | 150 EUR Erstattung mit verlorener Antwort, Neustart, erneuter Startversuch, Abgleich ohne Webhook | Kein Zweitauftrag, erst nach bestätigtem Abgleich 150 EUR erstattet |
| PK-30-N.M2-F | Überhöhter Antrag, dann zulässiger Antrag mit endgültigem Fehler | Keine Auszahlung, Klärung sichtbar, kein automatisches Wiederholen |

Die Prüfung ist auf einen Einzugsversuch und eine abschließende Erstattung je Buchung begrenzt. Sie belegt keine Eignung von Mollie, Netcup, MySQL oder der vorhandenen Anwendung. Tatsächliche Doppelauszahlungen bei verlorenen Providerantworten lassen sich lokal nicht ausschließen.

## Nachtrag M2-L · vor Umsetzung

PK-24-N.M2-L · A startet digital, die Zahlung gilt als endgültig fehlgeschlagen und A zahlt daraufhin bar. Die ursprüngliche Transaktion meldet später den bestätigten Erfolg über 419 EUR. Zwei solcher Meldungen treffen gleichzeitig ein, nach erneutem Verbindungsaufbau eine weitere. Eine unpassende Transaktion vorab darf keinen Fall erzeugen.

Erwartung je Buchung und ursprünglicher Operation nach den drei passenden Erfolgsereignissen

- Genau ein dauerhafter offener Klärungsfall mit Grund, Buchung, Operationsreferenz, Centbetrag und Währung. Auslesbar als offene Arbeit nach dem Schließen aller Verbindungen.
- Weiterhin eine einzige lokale Barbuchung, kein digitaler Buchungssatz und kein Rückzahlungsauftrag. Der Widerruf bleibt vorgemerkt. Ein weiterer Einzug ist ausgeschlossen.
- Erst den neuen Fall gegen den alten Stand laufen lassen. Der fehlende Klärungsfall muss zum Fehlschlag führen. Danach im Prototyp ergänzen und den gesamten Lauf wiederholen.
