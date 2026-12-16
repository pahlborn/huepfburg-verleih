# HB-DEV-015 · Unabhängige Regression R01

Sentinel · 16.12.2026 · Europe/Berlin · [#51](https://github.com/pahlborn/huepfburg-verleih/issues/51) · HB-DIS-US02 R01 · EP-03.02b · Ziel HB-LAG-Z01 R01 bleibt erhalten. ATLAS-EL R03, Volltext zu 26bc7fc687b1be84e3d17f30dbabedfeb1d06713 gelesen. Urteil ausschließlich zum geprüften Umfang. Die fachlichen Tests des Klickdummys werden gesondert geführt.

## Prüfstand

Gemeinsamer Referenzbaum `21203e9e951407a6e8e5a7b032a42023e85e34de` aus #48 `d87f998` und #49 `fee951c` auf `5590874`. Isolierte Exporte ohne Änderungen an den Vorgängern. Die bestehende Lageroberfläche wurde am Referenzbaum geprüft. Für die Projektregression kam `dev/dispo` hinzu.

## Erwartung und Ergebnis je Laufzeit

| Prüfziel | Ergebnis unter Node 24.24.0 und 26.15.0 |
|---|---|
| Keine Regression der Buchung und Prüfung | 177/177 Projekttests |
| Lager und Materialverwaltung erhalten | 55/55 Journal, 86/86 Lager, 6/6 Datenvertrag, 4/4 frühere Nacharbeit |
| Lokaler Parallelbetrieb und Wiederanlauf | MariaDB 11.8.9/InnoDB, 20/20 Parallelbuchungen, 40/40 Neustarts, 6/6 TC-005/006, 6/6 A04-07 |
| Browsergruppen zum Kundenprojekt | Warenkorb, Lager, Zahlung, Planung und Prüfung erfolgreich |
| Lagerpflege und R02 | K01–05, GA-03/04, Belegung, Regelwechsel, Zeitraum und Formulare erfolgreich. K05 ergab nach Abbruch, Antwortverlust und Wiederholung 12 → 10 → 11 → 11 → 11. U01–04 bestanden bei 360, 768, 1024 und 1366 px. R1a–e gegen 123e25d geprüft. |
| Unveränderte Pflege | SHA-256 der Pflege-HTML auf beiden Laufzeiten identisch zu #49, `de401c980f8cf55c8c15f04b90b418e7bf8c3e1d4d959e9b395ba50a49ec2bd1` |
| Build, Typen und Paket | pnpm 12.3.4, Next.js 16.3.3, TypeScript 5.7.3. Build und separate Typprüfung erfolgreich. Kopie des Workers im Paket bytegleich zum Build. |
| Kein DEV-Inhalt im Kundenzugang | Alle 147 dekomprimierten Worker-Ressourcen einschließlich Namen und MIME-Typ, Worker-Rahmen sowie 157 Export- und Paketdateien mit der Referenz verglichen. Identisch nach Normalisierung der Next-Build-ID. Startseite 200, direkte DEV-Pfade 404. GET und POST auf /api/dispo lieferten dieselbe generische 503-Antwort wie eine unbekannte API ohne Konfiguration. |

400/400 je Laufzeit einschließlich 72 InnoDB-Proben. Die Browsergruppen sind zusätzlich erfasst. Simulierte Dienste, synthetische Daten, lokale SQLite-Dateien und temporäre MariaDB. Chromium 153.0.8010.0 unter Linux. Kein Zugang zu TEST oder PROD, keine Geräte- oder Auslieferungsprüfung.

## Wiederholung

1. Zwei getrennte Exporte des Referenzbaums je Laufzeit erstellen. Für den Prüfling das hier versionierte Verzeichnis `dev/dispo` ergänzen. Für Build, Paket und InnoDB der [Projektanleitung](../../README.md) folgen, danach `node_modules/.bin/tsc --noEmit` separat ausführen.
2. Unter `tests` die mjs-Gruppen außer Hilfsdatei fixture und Lager mit Paketpfad starten. Der InnoDB-Test erhält zusätzlich den Installationspfad der Datenbank. Die fünf Python-Skripte mit Playwright und CHROMIUM ausführen.
3. `HB_EXPORTS="$PWD/dev/lager-journal/exports" node --test dev/lager-ui/*.test.mjs dev/lager-journal/*.test.mjs tests/lager-*.mjs` ausführen. Für die Browserproben [R02](../lager-ui/README.md), [Pflege](../../docs/ep-03/hb-dev-013/README.md) und [Nacharbeit](../../docs/ep-03/hb-dev-013/r1/README.md) mit esbuild 0.25.12 verwenden.
4. Zum Vergleich die Dateiliste und die Inhalte aus out und dem Paket ohne installierte Abhängigkeiten prüfen. Im Worker für jeden Asset-Eintrag den referenzierten Blob aus Base64 und gzip dekodieren, SHA-256 mit der Blob-ID abgleichen und anschließend die jeweilige Build-ID in Pfad und Inhalt durch denselben Platzhalter ersetzen. Auch die Codeabschnitte vor und nach den beiden Ressourcentabellen vergleichen.

## Unabhängige Funktionsprobe · 17:00 Uhr

Chromium mit 360 × 750 px und emulierter Berührung sowie 1366 × 750 px mit Enter und Escape. Geprüfte HTML-Datei aus `node dev/dispo/build.mjs`, SHA-256 `8c63b28b069e7577e671fa25ebc13da497229a071eff7a872b6f616a927ac347`. An beiden Breiten bestanden.

- PK-27 · Rückgabe anfangs leer. Bei Gesamtauswahl blockierte die Menge 7 die gesamte Ausgabe. Abbruch blieb folgenlos. Doppelklick auf Ausgabe von vier Matten erzeugte genau eine Ausgabe. Nach Rückgabe von drei blieb eine draußen und zwei auszugeben. Rest vollständig ausgegeben. Nach Stücklistenwechsel blieb fan-2 im Rücklauf enthalten. Erst nach Kontrolle und Freigabe waren sechs wieder einsatzbereit. Zurücksetzen stellte sechs offene Ausgaben her. Die gescheiterte Umbuchung änderte den ursprünglichen Bedarf nicht.
- D3 · Nach Ergänzung und Wiederholung ergab die Anzeige in der Reihenfolge Bedarf, Vormerkung, frei und fehlend 6/4/0/2, bei Reduktion 6/3/1/3, danach wieder 6/4/0/2. Zweimaliger Fristablauf änderte die Frist und erhielt die Mengen. Zugang mit Prüfung und erneuter Bindung führte zu 6/6/0/0. Im getrennten Lauf mit Eignungsnachweis eigener Matten ergab sich 6/4/0/0. Escape führte zurück zum ursprünglichen Feld.
- GA-02 · Zwischenbelegung verhinderte die Bestätigung. Nach Aufheben und erneuter Prüfung wurde fan-2 nur für GA-02 bestätigt.
- Anschluss · In beiden Reihenfolgen wurden Trocknung bis 09:00 Uhr, Defekt, Rückgabe 21:00 Uhr und Feier 09:30 Uhr abgewiesen. Der zulässige Zeitplan erforderte eine persönliche Entscheidung.

Im Prüflauf wurden die Erwartungen des unabhängigen Skripts nach Umbenennung des Ersatzgeräts von E-27 in fan-2 und nach Anpassung des Trennzeichens in der Freigabeanzeige aktualisiert. Die Fachwerte blieben gleich. Eine Vorprüfung hatte zusätzlich ein mögliches Tailwind-Signal für den ursprünglichen Variablennamen gemeldet. Nach Umbenennung ergab der Paketvergleich keine Abweichung.

Die bestehende Projektsuite lief zuerst mit Hilfe, Anleitung und CSS. Anschließend wurden Build, Typen, Verpackung, HTTP-Pfade und Inhaltsvergleich mit dem vollständigen Klickdummy erneut geprüft. Die 400 Tests je Laufzeit beziehen sich auf das bestehende Projekt. Sie enthalten keine Tests des neuen Klickdummys. Die vorgeführten Dispositionsfälle sind lokale Simulationen.

## Schlussprobe · 17:01 Uhr

Alle obigen eigenständigen Funktionsproben bei 360 und 1366 px mit `53e3afc11a587aacff017d45058094c547766ca47ccc4f9d62feb9026e6165e7` erfolgreich wiederholt. Mit `#lesen` waren Zurücksetzen und die Bedienelemente für Änderungen in Telefonanfrage und Übergaben gesperrt. Schließen und Escape blieben nutzbar. Diese lokale Rollenansicht ist eine Simulation.

Eine Zwischenfassung dieses Prüfberichts enthielt den ursprünglichen Variablennamen wörtlich. Dadurch erzeugte Tailwind eine zusätzliche CSS-Regel im Kundenpaket. Der Bericht beschreibt die Ursache nun ohne diesen Bezeichner. Die abschließende Gegenprobe umfasst den Bericht und beide Prüfscripte.
