# Lagerverwaltung · Entwurf R02 und Prüfprotokoll

HB-DEV-011 · Nacharbeit R1 · EP-03 · Ziel V1.0.0 · 16.12.2026 · Atlas1-B an Atlas-0-4-Hüpfburg · zur erneuten DEV-Abnahme

[Auftrag und Befunde](https://github.com/pahlborn/huepfburg-verleih/issues/43#issuecomment-7766427896) · [PR #45](https://github.com/pahlborn/huepfburg-verleih/pull/45) · [Startanleitung](../../../../dev/lager-ui/README.md) · [Fachreferenz und U01–U04](https://github.com/pahlborn/huepfburg-verleih/blob/d5feb2f41c19c9445c4567b79ecba3721051aa4c/docs/ep-03/lagerpflege-r01.md)

## Ziel und Versionen

HB-LAG-Z01 und HB-LAG-US02 bleiben auf R01. Verbindlicher Zieltext, Freigabequelle und allgemeine Bedienmuster stehen in der [Gestaltungsreferenz R01](../README.md). HB-LAG-D01 bleibt unverändert. R02 überarbeitet die erste, noch nicht abgenommene Vermieteransicht nach den fünf Rückläufen. Anforderung, Entscheidungen und Auslieferung bleiben unverändert.

| ID | Revision | Vorgänger | Änderung und Beleg |
|---|---|---|---|
| HB-DEV-011 | R01 | 4d76319 | [Zurückgegebener Prüfstand b8c1fad](https://github.com/pahlborn/huepfburg-verleih/commit/b8c1fad42a850295d25565be7dc8ccc14aa00cce), nur Vergleich |
| HB-DEV-011 | R02 | b8c1fad | [Code, Anleitung und Gegenproben 7f9f69c](https://github.com/pahlborn/huepfburg-verleih/commit/7f9f69ca88cb662815bb3ab75afc159196dcd212), alle fünf Befunde bearbeitet |
| HB-DEV-011 | R02 | 7f9f69c | [Vier Startansichten und zehn Vergleichsbilder 4034128](https://github.com/pahlborn/huepfburg-verleih/commit/4034128f8bba9fcb39ec5b9bd083a3876e4377f0), anschließend nur dieses Protokoll |

Alle R02-Änderungen vom 16.12.2026 verantwortet Atlas1-B. Die folgenden Urteile gelten für 7f9f69c. Das in #43 verlinkte Schlussprotokoll ergänzt den unveränderlichen Beleg. Abnahme durch Atlas-0-4 und Anwenderfreigabe durch Peter stehen aus.

| Datei | SHA-256 des Offline-Neubaus mit esbuild 0.25.12 |
|---|---|
| Lagerverwaltung.html · R01 | `5c1a88d09886b7d7313b48f8e4bb994249b452c3fde2b152e6c2389e441a2099` |
| Lagerverwaltung-R02.html · R02 | `c7ce49520248f9d4b6ab22ef70ed6c5df63fca533ad2c50f249ff86fd5fd72ee` |

## Fachprüfung und Gestaltung

Atlas1-B hat beide Git-Archive neu gebaut und mit [denselben Eingaben](../../../../dev/lager-ui/rework_test.py) in Chromium 153 bei 360 × 780 px verglichen. Alle zehn Vergleichsbilder wurden bytegleich reproduziert. Die längeren Aufnahmen zeigen die gesamte Seite. [Zusatztests](../../../../dev/lager-ui/rework.test.mjs) prüfen Datumsgrenzen, Mischbestand und Prüftermine.

| Fall | Vorher | Soll und Ergebnis in R02 |
|---|---|---|
| U01/U03-R1a | [5 und 11 fehlend](a-r01.webp) nach Eintrag vom 11.06. | [Am 10.06. weiterhin 0 frei, 0 fehlend](a-r02.webp). Am 11.06. gilt der neue Nachweis. Rückwechsel, bestandene und nicht bestandene Folgeprüfung sowie ein Zeitraum über Mitternacht geprüft. |
| U03-R1b | [Korrektur +1 auf ABC zulässig](b-r01.webp) | [Vor der Übernahme abgewiesen](b-r02.webp). Zugang mit derselben Inventarnummer abgelehnt, mit DEF möglich. Bestand bleibt 1, Zugang nur im Verlauf. |
| U04-R1c | [W-01 trotz Ausmusterung im Prüfbedarf](c-r01.webp) | [W-01 herausgefiltert, Kabeltrommel weiter sichtbar](c-r02.webp). Frühere Prüfungen bleiben lesbar. Bei gemischtem Bestand lösen nur aktive Positionen Prüfbedarf aus. |
| U04-R1d | [Einsatzbereit und überfällig](d-r01.webp) | [Technischer Zustand, Prüfstatus und freie Menge getrennt](d-r02.webp). Einkauf am 15.11.2026, Prüfung am 09. bzw. 10.12.2026, Fälligkeit am 09. bzw. 10.06.2027. Kabeltrommel überfällig, Windmesser am Stichtag fällig. Bei Reparatur der Matten zeigt die Karte den ersten Engpass mit 5 und die Liste die größte Fehlmenge mit 11. |
| U03/U04-R1e | [74 × 89 px, vier Zeilen](e-r01.webp) | [332 × 44 px, eine Zeile](e-r02.webp). Die Hauptaktion erhält mobil eine eigene Zeile. Tastaturfokus, Enter und simulierte Berührung geprüft. |

**Zeitbezug** – Für den Prüfstichtag und für den Mietzeitraum wird je Position der jeweils letzte zutreffende Nachweis ausgewählt. Bei einem neuen Nachweis im Zeitraum erhält die unveränderte Vorschau ab dem betreffenden Berliner Kalendertag den neuen Stand. Die Anzeige übernimmt die von der Vorschau berechneten Zeitabschnitte. Das gilt für Prüfungen. Bewegungen bleiben eine Verlaufssimulation, Zustandswechsel bilden keine historische Bestandsführung.

**Vergleichsvorlage** – R6, neun Artikel, 10.06.2027 von 08 bis 20 Uhr Berlin, gleicher Prüfstichtag, alle Artikel, leere Suche, wie R01. [360](r6-360.webp) · [768](r6-768.webp) · [1024](r6-1024.webp) · [1366](r6-1366.webp). [Standardabläufe U01–U04](../../../../dev/lager-ui/browser_test.py) auf allen vier Breiten bestanden.

## Unabhängige Prüfung

| Prüfer | Soll und Ist · 16.12.2026 |
|---|---|
| Nova | Die Hauptaktion bleibt bei 320, 360, 541, 768, 1024 und 1366 px einzeilig, mit Tab, Enter und Touch bedienbar. Hinweise zu Engpass und Prüfstatus eindeutig. |
| LEXA | Betroffene Dialoge, Fehlermeldungen, Zustände, Prüfbezug und Mengenbeschriftungen im Vergleich beider Fassungen bei 360 × 780 px verständlich. Keine offenen Textbefunde. |
| Sentinel | Eigene U01–U04-Proben 20/20 und Zusatzproben 11/11 bestanden. Zusätzlich Folgeprüfung mit negativem Ergebnis über Mitternacht geprüft. Browserzeitzone Los Angeles, maßgeblich bleibt Berlin. |
| Argus | Ziel- und Nachweisprüfung mit eigenem Vorher-/Nachher-Versuch, Node 24 mit 10/10 und identischen Vergleichsbildern. Die fünf Rückläufe sind im geprüften Stand nachvollziehbar behoben. |

## Projektregression und Grenzen

Separater Regressionslauf gemäß [Projektanleitung](../../../../README.md). Geprüft wurden Code und Bilder, mit den beiden [Exporten aus #42](https://github.com/pahlborn/huepfburg-verleih/tree/96996c43953354f83694b1fdcc696768102fe60c/dev/lager-journal/exports). Die Vergleichsdaten blieben bis 98756b6 unverändert.

| Gruppe | Node 24.24.0 | Node 26.15.0 |
|---|---|---|
| Build, separate Typprüfung, Paket | bestanden | bestanden |
| Lager | 39/39 | 39/39 |
| Reguläre Paketsuite | 177/177 | 177/177 |
| Lokale InnoDB | 72/72 | 72/72 |
| D01 einschließlich beider Exporte | 6/6 | 6/6 |
| R1-Zusatztests | 4/4 | 4/4 |
| Python-Gruppen | 5/5 | 5/5 |

Im Vergleich mit R01 je Node-Version nach Normalisierung der Build-ID alle 149 Exportdateien, 147 Workerpfade aus 119 Blöcken und acht Paketbestandteile identisch. Kunden-CSS bytegleich zur Basis. Keine Inhalte des Klickdummys im Kundenpaket. Keine Aussage über identische unbereinigte Build-Archive.

Lokale Prüfung mit synthetischen Daten, Chromium 153 und Touchsimulation. Keine physischen Geräte, anderen Browser oder vollständige Barrierefreiheitsprüfung. Keine Änderung der gemeinsamen Berechnung. Kein Betriebszugriff, Merge, Tag oder Deployment. #42 bleibt separat. Pausierte Aufträge bleiben pausiert.
