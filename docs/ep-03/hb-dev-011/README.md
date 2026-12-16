# Lagerverwaltung · Entwurf und Prüfprotokoll

HB-DEV-011 · R01 · 16.12.2026 · Atlas1-B für Atlas-0-4-Hüpfburg · DEV · Zielversion V1.0.0 · zur Abnahme, kein Release

[Auftrag #43](https://github.com/pahlborn/huepfburg-verleih/issues/43) · [Start und Reproduktion](../../../dev/lager-ui/README.md) · [Fachreferenz mit Ziel, Story, D01 und U01–U04](https://github.com/pahlborn/huepfburg-verleih/blob/d5feb2f41c19c9445c4567b79ecba3721051aa4c/docs/ep-03/lagerpflege-r01.md) · [ATLAS-EL R02](https://github.com/pahlborn/agentarium/blob/0dfc67139e541221f3686f68c33b159e82002b89/ATLAS-ENTWICKLUNGSLEITFADEN.md)

## Gestaltungsreferenz R01

Kapitel Lagerverwaltung · EP-03 · HB-LAG-Z01 R01 · HB-LAG-US02 R01. Ziel unverändert, Wortlaut gemäß der verlinkten Fachreferenz.

> Als Vermieter will ich Bestände je Artikel, Exemplar oder Teilmenge nachvollziehbar pflegen und erkennen, was zum gewählten Zeitpunkt einsatzbereit ist und wo im Mietzeitraum Material fehlt.

Grundlage sind Peters Freigabe vom 16.12. in #43 und die Entscheidungen aus [#39](https://github.com/pahlborn/huepfburg-verleih/issues/39) und [#36](https://github.com/pahlborn/huepfburg-verleih/issues/36). Entscheidung 10 bleibt offen. Die [Abnahme A02](../abnahme.md) und die Journalfälle J01–J04 gehören zur fachlichen Grundlage. Dieser Nachweis gilt für die Oberfläche U01–U04. Keine Entscheidung über Reservierungen, Speichern oder Integration.

**Erste Vergleichsvorlage** für spätere Vermieteransichten. Für alle Aufnahmen gilt R6 beim Öffnen, neun Artikel, keine Suche, alle Artikel, 10.06.2027 von 08 bis 20 Uhr Berlin, Prüfstichtag derselbe Tag. Chromium 153, de-DE, volle Seiten bei einfacher Pixeldichte. Vor einer Designfreigabe gibt es keine abgenommene Vorgängeransicht.

| 360 × 740 | 768 × 1024 | 1024 × 768 | 1366 × 850 |
|---|---|---|---|
| [Mobil](r6-360.webp) | [Hochformat](r6-768.webp) | [Querformat](r6-1024.webp) | [Desktop](r6-1366.webp) |

- Durchgängiger Kopf mit Beispielhinweis und Zurücksetzen. Die mobile Zusammenfassung zeigt auch bei geschlossenem Zeitraum die Auswahl.
- Bestand zum Beginn, niedrigste freie Menge und höchste Fehlmenge getrennt lesen. Text und Schraffur erklären den kritischen Abschnitt unabhängig von Farbe. Die gesamte Karte führt zum Zeitverlauf.
- Petrol für Aktionen und Fokus, Rot für Fehlmengen, Gelb für vollständig belegte Abschnitte. Systemschrift und mindestens 44 Pixel hohe Aktionsflächen. Die Liste wechselt auf schmalen Geräten zu beschrifteten Karten.
- Eine Hauptaktion pro Schritt, Feldhinweise bei fehlerhafter Eingabe, Vorschau vor Übernahme. Abbruch verwirft den Entwurf. Die Rückkehr stellt Auswahl, Suchbegriff, Fokus und Position wieder her.

## Stand und Herkunft

Alle folgenden Änderungen vom 16.12.2026 verantwortet Atlas1-B. Beide Prüfstände der Anwendung gehören zum ersten Gestaltungsentwurf. Die Annahme durch Atlas-0-4 und die Anwenderabnahme durch Peter stehen aus. Verbindlicher Übergabebeleg ist die im Issue verlinkte Fassung dieses Protokolls.

| ID | Revision | Vorgänger | Anlass, Änderung und Wirkung | Stand |
|---|---|---|---|---|
| HB-DEV-011 | R01 | [4d76319](https://github.com/pahlborn/huepfburg-verleih/commit/4d763199767633d3a0e633d1472caa064b707519), #41 | Erster lokaler Pflegeentwurf auf bestehender Vorschau. Prüfhinweise, frühe Jahreszahlen und verständliche Positionsnamen vor Erstcommit korrigiert. | [e1b8787](https://github.com/pahlborn/huepfburg-verleih/commit/e1b8787c3970ec41b1f9b88a21f92d1565180c93), ersetzt |
| HB-DEV-011 | R01 | e1b8787 | Unbeabsichtigte Tailwind-Regeln im Kundenexport. Zwei interne Bezeichner umbenannt. Gleiche Bedienung, Kunden-CSS wieder identisch. | [5ff53b8](https://github.com/pahlborn/huepfburg-verleih/commit/5ff53b8a341e328711a14904ab9f044d464113de), geprüfter Code |
| HB-LAG-US02 | R01 | 5ff53b8, erster Bildnachweis | Startanleitung, automatisierte Bedienprobe und Vergleichsbilder hinzugefügt. Keine Änderung der Oberfläche. | [123e25d](https://github.com/pahlborn/huepfburg-verleih/commit/123e25d2b67ddc0796b0fb66be0a9cf45c5f77f5), Nachweise |
| HB-LAG-D01 | R01 | d5feb2f | Unverändert übernommen. Abgleich mit den [Exporten aus #42](https://github.com/pahlborn/huepfburg-verleih/tree/96996c43953354f83694b1fdcc696768102fe60c/dev/lager-journal/exports). | R1 und R6 bestanden |

## Fachprüfung und unabhängige Gegenproben

Alle Urteile betreffen den obigen Code 5ff53b8, Entwurf R01. Der eigenständige Neubau mit esbuild 0.25.12 ergibt für Lagerverwaltung.html SHA-256 `5c1a88d09886b7d7313b48f8e4bb994249b452c3fde2b152e6c2389e441a2099`. Atlas1-B hat [Vertrag](../../../dev/lager-ui/contract.test.mjs) und [Browserabläufe](../../../dev/lager-ui/browser_test.py) mit den vier Bildbreiten geprüft. Die getrennten Gegenproben von Sentinel nutzten eine eigene Testfolge.

| Fall | Soll | Ist bei Atlas1-B und Sentinel |
|---|---|---|
| U01 | Engpass erklären, Ausgangsliste erhalten | R1 von 09–14 Uhr null frei, keine Fehlmenge. R6 von 11–14 Uhr genau eine Matte zu wenig. Mini-Zirkus 5, Partyburg 6, zusätzlich 1 defekt. Zurück erhält Suche, Auswahl, Fokus und Position. |
| U02 | Beide Artikelarten pflegen und abbrechen | Anlage, Änderung, eigene Nummern, Zuordnung und Platzverteilung gelungen. Doppelte Nummern und falsche Summe abgewiesen. Abbruch ohne Übernahme. |
| U03 | Eingaben prüfen, bestätigen, zurücksetzen | Abgang mit Grund und Datum im Verlauf sichtbar. Prüfung und Zustand getrennt. Zurücksetzen abgebrochen und bestätigt, Neuladen stellt R6 wieder her. |
| U04 | Unbekannt, null, defekt, fällig und überfällig unterscheidbar, Bedienung ohne Hover | Fünf Textzustände getrennt. Tastaturfokus und Touchsimulation bestanden. Keine seitlich abgeschnittenen Aktionen in den geprüften Abläufen. |

- **Sentinel** prüfte 20/20 Fälle in Chromium 153.0.8010.0 und Playwright 1.62, vier Breiten bei 660 px Höhe, Browserzeit Los Angeles. Berliner Zeitwechsel, Abbruch, Überentnahme und leere Gründe zusätzlich geprüft. Keine externen Anfragen oder Seitenfehler. Der ursprünglich blockierende Datumstest mit 0202 und 1800 wird vor Übernahme abgewiesen, anschließende Korrektur gelingt.
- **Nova** prüfte 20 Ansichten bei vier Breiten. R6, R1, Detail, Rückkehr und Anlage per Tastatur oder emulierter Berührung erreichbar. Kein horizontaler Überlauf. Gegen e1b8787 waren 19 Bilder pixelgleich, beim Anlagedialog wichen zwei Pixelzeilen im abgedunkelten Hintergrund ab.
- **LEXA** prüfte Bedienung und Fehlertexte. Sechs Dialoge und sieben Meldungen auf e1b8787, vollständiger Änderungsvergleich und erneute Stichproben auf 5ff53b8. Ausfalldatum, Prüfbezug, Korrekturhinweise und Simulation verständlich.
- **Argus** meldete im ersten Arbeitsstand eine falsche Belegungsanzeige am 02.12.2027, eine Positionsreferenz für einen simulierten Zugang und frühe Jahreszahlen. Die Liste kennzeichnet fehlende Einsatzfähigkeit, neue Bewegungen bleiben getrennte Entwürfe und die vorhandene Datumsprüfung greift vor Bestätigung. Das unabhängige Schlussurteil folgt im Rücklauf zu #43.

**Grenzen** – Die Ausgangsdaten entsprechen D01 für die verglichenen Fälle. Lagerplatzbezeichnung, Bewegungsnummer, Grund und Prüfintervall wurden an A angeglichen. Zusätzliche Artikel und Zuordnungen sind lokale Beispiele. Die Oberfläche ruft die unveränderte Funktion preview auf. Bewegungen simulieren ausschließlich den Verlauf. Keine Bestandsfortschreibung, keine dauerhafte Historie, kein Export veränderter Daten. Keine physischen Geräte, weiteren Browser oder vollständige Barrierefreiheitsprüfung.

## Regression und Auslieferungsabgleich

Separater Regressionsprüfer, Soll gemäß [Projektanleitung](../../../README.md). Je Laufzeit lokaler Build, gesonderte Typprüfung, Paketprüfung, synthetische Dienste und temporäre lokale InnoDB. Voller Durchlauf auf 5ff53b8 mit Browserprüfung und Bildern, danach zusätzlicher Build mit Anleitung auf 123e25d.

| Prüfung | Node 24.24.0 | Node 26.15.0 |
|---|---|---|
| Build, tsc, Paket | bestanden | bestanden |
| Bestehende Lagerfälle | 39/39 | 39/39 |
| Reguläre Paketsuite | 177/177 | 177/177 |
| InnoDB | 72/72 | 72/72 |
| Python-Gruppen Lager, Warenkorb, Zahlung, Planung und Review | 5/5 | 5/5 |
| Neue D01-Prüfungen mit beiden Exporten | 6/6 | 6/6 |

Je Laufzeit 147 Workerpfade aus 119 entpackten Blöcken kontrolliert. Keine Dummy-Inhalte im Kundenexport oder Paket. CSS bytegleich zur Basis. Nach Ersetzen der variablen Build-ID innerhalb derselben Node-Version stimmen die 149 Exportdateien, 147 Workerpfade und acht Paketbestandteile beim Wiederholungsbuild mit dem Regressionslauf überein. Kein Anspruch auf identische Roharchive über verschiedene Builds.

Kein Eingriff in gemeinsame Dateien, fremde Branches oder Auslieferungen. Letzter dokumentierter TEST-Stand HB-TEST-03 K02 auf afd82b3 bleibt unberührt. Kein Live-Abgleich, kein TEST-/PROD-Zugriff, kein Merge, Tag oder Deployment. #5 und #19 bleiben pausiert. Nächster Schritt ist die Prüfung durch Atlas-0-4 anhand der verlinkten Belege.
