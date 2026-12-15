# Wann dürfen wir zusagen?

[Kundenwege](README.md) · [Prüfindex](pruefindex.md) · [Beschlüsse im Zusammenhang](../ep-03/ablaeufe.md)

**Ziel V1.0.0 · Fachkonzept aus [#14](https://github.com/pahlborn/huepfburg-verleih/pull/14)**. Diese Regeln beschreiben die geplante Disposition. Seit [afd82b3](https://github.com/pahlborn/huepfburg-verleih/tree/afd82b3) nutzen Anfrage und Direktweg Kalender und gemeinsame lokale Burgbelegung. [HB-DEV-007](auswahl.md#pk-07) führt die Onlineanfrage bis zur Entscheidung und Testzahlung fort. Mengenverwaltung, manuelle Eingaben und die Ablösung des führenden Kalenders bleiben eigene Vorhaben.

## Bestand und Kalender

**Beispiel [PK-06](auswahl.md#pk-06)** · Die Partyburg ist vorgemerkt. Der Kunde ergänzt ein Set mit sechs Matten. Vier sind frei. Die Vormerkung bindet die Burg und vier Matten, zwei fehlen. Bei erneutem Speichern bleiben es vier. Der Verleih prüft Eigenmaterial oder Nachkauf. Eine Bestellung erhöht den verfügbaren Bestand erst nach geprüftem Eingang. Bei Lieferverzug bleibt die Klärung offen. Berechtigte können die Bindung anpassen.

- [Bestandsgrundlage](../ep-03/README.md) · Austauschbare Teile über alle Modelle je Zeitraum zählen. Unbekannte Menge, gezählte Null und fehlende Stückliste unterscheiden. Packlisten, Ballast, Anfangsbestand und Prüfnachweis für Eigenmaterial bleiben zu klären.
- [Kalenderführung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654571785) · Vor dem Wechsel Altbuchungen, offene Zahlungen, Winterferien und manuelle Sperren je Burg und Tag abgleichen. Danach führt die Vermieteransicht, Google zeigt Termine und erinnert. Eine externe Löschung gibt keinen Bestand frei. Unklare Abgleiche sperren und nachverfolgen.
- [Manuelle Eingaben](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654649907) · Vollbuchung, befristete [Schnellreservierung](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7654894024) mit Name, Telefon, Burg und Zeitraum oder interne Sperre ohne Kundenkontakt. Fehlende Angaben im selben Vorgang ergänzen. Rechte je Person und Funktion vergeben. Vertretung und konkrete Vorlaufzeiten sind noch festzulegen.

## Offene Prüfung

```mermaid
flowchart TB
  accTitle: Interne Prüfung einer Anfrage
  accDescr: Bis zur Entscheidung bleibt die Vormerkung bestehen. An der Vorbereitungsgrenze hat die persönliche Klärung Vorrang vor jeder Verlängerung.
  A[Prüfung] --> B{Erledigt?}
  B -->|Ja| C[Ende]
  B -->|Nein| D{Vorbereitung?}
  D -->|Ja| E[Anrufbitte]
  E --> F[Halten]
  D -->|Nein, fällig| G[24 h länger]
  G --> H[Informieren]
  H --> A
```

**[PK-07](auswahl.md#pk-07)** · Die [Prüffrist](https://github.com/pahlborn/huepfburg-verleih/issues/9#issuecomment-7700749806) beträgt standardmäßig drei Tage ab Eingang. Burg und vorgemerktes Zubehör bleiben gemeinsam gebunden. Nachfolgende Nummern entsprechen den Beschlüssen. Frühere Festlegungen zu [Centbeträgen](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7700450071), [Ersatztermin](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7700652825) und Prüffrist sind bereits berücksichtigt.

| Entscheidung | Wer erhält wann welche Nachricht? |
|---|---|
| 4 · Eingang | Peter oder zuständige Person per E-Mail und Google Kalender sofort sowie bei offener Prüfung 24, 6 und 1 Stunde vor Fälligkeit. Diese Abstände sind einstellbar. |
| 5 · Verlängerung | Jeweils 24 Stunden ohne Bestandslücke verlängern. Kunde erhält je Verlängerung eine Verzögerungsmail. Interner Hinweis ersetzt die 24-Stunden-Erinnerung, danach folgen 6 und 1 Stunde. |
| 6 · Vertrauensperson | Am Ende der ersten Verlängerung bei weiterhin offener Prüfung zusätzlich einmal informieren. Dadurch entstehen keine Übernahmerechte. |
| 7 · Neuer Vorgang | Unter drei Tagen Vorlauf nur bei persönlichem Klärungsbedarf um Anruf bitten. Bei genau drei Tagen entfällt die Sonderbitte. Reguläre Onlinebuchung bei erfolgreicher Prüfung möglich. Sperren bleiben wirksam. |
| 16 · Vorbereitung muss beginnen | Kunde erhält einmal die Anrufbitte, Peter und Vertrauensperson je einen internen Hinweis. Keine parallele Standardmeldung, automatische Entscheidung oder Terminverschiebung. Bis zur persönlichen Klärung halten. Ist der Fall bereits erledigt, entfällt alles. |

Die [Korrektur zu PK-07-N](https://github.com/pahlborn/huepfburg-verleih/pull/21#issuecomment-7704632598) ersetzt die alte Freigabe bei ausbleibender interner Antwort. Der endgültige Ablauf eines ungenutzten Zahlungslinks ist ein anderer Vorgang.

## Abwesenheit und Übergaben

**[PK-04](auswahl.md#pk-04) und [PK-32](zugriff.md#pk-32)** · Eine neue Zusage braucht freie Ressourcen und durchführbare Übergaben. [Entscheidungen 8–13 und 17](../ep-03/README.md) gelten auch bei manueller Eingabe.

| Entscheidung | Wirkung |
|---|---|
| 8 · Sperrart | Vollsperre prüft die Mietzeit. Übergabesperre prüft Ausgabe, Lieferung, Abholung und Rücknahme. Laufende Miete darf eine reine Übergabesperre überbrücken. |
| 9 · Konflikt | Abwesenheit speichern, bestehende Zusagen erhalten, Konflikte einzeln klären. Neue kollidierende Zusagen blockieren. |
| 10 · Dauer | Ganzer Tag oder Zeitfenster. Reine Randberührung ist keine Überschneidung. Puffer zusätzlich prüfen. |
| 11 · Serie | Berliner Ortszeit über Zeitwechsel halten. Ausnahme nur für den gewählten Termin, unabhängige Sperren bleiben. |
| 12 · Hinweg | Selbstabholung zur genauen Uhrzeit, Lieferung im zweistündigen Fenster. |
| 13 · Rückweg | Eigene Rückgabe zur genauen Uhrzeit, Abholung durch den Verleih im zweistündigen Fenster. Peter legt reguläre Zeiten fest. Wünsche für beide Wege getrennt prüfen und bestätigen. |
| 17 · Offene Konflikte | Nur Peter erhält je Konflikt wöchentliche, ab genau sieben Tagen vor Mietbeginn tägliche Erinnerungen. Beide Intervalle einstellbar. Späte Erkennung startet direkt im passenden Rhythmus. Klärung beendet nur die betroffene Folge. |

**[PK-27](rueckgabe.md#pk-27)** · Wochenendwechsel einzeln prüfen. Samstagsrückgabe 18–20 Uhr, Feierbeginn sonntags frühestens 10 Uhr. Zeit für Transport, Trocknung, Prüfung und ggf. freiwillige Aufbauhilfe berücksichtigen. Fehlt einsatzfähiges Material, Ersatz oder Änderung persönlich abstimmen.

## Welcher Eingang zählt?

**Abweichung im Ist** · Die [Mietbedingungen](../../app/mietbedingungen/page.tsx) nennen die bestätigte Lieferzeit bzw. den Mietbeginn. Den vorgezogenen Bezugspunkt für Lieferungen nennen sie bislang nicht.

**Entscheidungen 14 und 15** · Maßgeblich ist der Eingang beim Verleih. Bei Selbstabholung von der bestätigten Uhrzeit zurückrechnen, bei Lieferung von einer Stunde vor Beginn des bestätigten Fensters. Kalendertage zur gleichen Uhrzeit in Europe/Berlin zählen. Genau auf der Grenze gilt die günstigere Regel. Der Stundenabzug verschiebt weder den Mietbeginn noch die Wetterregel.

| Lieferung am 03.04.2027 von 08 bis 10 Uhr | Genau um 07:00 Uhr | Eine Sekunde später |
|---|---|---|
| 20.03. · 14 Tage | 0 % | 50 % |
| 27.03. · 7 Tage | Kostenfreie Umbuchung noch möglich | Kein regulärer Anspruch auf kostenfreie Umbuchung |
| 31.03. · 3 Tage | 50 % | 70 % |

- [PK-19 · Storno](aenderung.md#pk-19) · Rabattierte Miete einschließlich Zubehör ohne Kaution und Lieferung. Auf volle Cent zugunsten des Kunden abrunden. 50 % von 189,99 € ergeben 94,99 €. Bei kostenpflichtiger Absage belegten Lieferaufwand höchstens bis zum vereinbarten Lieferpreis einmal ansetzen. [Sekundengrenzen](https://github.com/pahlborn/huepfburg-verleih/pull/21#issuecomment-7703366613).
- [PK-18 · Umbuchung](aenderung.md#pk-18) · Einmal ohne Begründung kostenfrei auf einen vollständig verfügbaren Termin innerhalb von 90 Tagen ab ursprünglichem Miettermin. Bis zum erfolgreichen Wechsel bleibt alles am alten Termin gebunden, auch bei fehlendem Zubehör. [Grenzfälle beider Übergabearten](https://github.com/pahlborn/huepfburg-verleih/pull/21#issuecomment-7703401607).
- [Wetterregel](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7667866764) · Bei angekündigtem Schlechtwetter am Aufstellort ab 24 Stunden Vorlauf kostenfreie Stornierung oder Umbuchung einschließlich Lieferung und Auf-/Abbau. Später vor Übergabe gelten 50 %. Nichtabholung getrennt prüfen.
