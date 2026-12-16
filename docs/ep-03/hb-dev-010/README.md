# Lagerjournal für synthetische Daten

HB-DEV-010 · Nacharbeit R1 · Anleitung R02 · 16.12.2026 · Atlas1-A · EP-03.01b · Zielversion V1.0.0 · zur Prüfung

[Auftrag #42](https://github.com/pahlborn/huepfburg-verleih/issues/42) · [HB-LAG-Z01, US01 und D01 jeweils R01](https://github.com/pahlborn/huepfburg-verleih/blob/d5feb2f41c19c9445c4567b79ecba3721051aa4c/docs/ep-03/lagerpflege-r01.md) · [Vorgänger der Vorschau](https://github.com/pahlborn/huepfburg-verleih/commit/4d763199767633d3a0e633d1472caa064b707519)

Der Vermieter kann einen früheren Tagesbestand samt Herkunft rekonstruieren. Dafür ergänzt das Journal die lesende Vorschau um einen lokalen Ereignisspeicher. Es gibt keine Oberfläche, echten Konten, Netzaufrufe oder Schreibzugriffe auf Buchungen. Nur mit erfundenen Daten in einer eigenen DEV-Datei verwenden.

## Ausprobieren

Im Projektstamm mit Node 24 oder 26 ausführen. Die Tests verwenden temporäre Dateien. Das kurze Beispiel arbeitet im Speicher.

```sh
node --test dev/lager-journal/*.test.mjs
node --input-type=module <<'JS'
import {openJournal} from './dev/lager-journal/journal.mjs'
const j=openJournal(':memory:',{demo:['catalog','stock']})
try {
  const basis={articleId:'mat',date:'2027-01-01'}
  j.write('demo',{...basis,id:'1',kind:'article',fields:{
    number:'Demo 1',name:'Matte',unit:'Stück',kind:'Zubehör',mode:'bulk',inspection:null}})
  j.write('demo',{...basis,id:'2',kind:'in',part:'Los-A',qty:12,reason:'Erster Zugang'})
  console.log(j.snapshot('2027-01-01').scenario.stock.mat)
} finally { j.close() }
JS
```

Für die Wiederöffnung zweimal denselben lokalen SQLite-Pfad an openJournal übergeben und dazwischen close aufrufen. Das erste Schema speichert pro bestätigter Meldung die Reihenfolge, eindeutige ID, Wirksamkeit, handelnde Testidentität, UTC-Erfassungszeit und JSON-Inhalt. Die Auswertung gilt bis einschließlich Stichtag, am selben Tag in Einfügereihenfolge. Spätere Korrekturen mit früherem Wirksamkeitsdatum fließen rückwirkend ein. Der Erfassungszeitpunkt dient dem Nachweis. Es gibt keine zweite Zeitachse für den damaligen Wissensstand.

## Schreiben

Die aufrufende Testumgebung legt je Testidentität die erlaubten Bereiche fest. Ohne Zuweisung ist kein Schreiben möglich. Das Journal prüft den Bereich bei jedem Aufruf von write(actor, event). Angaben im Ereignis erteilen keine Rechte. Dies simuliert D6 aus #12 und ersetzt keine Anmeldung oder Dateizugriffskontrolle.

Jede Meldung braucht die Felder id, articleId, kind und date. Für date gilt YYYY-MM-DD. Die erste Annahme liefert true, die identische Wiederholung false. Eine andere Meldung mit derselben ID oder eine ungültige Zeitfolge löst einen Fehler aus. Die Transaktion prüft auch später wirksame Abgänge und wird bei Fehlern vollständig zurückgerollt.

| Bereich | kind | Inhalt |
|---|---|---|
| catalog | article, edit | fields wie im Beispiel, bei Änderungen nur geänderte Felder. Optional rentCents, depositCents und exchangeGroup. Die Referenz liefert Angebote und Zuordnungen. |
| catalog | inventory | part und neue manuelle number. Artikelnummern und Inventarnummern sind im jeweiligen Nummernkreis eindeutig. |
| stock | expected, zero | Ankündigung mit qty und expectedAt oder bestätigter Nullbestand. Ohne Bestandserfassung bleibt der Bestand unbekannt. |
| stock | in, out, correction | part, vorzeichenbehaftete ganze qty und reason. Zugang auf neuer Position, bei single genau ein Stück mit inventory. Optional bought, expectedId für Teilzugang und locations. Abgang negativ. Zusätzliche Mengen neben bereits geprüften Resten auf eigene Position buchen. |
| stock | place, split | part und locations als Liste aus site, place und qty. Verteilung ersetzt bisherige Plätze. Beim Teilen zusätzlich newPart, qty und ggf. remainingLocations für den Rest. Nicht verteilte Stücke bleiben ohne Platz. |
| stock | state | part, reason und state aus ready, defect, repair, lost oder retired. Optional plannedEnd. Eine Rückkehr braucht eine Kontrolle. Ein Plandatum allein gibt nichts frei. |
| stock | use | part, start und end einschließlich des letzten Miettags, date gleich end, issued als Wahrheitswert. Manuelle Meldung abgeschlossener Nutzung. |
| inspection | inspect | part bei Einzelstücken, null für den vorhandenen Mengenbestand. result ist pass oder fail. Eine angegebene due muss der Berechnung entsprechen. |

Die Positions-ID bleibt beim Umnummerieren stabil. Das Aufteilen übernimmt den bisherigen Nachweis und verweist mit origin auf das Ursprungslos. Ortswechsel ändern die Menge nicht. Zustand und Prüfung bleiben getrennt. Eine Prüfung erfasst ausschließlich Positionen im Zustand ready. Defekte, in Reparatur befindliche, verlorene und ausgemusterte Stücke bleiben außen vor. Erst nach der Rückkehr zu ready und bestandener Kontrolle sind sie wieder verfügbar. Eine erfolglose Sammelprüfung sperrt alle einbezogenen Teilmengen.

[Die erste Fassung](https://github.com/pahlborn/huepfburg-verleih/blob/4c16eeaad7464bb0fb687818f4eb8acc3100c408/docs/ep-03/hb-dev-010/README.md) konnte Prüfungen während einer Reparatur oder eines Defekts speichern. Solche Einträge bleiben im Ereignisspeicher. Wenn kein Stück prüfbar war, erscheinen sie beim Einlesen nicht als Prüfnachweis. Neue Prüfungen ohne prüfbare Stücke werden abgewiesen. Es gibt keine automatische Bestandsbuchung aus einer Zustandsänderung.

## Prüfregeln und Vorschau

Das Feld inspection kann fehlen (ungeklärt), null sein (prüffrei) oder ein Intervall enthalten. days oder months bestimmen die Zeitgrenze. Bei Einzelstücken kann uses mit count gleich rental oder day die Zeitgrenze ersetzen oder ergänzen. Die zuerst erreichte Grenze sperrt. Ohne Ausgabe zählt die Nutzung null. Eine bestandene Prüfung setzt den Nutzungszähler zurück. Für Mengenartikel gilt ein gemeinsamer Zeitnachweis ohne Nutzungszähler.

Der feste Sammelturnus folgt dem letzten gültigen Termin des Artikels. Bei einem abweichenden, früher mitgespeicherten Termin gilt beim Einlesen der neu berechnete Artikeltermin. Neue Meldungen mit abweichender Fälligkeit werden abgewiesen. Die Reihenfolge der Zugänge, eine Teilung oder der alte Termin eines wiedergefundenen Loses haben darauf keinen Einfluss. Eine Änderung des Prüfverfahrens startet den Turnus neu. Eine reine Änderung der Erinnerungen lässt ihn bestehen.

Der nächste Termin richtet sich normalerweise nach dem tatsächlichen Prüftag. Nur mit fixedAllowed und fixed bleibt bei vorgezogener Prüfung der bisherige Turnus erhalten. Erinnerungen sind lokale Terminvorschläge 30, 7 und 1 Kalendertag vorher. reminders ersetzt diese Liste. Für reine Nutzungsgrenzen wird kein Datum geschätzt. Entscheidung 10 bleibt offen.

- snapshot(asOf) liefert den Tagesstand, Bewegungen und Prüfungen. Die technischen Schreibdaten bleiben lokal.
- exportAt(journal, scenario) in adapter.mjs ergänzt den Stand um die Anfrage und simulierte Bindungen. Der Packbeginn darf frühestens am Stichtag liegen. Die Vorschau verwendet halboffene Zeiträume und den am Stichtag bekannten Bestand.
- previewAt(journal, scenario) ruft die bestehende Vorschau auf. Für ausschließlich nutzungsabhängige Regeln ist dieser Aufruf erforderlich. Der alte Kern erwartet Kalendertermine. Der Adapter deaktiviert dafür nur in der Rechenkopie die Kalenderprüfung, sperrt fehlende oder verbrauchte Nachweise als Ausfälle und stellt Regel, Prüfstatus und geprüfte Menge im Ergebnis dar. Die Originaldaten bleiben erhalten.
- [R1 und R6](https://github.com/pahlborn/huepfburg-verleih/tree/96996c43953354f83694b1fdcc696768102fe60c/dev/lager-journal/exports) verwenden Zeitintervalle und funktionieren direkt mit preview(scenario, catalog). Die Gegenprüfung in der Oberfläche gehört zu #43.
