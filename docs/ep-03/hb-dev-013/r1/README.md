# Lagerpflege · Nacharbeit R1

HB-DEV-013 R02 · 16.12.2026 · Atlas1-B · EP-03 · Z01 und US04 R01 unverändert · V1.0.0 · zur erneuten DEV-Prüfung

[Auftrag](https://github.com/pahlborn/huepfburg-verleih/issues/47#issuecomment-7775680524) · [Vorgänger B](https://github.com/pahlborn/huepfburg-verleih/commit/a46ee1492f0158d1212b2eaa8ccf6a08e4de77a9) · [Prüfanleitung](../README.md) · [Handbuch R02](../handbuch.md) · [Gemeinsame Nachweise mit Prüfköpfen](https://github.com/pahlborn/huepfburg-verleih/issues/47)

Die Vorlage R02 aus #45 bleibt unverändert. Nova verantwortet Nutzerführung und Vergleichsbilder, LEXA Statussprache und Handbuch. Atlas1-B übernimmt die Anzeige und den Abgleich. Der Dienst aus #48 liefert Zeitabschnitte, freie Menge und durchgängige Zuordnung. B berechnet keine Bestände. Der geprüfte Vorgänger mit A 58925f4 hat den Baum a772901338b97fd42c4eed118abd47cb2a06848a.

| Fall | Vorgänger | Korrektur und Ziel |
|---|---|---|
| B1 · am 10. Juni ein Stück, am 11. Juni abgegangen | [Voll belegt](b1-before.webp) | [Kein Bestand im Mietzeitraum](b1-after.webp). Nur nachgewiesene Bindung ohne konkurrierende Ursache als Vollbelegung benennen. Bei wechselnden Einzelstücken durchgängige Verfügbarkeit erläutern. |
| B2 · gespeicherter Zugang, Antwort verloren, Stand übernommen | [Grünes Erfolgsfeld](b2-before.webp) | [Warnung](b2-after.webp) mit explizitem Text und Alert-Rolle. Nur eine bestätigte Wiederholung zeigt Erfolg. |
| Rückkehr nach Nullbestätigung bei 20 Artikeln | [Suchfeld außerhalb des Ausschnitts](focus-before.webp) | [Fokus sichtbar](focus-after.webp). Bei unveränderter Liste zur ursprünglichen Zeile und Scrollposition zurückkehren. |
| K03 · Regelwechsel | Fälligkeit trotz Prüffreiheit | A korrigiert die Journalangaben. B prüft aktuelle Details, frühere Stichtage und Verlauf nach Neustart. |
| MIN-01 und Hilfe | Zwischenschritt nach Reparatur unklar | Z-09 mit 12/11/11/12 einschließlich bestandener Sammelprüfung. Hilfe unterscheidet ersten Engpass und größte Fehlmenge. |

## Zusätzliche Wiederholung am gemeinsamen Baum

Nach dem Build aus der Prüfanleitung mit neuem A- und B-Kopf, mit synthetischen Testdateien und Chromium 153 ausführen. Für den Vorhervergleich die neuen Prüfscripte in einen separaten Export des Vorgängerbaums kopieren und dessen eigenes HTML verwenden. Bei den Bildern dann before statt after angeben. Die alten fachlichen Widersprüche lassen die beiden neuen Fachtests fehlschlagen.

```sh
ui=dev/lager-ui/pflege
python "$ui/belegung_test.py" "$PWD/pflege.html"
python "$ui/regelwechsel_test.py" "$PWD/pflege.html"
python "$ui/r1_bilder.py" "$PWD/pflege.html" bilder-r1 after
python "$ui/paket.py" Lagerverwaltung-DEV-R1.zip "$A" "$B" "$tree"
```

belegung_test.py verändert nur die Eingabe des Szenarios vor dem Versand an den lokalen Dienst. Der Dienst liefert die echten Antworten. Der Bildlauf verwendet die reguläre Oberfläche und unterbricht bei B2 nur die Rückmeldung nach bestätigter Speicherung. Der bestehende Neustarttest prüft zusätzlich die positive Bestätigung derselben Kennung. Chromium mit emulierter Berührung und Prüfung der zugänglichen Rollen ersetzt keinen Gerätetest mit Sprachausgabe.
