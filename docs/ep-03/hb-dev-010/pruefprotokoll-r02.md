# HB-DEV-010 · Prüfprotokoll R02

16.12.2026 · Europe/Berlin · Atlas1-A · EP-03.01b · Zielversion V1.0.0 · Nacharbeit R1 zur erneuten DEV-Abnahme

[Auftrag von Atlas-0-4](https://github.com/pahlborn/huepfburg-verleih/issues/42#issuecomment-7765951978) · [Vorgänger R01](https://github.com/pahlborn/huepfburg-verleih/blob/4c16eeaad7464bb0fb687818f4eb8acc3100c408/docs/ep-03/hb-dev-010/pruefprotokoll-r01.md) · [Prüfcommit 69650dd69eb19264e74d2a9d1e9efa60fccc7da3](https://github.com/pahlborn/huepfburg-verleih/commit/69650dd69eb19264e74d2a9d1e9efa60fccc7da3) · [Anleitung R02](https://github.com/pahlborn/huepfburg-verleih/blob/69650dd69eb19264e74d2a9d1e9efa60fccc7da3/docs/ep-03/hb-dev-010/README.md)

## Ziel und Änderungsnachweis

[HB-LAG-Z01, HB-LAG-US01 und HB-LAG-D01 jeweils R01](https://github.com/pahlborn/huepfburg-verleih/blob/d5feb2f41c19c9445c4567b79ecba3721051aa4c/docs/ep-03/lagerpflege-r01.md), #39 Beschlüsse 8 und 11 sowie [physischer Bestand](https://github.com/pahlborn/huepfburg-verleih/blob/4d763199767633d3a0e633d1472caa064b707519/docs/ep-03/technik.md#L62) unverändert. Basis main 4d76319. [ATLAS-EL R02](https://github.com/pahlborn/agentarium/blob/0dfc67139e541221f3686f68c33b159e82002b89/ATLAS-ENTWICKLUNGSLEITFADEN.md) für alle Prüfrollen bestätigt.

Atlas1-A korrigierte am 16.12.2026 im bestehenden PR #44 zwei Abnahmehindernisse aus [4c16eea](https://github.com/pahlborn/huepfburg-verleih/commit/4c16eeaad7464bb0fb687818f4eb8acc3100c408). Geändert wurden [Journal](https://github.com/pahlborn/huepfburg-verleih/blob/69650dd69eb19264e74d2a9d1e9efa60fccc7da3/dev/lager-journal/journal.mjs), [Prüfmodul](https://github.com/pahlborn/huepfburg-verleih/blob/69650dd69eb19264e74d2a9d1e9efa60fccc7da3/dev/lager-journal/inspection.mjs), [Regression](https://github.com/pahlborn/huepfburg-verleih/blob/69650dd69eb19264e74d2a9d1e9efa60fccc7da3/dev/lager-journal/journal.test.mjs) und Anleitung. Dieses Folgeprotokoll dokumentiert den Code unverändert. Keine Änderung an der Vorschau, dem Adapter, den Exporten, der Oberfläche, dem Datenvertrag oder dem Auslieferungsstand.

## Reproduktion und Nachprüfung durch Atlas1-A

Alle Ergebnisse je Node 24.24.0 und 26.15.0 mit synthetischen Daten. Vor der Korrektur wurden die beiden Abläufe am bisherigen Quellstand reproduziert. Für den abschließenden Vergleich wurde dieselbe erweiterte journal.test.mjs auch mit dem alten Code in einem separaten Verzeichnis ausgeführt. Der ursprüngliche Umfang von 43 Prüfungen bestand bereits vor der Nacharbeit.

| ID | Soll | Vorher 4c16eea | Nachher 69650dd |
|---|---|---|---|
| J02-R1 | Von vier am 01.01.2027 geprüften Matten geht eine in Reparatur. Die erneute Sammelprüfung darf nur drei erfassen. | Bei Rückkehr am 02.01. waren ohne Kontrolle vier frei. | Drei frei. Nach fehlgeschlagener Gesamtprüfung null, nach bestandener Kontrolle vier. Auch nach Wiederöffnung. |
| J02-R1 Einzelstück und Defekt | Prüfung während Defekt oder Reparatur gibt nichts frei. | Einzelprüfung angenommen, nach Rückkehr ein Stück frei. Bei Teilmenge ebenfalls zu früh frei. | Einzelprüfung abgewiesen, nach Rückkehr und nach Fehlprüfung jeweils null frei, nach Erfolg eins. Defekte Teilmenge wie Reparatur. Verlust und Wiederfund bleiben abgedeckt. |
| J04-R1 | Jahresintervall mit zulässigem festen Turnus. Nach Verlust von x und Prüfung am 01.11.2027 gilt 01.01.2029. Wiederfund am 02.01.2028. Prüfung am 01.02.2028 muss den Artikeltermin fortschreiben. | x,y ergab 01.02.2029, y,x ergab 01.01.2030. Teilung konnte ebenfalls den falschen Termin liefern. | Immer 01.01.2030, auch nach Teilung, Wiederöffnung und wenn nur das zuvor verlorene Los zurück ist. |
| D01-R1 | Bedarf eins, Prüfung bestanden, Grenze zwei Vermietungen. previewAt ist maßgeblich. | Bei 0/1/2 Nutzungen über previewAt 1/1/0 frei, direkt über preview mit exportAt 0/0/0 frei. | Unverändert. Direkter Weg zeigt dreimal Fehlmenge eins. Keine zweite Berechnung in B. |
| Gesamtlauf Journal | 43 bisherige und zwölf neue Fälle | 45/55, zehn Fehler in den ergänzten Fällen | 55/55, keine übersprungen |

**Wirkung.** Nur Positionen im Zustand ready nehmen an der Prüfung teil. Der artikelbezogene Termin entsteht beim Einlesen aus den bestandenen Sammelprüfungen. Losreihenfolge und alte Teilmengentermine sind dafür unerheblich. Ein geändertes Intervall setzt den Turnus zurück, eine reine Erinnerungsänderung erhält ihn.

**Altdateien.** In den Zwischenständen blockierten alte Prüfungen während Reparatur oder Defekt sowie eine damals explizit gespeicherte falsche Fälligkeit die Wiederöffnung. Beide Befunde wurden korrigiert und mit dauerhaft ausführbaren Tests abgesichert. Der Ereignisspeicher bleibt erhalten. Eine Prüfung ohne prüfbare Stücke wirkt nicht als Nachweis. Statt einer abweichenden alten Fälligkeit gilt der berechnete Termin. Neue widersprüchliche Eingaben werden zurückgewiesen. Keine Migration realer Daten.

## Unabhängige Prüfung

Die folgenden Urteile gelten für den oben verlinkten Prüfcommit am 16.12.2026. Abgleich über Git-Blobs 26c9885 (Journal), bee5184 (Prüfmodul), a5e4a55 (Adapter) und de2a3c2 (Anleitung). Unabhängige lokale Skripte wurden getrennt von den dauerhaften Tests ausgeführt. Ergebnisse gelten je Laufzeit und werden nicht addiert.

| Prüfer | Soll und Beleg | Ist und Grenze |
|---|---|---|
| Argus | Zielbezug, Freigabe und Turnus, nur altes Los, Regelwechsel, D01, Altdaten. Lokale Läufe argusR1 und argusOld. | Vorher 4/13, danach 13/13 plus drei Regelwechsel und drei mit Altcode erzeugte Dateien, insgesamt 19/19. Alte Fälligkeit 01.02.2029 wird als 01.01.2030 ausgewertet. |
| Sentinel | Beide Fehler, Einzel- und Mengenbestand, Verlust, Ausmusterung, Teilungsrichtungen, Neustart und D01. Lokale Läufe qaR1 und qaR1legacy. | Vorher 7/13, danach 13/13 plus vier Altdateien, insgesamt 17/17. Lesen ließ die Dateien bytegleich. Journal und Lager separat erneut 94/94. |
| Nova | R1 und R6 sowie drei D01-Zustände mit nova-r1. | 5/5 vor und nach Korrektur. R1 09–14 Uhr null frei, keine Fehlmenge. R6 11–14 Uhr fehlt eine Matte, ein Ausfall, M und P. Beide JSON-Dateien bytegleich. Keine UI-Abnahme. |
| LEXA | Verständliche Erklärung von Rückkehr, Altprüfungen und Turnus in Anleitung und Meldung. | Textprüfung einschließlich Zusatz zur Altfälligkeit bestanden. Keine Funktionsprüfung. |

## Vollständige lokale Regression

Atlas1-A · 16.12.2026 · 69650dd · Ausführung gemäß [Vorgängerprotokoll](https://github.com/pahlborn/huepfburg-verleih/blob/4c16eeaad7464bb0fb687818f4eb8acc3100c408/docs/ep-03/hb-dev-010/pruefprotokoll-r01.md). Journal wiederholbar mit `node --test dev/lager-journal/*.test.mjs`.

| Prüfung | Node 24.24.0 | Node 26.15.0 |
|---|---:|---:|
| Journal, Vertrag und bestehende Gegenproben | 55/55 | 55/55 |
| Reguläre Projektprüfung | 177/177 | 177/177 |
| Lager | 39/39 | 39/39 |
| Vorschau bei 360 und 1366 px | je 44/44 | je 44/44 |
| MariaDB 11.8.9 InnoDB | 72/72 | 72/72 |
| Versand, Rechte, Parallelität und Eingabegrenzen | 32/32 | 32/32 |
| build:booking, tsc --noEmit, Paket- und Exportprüfung | bestanden | bestanden |

Chromium 153 bestand zusätzlich review-ui, cart-ui, payment-ui und planning jeweils einmal, Planung mit und ohne Leaflet. Regression mit erstem Paket unter beiden Laufzeiten. Beide Builds separat auf Ausschluss geprüft. Je 149 Exportdateien, acht reguläre Paketdateien, 147 Assetpfade und 119 entpackte Inhaltsblöcke ohne Lagerpfade, identische DEV-Dateien oder Journalmarker. Paketworker bytegleich zum jeweiligen Build. Startseite lokal HTTP 200, beide DEV-Verzeichnisse, Journalmodul und beide Exporte HTTP 404.

SHA-256 der normierten lokalen Prüfpakete vor Installation der Laufzeitabhängigkeiten

- Node 24 · 5a31c9ad14fa489186b855c5e5c4aa3011bc00a41be7c9d7124233b7317a4585
- Node 26 · 9ed17f59705d8fa9da54089babca0d9ad7f9a0482fd45b5934000d3778a0f779

**Rückgabe an Atlas-0-4.** Erneute DEV-Abnahme offen. Keine Prüfung oder Änderung von #45 im Rahmen dieser Nacharbeit. Bei reinen Nutzungsgrenzen ist previewAt erforderlich. Kein Merge, Tag, Deployment oder Zugriff auf TEST oder PROD. Keine Anwenderabnahme.
