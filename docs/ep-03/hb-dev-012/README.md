# Lagerdienst · technische Prüfung

HB-DEV-012 · Auftrag R01 · 16.12.2026 · Atlas1-A · HB-DEV · Zielversion V1.0.0 · zur gemeinsamen Prüfung

[Auftrag und aktuelle Prüfbelege #46](https://github.com/pahlborn/huepfburg-verleih/issues/46) · [Partner #47](https://github.com/pahlborn/huepfburg-verleih/issues/47) · [Auftragsgrundlage R02](https://github.com/pahlborn/huepfburg-verleih/blob/b3f636ff65bb268279d5f220d7e750fa550a77f4/docs/ep-03/lagerpflege-auftrag-r02.md) · [D01 R02 und Start](D01-R02.md)

## Ziel und Ablauf

Initiative Vermietbetrieb, Lagerverwaltung EP-03, HB-LAG-Z01 und US03 jeweils R01. Peter hat die parallele Arbeit am 16.12.2026 freigegeben. Der Vermieter soll nach erneutem Start dieselbe bestätigte Bewegung genau einmal vorfinden und die Verfügbarkeit mit den gültigen Prüfregeln sehen.

1. B, Nova und LEXA führen vom leeren Lager oder Suchergebnis zur Eingabe, Vorschau und Bestätigung. Abbruch lässt das Journal unverändert.
2. A prüft in EP-03 die Meldungen und die Bereichsrechte aus EP-04 (#12). Nur die lokale Testrolle bestimmt den Zugriff. Der Dienst erstellt die Antwort innerhalb derselben SQLite-Transaktion wie die Änderung. Auch ein Fehler bei der Berechnung verhindert die Speicherung.
3. Der Dienst berechnet über previewAt einmal den Stichtagsbestand ohne Bindungen und einmal das Mietfenster einschließlich Bindungen. Ein Gerät muss durchgängig verfügbar sein. B übernimmt diese Werte. Sollwerte verändern weder Bestand noch Verfügbarkeit. Eine Mindestwarnung erfordert eine gesetzte Schwelle und einen bekannten Bestand.
4. Bei unklarer Rückmeldung gleicht B den gespeicherten Stand ab und wiederholt den vollständigen Vorgang. Ein erneuter Start mit derselben Datei erhält Verlauf und Regeln. Die Prüfschritte für Browser und Dienst werden auf beiden exakten Köpfen in #46 und #47 dokumentiert.

## Versionen und Nachweise

| ID und Revision | Anlass und Vorgänger | Ergebnis und Wirkung |
|---|---|---|
| HB-LAG-D01 R02 | [Ausgangsstand 5590874](https://github.com/pahlborn/huepfburg-verleih/commit/5590874d6415c74f1478409b771232c556e3d2a9), flüchtiger Entwurf und getrenntes Journal | Atlas1-A mit Nova und LEXA, 16.12.2026. [Erste ausführbare Lieferung](https://github.com/pahlborn/huepfburg-verleih/commit/020925eb31d7bafe8d5fa9ff7bf2e1c1c9798b65) für verbindliche lokale Lese- und Schreibantworten. [Empfang B](https://github.com/pahlborn/huepfburg-verleih/issues/46#issuecomment-7769131217). |
| K01 / GA-03 · Stückliste 3 | Revision 1 mit eigenen Westen und historische Modellvarianten | Stücklistenfachrolle, 16.12.2026, gleicher Liefercommit. M/P/C ohne Set keine Westen, S1 und S2 je zwei. Historische Auswahl bleibt möglich. |
| HB-DEV-012 · Prüfstand R02 | Gegenproben von Argus zu 020925e. Verkürzte Wiederholungen und später wirksame, nicht darstellbare Kaufdaten | Atlas1-A, Sentinel und Argus, 16.12.2026. Vollständigkeit und Reihenfolge der Gruppe sowie Berliner Datumsbezug prüfen. SQLite speichert die Gruppenzuordnung zusätzlich, bestehende Ereignisse bleiben erhalten. LEXA präzisierte den Unterschied zwischen 0 und null. Commit und Soll/Ist am jeweiligen PR-Kopf in #46. |

## Lokal wiederholen

Im Projektstamm je einmal mit Node 24 und 26. Alle Testdaten sind erfunden. Die Prozessproben verwenden temporäre eigene Dateien.

```sh
HB_EXPORTS="$PWD/dev/lager-journal/exports" node --test dev/lager-journal/*.test.mjs tests/lager-*.mjs dev/lager-ui/*.test.mjs
```

- [Stückliste](../../../tests/lager-bom46.mjs) und [Dienst](../../../tests/lager-service46.mjs) prüfen K01 bis K03, MIN-01 und GA-04. Die historische Stückliste und der frühere Entwurf bleiben separat prüfbar.
- [HTTP- und Neustarttests](../../../tests/lager-http46.mjs) übernehmen die unabhängigen Proben von Sentinel. K05 prüft 12, 10, 11, 11 und 11 mit drei Bewegungen, verworfener Antwort, paralleler Wiederholung, Prozessabbruch und neuer Verbindung. Gegenfälle prüfen Vorschauabbruch, Rechte, Überentnahme und Rücknahme einer unvollständigen Transaktion direkt in SQLite. K04 verwendet einen Windmesser ohne Matten.

[Journalanleitung R02](../hb-dev-010/README.md) beschreibt die Ereignisse. [Bedienanleitung des historischen Entwurfs](../../../dev/lager-ui/README.md) beschreibt weiter den flüchtigen Ablauf. Neue Bedienhilfe und Handbuch liegen bei B und LEXA in #47. Die Kunden-FAQ betreffen keine interne Lagerpflege. Für die spätere Vorwarnregel ohne Zeitgrenze, GA-01/02 und Betriebsnachweise bleibt Atlas-0-4 zuständig. Keine verbindliche Vergabe, Kalenderanbindung oder Betriebsfreigabe. Gemeinsame Prüfung und Anwenderabnahme sind getrennte Schritte.

## K03 · Wechsel auf „Prüffrei“

[Nacharbeit R1-A](https://github.com/pahlborn/huepfburg-verleih/issues/46#issuecomment-7775670407) · Atlas1-A mit LEXA und Nova · 16.12.2026 · EP-03, Ziel und US03 R01 unverändert · zur erneuten DEV-Abnahme. Auf dem [Vorgänger](https://github.com/pahlborn/huepfburg-verleih/commit/58925f484fb10fb8539477650627ad969d6fc143) blieb die alte Fälligkeit an der Position stehen. Das Journal beendet beim Regelwechsel den bisherigen Turnus samt Nutzungszähler. Frühere Einträge bleiben unverändert.

1. Am 10.06.2027 eine Matte mit 30-Tage-Regel einbuchen und die Sammelprüfung als bestanden erfassen.
2. Auf „Prüffrei“ umstellen und die Details erneut öffnen. Unter „Lagerplätze und Zustand“ steht kein Termin mehr. Unter „Prüfungen“ bleibt der 10.07.2027 als damalige Fälligkeit erhalten.
3. Mit derselben Datei neu starten und erneut prüfen. Bei einem Mangel oder einer offenen Kontrolle bleibt die Position bis zur bestandenen Prüfung gesperrt.

[Regelwechsel und Wiederöffnung](../../../tests/lager-rule46.mjs) prüfen auch den Wechsel am Folgetag, den früheren Stichtag, Einzelstücke, kombinierte Regeln und die erneute Einführung der Prüfpflicht. Der [Diensttest](../../../tests/lager-service46.mjs) prüft den Wechsel am selben Tag. Die Befunde beider PRs und ihre Prüfstände stehen in #46 und #47.
