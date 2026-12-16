# Vermietbetrieb · Lagerverwaltung · Auftragsgrundlage R02

16.12.2026 · Atlas-0-4-Hüpfburg · Wiederaufnahme und Arbeitsstart 16.12.2026 · HB-DEV · Zielversion V1.0.0 · [Basis 5590874](https://github.com/pahlborn/huepfburg-verleih/blob/5590874d6415c74f1478409b771232c556e3d2a9) · [Vorgänger R01](https://github.com/pahlborn/huepfburg-verleih/blob/d5feb2f41c19c9445c4567b79ecba3721051aa4c/docs/ep-03/lagerpflege-r01.md). Peter hat am 16.12.2026 den Entwurf R02 und anschließend die Vergabe 012/013 gemäß [Soll-Ist-Abgleich](https://github.com/pahlborn/huepfburg-verleih/issues/36#issuecomment-7768511035) bestätigt. Beide bisherigen Entwicklungen sind integriert. Jetzt wird die lokale Pflege durchgängig bedienbar. Keine Betriebsfreigabe.

## Initiative Vermietbetrieb · Kapitel Lagerverwaltung · EP-03

Ziel unverändert · HB-LAG-Z01 R01 gemäß Vorgänger und [#39](https://github.com/pahlborn/huepfburg-verleih/issues/39). Als Vermieter will ich Bestände je Artikel, Exemplar oder Teilmenge nachvollziehbar pflegen und erkennen, was zum gewählten Zeitpunkt einsatzbereit ist und wo im Mietzeitraum Material fehlt.

Der bestätigte Bestand muss nach Wiederöffnung stimmen. Änderungen an den Planwerten dürfen keine Mietzusage auslösen. [R02 als Gestaltungsreferenz](https://github.com/pahlborn/huepfburg-verleih/blob/5590874d6415c74f1478409b771232c556e3d2a9/docs/ep-03/hb-dev-011/r02/README.md) erhalten. Der freigegebene Klickdummy bleibt reproduzierbar.

| Story | Nutzerergebnis | Halter und Nachweise |
|---|---|---|
| HB-LAG-US03 R01 · EP-03 | Als Vermieter will ich, dass eine bestätigte Bewegung genau einmal gespeichert wird und die Vorschau den gültigen Stand samt Prüfregeln zeigt. | Atlas1-A · HB-DEV-012 · K01–03, K05, MIN-01, GA-04 |
| HB-LAG-US04 R01 · EP-03 | Als Vermieter will ich ohne vorgegebene Beispielartikel starten, Daten ändern und den bestätigten Bestand samt Warnungen nach Wiederöffnung wiederfinden. | Atlas1-B · HB-DEV-013 · K01–05, MIN-01, GA-04, U01–04 |

## Ablauf und Übergaben

1. EP-03 · B, Nova und LEXA. Vermieter startet die lokale Anwendung, sucht einen Artikel oder erfasst den ersten. Erfolgreich geladenes leeres Lager, leere Trefferliste und Ladefehler unterscheidbar darstellen. Eingabe zur Vorschau, Abbruch oder Bestätigung.
2. EP-03 · B übergibt die bestätigte Änderung mit stabiler Vorgangskennung an A. A prüft die vorhandenen Schreibrechte gemäß EP-04 [#12](https://github.com/pahlborn/huepfburg-verleih/issues/12) am Journal und validiert die Eingabe. Rechteverwaltung selbst bleibt außerhalb der beiden Storys.
3. EP-03 · A speichert im lokalen Journal und liefert den bestätigten Stand einschließlich Verfügbarkeit und Warnstatus. A verantwortet vor dem ersten gemeinsamen Test die versionierte Schnittstelle HB-LAG-D01 R02 mit Feldnamen, Einheiten, Datumsbezug, Lesefällen, Fehlerrückgaben und reproduzierbaren Beispielen. B bestätigt den Empfang mit Commit. Künftige Änderungen gemeinsam abgleichen.
4. EP-03 · B zeigt das Ergebnis nach Bestätigung. Bei Fehler Eingaben erhalten. Bei unklarer Rückmeldung gespeicherten Stand abgleichen und dieselbe Kennung wiederverwenden. Der Vermieter kann nach erneutem Start den Verlauf prüfen.
5. Atlas0 prüft beide benannten PR-Köpfe am gemeinsamen Stand. Die verbindliche Vergabe von Mietmaterial und der Dispositionskalender bleiben Folgearbeit. Die Abnahme dieses Teilablaufs ist keine Gesamtabnahme des Vermietbetriebs.

## Abnahme in isolierter DEV-Umgebung mit synthetischen Daten

| ID | Ausgangslage und Handlung | Erwartung |
|---|---|---|
| K01 / GA-03 | Mini-Zirkus, Partyburg, Clown Standard jeweils ohne Set, mit S1 und S2 auf neuer Stücklistenrevision | 0/2/2 Westen je Modell. Zwei zeitgleiche Sets benötigen vier. Matten je Set 5/6/6. Ballastbedarf bleibt ungeklärt. Historisches LAG-07-S erhalten. |
| K02 | Einzelstück INV-777 suchen. Zeit nach Tagen, Monaten, Nutzung oder prüffrei bei je 0, 1, 2 Einsätzen | 12/12 Treffer. Stabile ID und manuelle Inventarnummer bleiben getrennt. |
| K03 | Geprüftes Gerät, Grenze zwei Vermietungen, Bedarf eins. Bei 0, 1, 2 Nutzungen anzeigen. Nur Namen ändern, erneut lesen. | 1/1/0 frei über die Berechnung von A. Tages-, Monats-, Nutzungs- und kombinierte Regeln, Zählweise, Turnus und Erinnerungen bleiben erhalten. Ungeklärt und prüffrei unterscheiden. |
| K04 | Leeres Lager, ausschließlich Windmesser, Engpass ohne Matten | Alle drei Ansichten bedienbar. Kein vorausgesetzter Artikel. Unbekannt und null getrennt. |
| K05 normal | 12 Stück einbuchen, 2 ausbuchen, +1 begründet korrigieren, denselben Vorgang wiederholen, Dienst mit gleicher Datei neu starten und Browser neu öffnen | 12, 10, 11, 11, 11. Genau drei Bewegungen mit Datum, Menge und Grund. |
| K05 Ausnahme | Abbruch, fehlendes Schreibrecht, Überentnahme und Fehler vor Speicherung. Separat Antwort nach erfolgreichem Schreiben verlieren und wiederholen. | Erster Fall jeweils keine Mutation oder Erfolgsmeldung. Zweiter Fall genau ein Eintrag. Journal und Ansicht stimmen überein. |
| MIN-01 | Optionale Schwelle 12. Sieben im Lager und fünf einsatzbereit vermietet. Dann eine eingelagerte Einheit defekt, später wieder freigegeben. | Keine Warnung bei 12, Hinweis bei 11 auch ohne Engpass. Bei 12 oder fehlender Schwelle keine Warnung. Keine Kalendernachricht. |
| GA-04 | Soll von 6 Matten, 2 Westen, 1 Windmesser ohne gebuchten Zugang pflegen. | Nur Planwert. Kein automatischer Mindestbestand, Wareneingang oder Zuwachs an verfügbaren Artikeln. |
| U01–04 | Gleiche R1/R6-Daten, Detail, Bearbeitung, Rückkehr und Mobilansicht wie R02. R1a–e wiederholen, Änderungen durch bestätigte Speicherung gesondert ausweisen. | Fachliche und visuelle Ergebnisse getrennt belegen. Keine Rückkehr der fünf behobenen Fehler. |

## Fachverantwortung und Referenzen

A verantwortet den technischen Entwurf des Lagerdienstes, B die Anbindung. Nova verantwortet Nutzerführung und Gestaltung von Beginn an, LEXA Sprache und Hilfen. Vorarbeit von Nova und LEXA am 16.12.2026 für Leerlauf, Speicherbestätigung und Mindestwarnung. Gesamtbestand, Sollbestand, einsatzbereite Menge, Mindestbestand und freie Menge im Mietzeitraum getrennt erläutern. Warnbeispiel „Mindestbestand unterschritten. 11 von 12 Matten sind einsatzbereit.“ Keine zweite Berechnung in der Oberfläche.

[Journalanleitung R02](https://github.com/pahlborn/huepfburg-verleih/blob/5590874d6415c74f1478409b771232c556e3d2a9/docs/ep-03/hb-dev-010/README.md) beschreibt lokale Schreibvorgänge. [Bedienanleitung R02](https://github.com/pahlborn/huepfburg-verleih/blob/5590874d6415c74f1478409b771232c556e3d2a9/dev/lager-ui/README.md) beschreibt absichtlich flüchtige Eingaben. A ergänzt den technischen Start- und Neustartweg, B und LEXA dokumentieren den neuen Pflegeablauf und Fehlerfälle getrennt vom historischen Dummy. Die Kunden-FAQ betreffen keine interne Lagerpflege. Für den neuen gemeinsamen Ablauf liegt noch kein eigenes Nutzerhandbuch vor. Bestehende passende Hilfe und Handbuchabschnitte vor Änderung abgleichen, Abweichungen belegen.

Argus prüft Ziel und Belege, Sentinel unabhängig Funktion und Regression. Beide haben die Kriterien vor der Vergabe geprüft. Nova und LEXA prüfen erneut am Umsetzungskandidaten. Vor Vorlage an Peter dokumentiert Atlas0 Zielprüfung, Fachautorschaft, Kriterien, Rückgaben und Nacharbeit am exakten Stand. Gemeinsamer Test mit beiden Commit-IDs, gemeinsamem Baum, Testdaten, Neustartbeleg und Bildvergleich. Offene Punkte bei Atlas0 sind die spätere Vorwarnregel für Nutzungsgrenzen, GA-01/02 und operative Bestandsnachweise. Keine Wiederbeschaffung.

[ATLAS-EL R03](https://github.com/pahlborn/agentarium/blob/26bc7fc687b1be84e3d17f30dbabedfeb1d06713/ATLAS-ENTWICKLUNGSLEITFADEN.md) · [aktuelle Fassung](https://github.com/pahlborn/agentarium/blob/main/ATLAS-ENTWICKLUNGSLEITFADEN.md). Keine Integration oder Auslieferung ohne gesonderte Freigabe.