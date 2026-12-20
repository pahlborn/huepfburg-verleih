# Dispositionskalender für Vermieter

[HB-DEV-021 · EP-02 und EP-03](https://github.com/pahlborn/huepfburg-verleih/issues/67) · R01 · 17.12.2026 · Lokale Entwicklungsversion · [Vorgänger HB-DEV-019](https://github.com/pahlborn/huepfburg-verleih/blob/4e565986e02f68a6a411145e72438db01bd887dd/dev/kalender/README.md)

Verwende ausschließlich erfundene Daten. Kalender und Lager arbeiten mit demselben lokalen Bestand. Gespeicherte Änderungen bleiben nach dem Neustart erhalten. Es gibt keinen externen Versand, keine Zahlungen und keinen Abgleich mit dem Google-Kalender.

## Kundenformular und Disposition gemeinsam starten

Verwende den gemeinsamen Prüfstand von [HB-DEV-020](https://github.com/pahlborn/huepfburg-verleih/issues/66) und [HB-DEV-021](https://github.com/pahlborn/huepfburg-verleih/issues/67). Baue das Kundenpaket vor der ersten Anfrage. Folge der [lokalen Einrichtung](../innodb/local.md) bis einschließlich `start_fixture`. Damit stehen in derselben Shell die private Instanz, `HB_DEV_SOCKET` und das Paket mit installierten Abhängigkeiten bereit. Die Instanz ist ein temporärer Prüfbestand. Vor dem Beenden bei Bedarf nach Anleitung exportieren.

```sh
export ESBUILD=/pfad/esbuild
export HB_DEV_NOW=2027-05-01T10:00:00+02:00
HB_DEV_CUSTOMER=1 LAGER_ROLE=owner node dev/kalender/server.mjs innodb 0
```

Der Dienst zeigt zwei lokale Adressen. Öffne die erste für die Disposition und die zweite in einem anderen Tab für das Kundenformular. Nutze für das Beispiel den 10. Juni 2027. Für eine andere Testzeit starte den Kalender mit geänderter Uhr und derselben laufenden Instanz erneut. Im Lesemodus (`LAGER_ROLE=read`) gibt es nur die erste Adresse. Die Kundenansicht hat keinen Zugriff auf die internen Aktionen.

Unter **Übergabezeiten** kannst du für jede Richtung bis zu 48 reguläre Angebote eingeben. Abholung und Rückgabe am Lager erhalten einzelne Uhrzeiten, für beide Fahrten zum Kunden trägst du jeweils den Beginn eines Zweistundenfensters ein. Die Liste ist anfangs leer. Sie enthält keine Buchungen oder Verfügbarkeiten und liegt separat als lokale Einstellung bei der Testinstanz. Über `HB_DEV_OFFERS` kannst du einen eigenen Dateipfad für die Wiederverwendung angeben. Änderungen gelten für neu geladene Kundenformulare. Der Dienst liest die Belegung für den Kalender direkt aus dem gemeinsamen Bestand und prüft das Material vor jeder Vormerkung erneut.

## SQLite zum lokalen Vergleich

Verwende Node.js 24 oder 26 und esbuild. Führe diesen Befehl im Projektstamm aus. Ersetze die Pfade durch den Speicherort von esbuild und die lokale Testdatenbank.

```sh
ESBUILD=/pfad/esbuild LAGER_ROLE=owner node dev/kalender/server.mjs /pfad/zur/datenbank.sqlite 8788
```

Öffne [den Kalender](http://127.0.0.1:8788/) im Browser. Lass das Terminal geöffnet. Mit **Strg+C** beendest du den Dienst. Verwende beim nächsten Start dieselbe Datenbankdatei. Mit `LAGER_ROLE=owner` kannst du planen, Material übergeben, prüfen, freigeben und das Lager pflegen. Für den Lesemodus starte den Dienst mit `LAGER_ROLE=read`. Das gilt für Kalender und Lager. Die Rollen dienen der lokalen Prüfung. Eine Anmeldung ist nicht eingerichtet.

### Mit einem neuen Beispielbestand starten

Für die folgende Probe brauchst du eine neue, leere Testdatei. Nutze das Beispiel nur einmal pro Datei. Es legt unter anderem vier Matten an. Führe die Befehle im Projektstamm in derselben Shell aus. Ersetze den Pfad zu esbuild.

```sh
demo=$(mktemp -d)
echo "$demo"
node --input-type=module -e "import {seed} from './dev/disposition/examples.mjs'; seed(process.argv[1])" "$demo/lager.sqlite"
ESBUILD=/pfad/esbuild HB_DEV_NOW=2027-05-01T10:00:00+02:00 node dev/kalender/server.mjs "$demo/lager.sqlite" 8788
```

Der Dienst verwendet hier eine feste Testzeit. Zum Beispiel kannst du für den 10. Juni 2027 eine Partyburg vormerken. Für die spätere Ausgabe starte den Dienst mit derselben Datei und einer Zeit innerhalb der vereinbarten Miete, etwa `HB_DEV_NOW=2027-06-10T09:00:00+02:00`. Lass `HB_DEV_NOW` weg, wenn die Uhr mitlaufen soll.

## Einen Tag finden

Die Pfeile am Wochenplan wechseln die Woche, die Pfeile am **Tagesablauf** den Tag. Mit dem Datumsfeld springst du direkt zum gewünschten Termin. **Heute** führt zum aktuellen Tag des lokalen Dienstes. Unter **Alle Vorgänge dieser Woche** findest du die Vorgänge für den angezeigten Zeitraum. Der Dienst kann zusätzlich ältere Vorgänge mit noch offenen Rückgaben oder Prüfungen anzeigen. **Offene Punkte** zeigt unter anderem Engpässe und ausstehende Rückgaben.

## Im Kundenformular zwischen Buchung und Anfrage unterscheiden

Wähle eine Burg und einen Mietzeitraum. Übernimm angebotene Zeiten oder gib eigene Wünsche für beide Übergaben und den Feierbeginn an. Leere Zeitangaben bleiben offen. Wähle in Schritt 3 den Untergrund und in Schritt 4 das gewünschte Zubehör.

- **Regulärer Weg** · Eine einzelne Burg auf geeignetem Rasen oder einer geeigneten Wiese, ohne Extras oder nur mit Safety-Set 1, kommt für eine Sofortzahlung infrage. Die übrigen Prüfungen gelten weiterhin. Die Zahlung wird in DEV nur simuliert. Auch die reguläre befristete Vormerkung ist weiterhin möglich.
- **Unverbindliche Anfrage** · Wähle zum Beispiel **Hartfläche**. Safety-Set 2 ist nicht vorausgewählt. Auch ohne Zubehör oder bei eigener Absicherung bleibt es eine Anfrage. Ebenso gilt das für eine Halle, einen anderen oder noch unbekannten Untergrund, ungeklärte Verankerung, Safety-Set 2 oder Schallschutz. Nach dem Entfernen von Set 2 bleibt die Verankerung zu klären. Der Richtpreis dient zur Orientierung. Prüfe die Angaben und wähle **Unverbindlich anfragen**. Die Eingangsseite und die lokale Nachricht nennen die Referenz. Es erfolgt keine Zahlung. Weder Burg noch Zubehör sind reserviert. Der Termin bleibt für andere buchbar.

## Unverbindliche Anfragen bearbeiten

1. Öffne **Anfragen**. Die Liste umfasst alle Wochen. Wähle die Referenz und vergleiche Wunschtermin, Modell, Untergrund, Zubehör und Hinweise mit dem Eingang. Im Lesemodus kannst du die Anfrage einsehen.
2. Wähle **Eignung prüfen**. Dokumentiere den geprüften Aufstellort, die geeignete Verankerung und den Fallschutz für diese Burg. Eine Kundenangabe allein genügt nicht. Prüfe zuerst geeignete Lösungen am Standort. Wassersäcke sind die letzte Option und lassen sich hier nicht vormerken. Wurde Safety-Set 2 angefragt, kläre die Alternative einschließlich Safety-Set 1 und der geplanten Zeiten ausdrücklich mit dem Kunden.
3. Stimme beide Übergaben und den Feierbeginn ab. Ergänze Packbeginn und erneute Einsatzbereitschaft. Dokumentiere die Absprache und bestätige die Eignung. Die **Vorschau** hält nichts frei.
4. Wähle **Erneut prüfen und befristet vormerken**. Der Dienst prüft Termin und Material erneut. Ist zum Beispiel die Partyburg inzwischen belegt, bleibt die Anfrage offen. Die bestehende Buchung bleibt erhalten. Bei Erfolg findest du die Vormerkung über **Vorgang öffnen**. Die Buchung bestätigst du gesondert.

**Ablehnung** · Ist der Auftrag nicht möglich, wähle bei der offenen Anfrage **Ablehnen**, gib **Absagegrund** und **Begründung** an und bestätige mit **Anfrage ablehnen**.

Unter **Anfragen** → **Auswertung** siehst du die Anzahl nach Modell, Untergrund und Ergebnis, einschließlich der Absagegründe. Daraus lässt sich kein entgangener Umsatz ableiten.

## Eine Vormerkung bearbeiten

1. Öffne eine reguläre Onlinevormerkung ohne Zeitplan im Kalender unter **Termin offen**. Material ist für die gewünschten Tage vorläufig vorgemerkt. Gleiche die Referenz, den Kundenwunsch und die ursprüngliche Prüffrist mit dem Eingang ab.
2. Wähle **Termin abstimmen**. Trage nach Rücksprache Packbeginn, beide Übergaben, Feierbeginn und erneute Einsatzbereitschaft ein. Berücksichtige Rücktransport, Reinigung, Trocknung und Kontrolle. Dokumentiere die Absprache. Bei einer Abweichung kläre alle betroffenen Zeiten einzeln mit dem Kunden und bestätige erst dann die Zustimmung.
3. Prüfe den Vorschlag über die Vorschau. Sie ändert keine Belegung. **Zeitplan speichern** übernimmt die Abstimmung. Bei einem Konflikt bleibt der bisherige Stand bestehen. Solange die Buchung offen ist, kannst du den Zeitplan erneut ändern.
4. Prüfe Untergrund, Nachweise, Material, Logistik und Frist. Erst **Buchung bestätigen** bestätigt den Vorgang. Wunsch und bestätigter Plan bleiben getrennt sichtbar.

**Eigenabsicherung** · Steht der Eignungsnachweis noch aus, wähle **Eigenabsicherung prüfen**. Dokumentiere Standort und Nachweis. Die Kundenangabe allein genügt nicht.

**Telefon** · Wähle **Telefonanfrage** oder das **+** bei der gewünschten Burg. Prüfe Datum und Uhrzeiten unter **Zeiten anpassen**. Markiere **Lieferung** und **Abholung beim Kunden** jeweils nur für die vereinbarte Fahrt. Das Zubehör kann zunächst offenbleiben. **Vorschau** prüft den Termin. Erst mit **Vormerken** hältst du die Burg für die Anfrage frei.

**Zubehör** · Öffne dieselbe Referenz und wähle **Zubehör bearbeiten**. Markiere für das Mattenbeispiel **Set 1 mit Fallschutzmatten**. Lass die Grundausstattung mit Tasche und Gebläse ausgewählt. Trage die Anzahl der Matten ein, die du jetzt vormerken willst. Brauchst du sechs Matten und merkst vier vor, fehlen noch zwei. Wiederholtes Speichern derselben Menge belegt keine weiteren Matten. Änderst du die Vormerkung auf drei, wird eine frei. Prüfe vor einer Erhöhung erneut die Verfügbarkeit.

**Engpass** · Eigene Matten des Kunden zählen erst mit Eignungsnachweis für Burg und Standort. Bestelltes Material zählt erst nach Eingang, Kontrolle und Freigabe. Ein Ersatzvorschlag hält kein Gerät frei. Ist es bei der Bestätigung inzwischen belegt, bleibt der Engpass offen. Bestätigter Ersatz gilt nur für diesen Einsatz.

**Entscheidung** · Prüfe vor der Zusage, ob das gesamte benötigte Material abgedeckt ist. Mit **Frist prüfen** prüfst du die interne Entscheidungsfrist. Bei Fristablauf bleibt die Entscheidung offen und das Material vorgemerkt.

**Lager** · Öffne **Lagerverwaltung** direkt aus einem Vorgang. Mit **Zurück zum Vorgang** gelangst du wieder zu derselben Referenz. Prüfe die verbindliche Belegung im Kalender.

## Zeiten und Sperren prüfen

Alle Zeiten gelten für Berlin. Plane für Selbstabholung und Rückgabe am Lager die genaue Uhrzeit ein. Für Lieferung und Abholung beim Kunden gilt jeweils ein Zweistundenfenster. Die Burg ist vom Packbeginn bis zur erneuten Einsatzbereitschaft belegt. Berücksichtige auch verspätete Rückgaben, Reinigung, Trocknung und Defekte.

- Eine **Vollsperre** verhindert neue Mieten, deren Mietzeit in die Sperre fällt.
- Bei einer **Übergabesperre** kann eine Miete über den gesperrten Zeitraum laufen, wenn sämtliche Übergaben außerhalb liegen. Kläre Konflikte mit vorhandenen Buchungen einzeln.
- Prüfe bei einer **Anschlussvermietung am Wochenende** die Rückgabe am Samstag zwischen 18 und 20 Uhr, den Beginn der Feier am Sonntag frühestens um 10 Uhr sowie Aufbereitung, Personal und Transport. Die zweite Übergabe darf erst am Sonntag stattfinden.
- Scheitert eine **Umbuchung**, bleiben der bisherige Termin und die zugeordneten Artikel erhalten.

## Ausgeben und zurücknehmen

Öffne in der Buchung **Ausgabe** oder **Rückgabe**. Nutze **Alle auswählen** oder markiere einzelne Artikel. Passe die vorbelegte Menge nur für Teilmengen an. Bestätige die Auswahl einmal für alle markierten Positionen. Abbrechen ändert nichts.

| Beispiel mit sechs Matten | Noch auszugeben | Noch draußen | Zurück |
|---|---:|---:|---:|
| Vor der Ausgabe | 6 | 0 | 0 |
| Vier ausgegeben | 2 | 4 | 0 |
| Drei zurückgenommen | 2 | 1 | 3 |

Bei der Rückgabe zählen die tatsächlich ausgegebenen Exemplare einschließlich Ersatz. Dokumentiere unter **Kontrolle** die Reinigung, Trocknung und Prüfung der zurückgegebenen Artikel. Wähle anschließend **Freigabe** für die wieder einsatzbereiten Artikel. Ausgabe und Rücknahme verändern den Gesamtbestand nicht.

## Offene Rückfragen im Kundenweg

Bei einer regulären Vormerkung folgt die Anrufbitte auf der Eingangsseite dem Prüfstatus. Bei kurzfristiger Rückfrage enthält auch die Nachricht die Anrufbitte. Ist die Rückfrage bereits geklärt, braucht der Kunde nicht erneut anzurufen. Die [TEL-01-Prüfungen](tel01/README.md) unterscheiden die reguläre Dreitagesfrist von der verkürzten 24-Stunden-Probe. Eine unverbindliche Anfrage erhält keine solche Frist.

## Wenn etwas schiefgeht

Nach der Speicherbestätigung siehst du die Referenz, bis der Kalender aktualisiert ist. Scheitert das Nachladen, bleibt die Änderung gespeichert. **Stand neu laden** liest den aktuellen Stand. Erst danach kannst du weiterarbeiten.

- **Stand geändert** · Lade den aktuellen Vorgang und prüfe deine Auswahl erneut. Eine andere Person kann zwischenzeitlich Artikel oder Mengen geändert haben.
- **Speicherung ungewiss** · Lass den Dialog offen. Stelle die Verbindung wieder her und prüfe die Referenz. **Stand abgleichen** sendet denselben Auftrag erneut. War er noch nicht gespeichert, wird er jetzt ausgeführt. Lege dafür keinen neuen Vorgang an.
- **Daten nicht geladen** · Prüfe, ob der lokale Dienst läuft. Aus einer fehlgeschlagenen Abfrage lässt sich keine Verfügbarkeit ableiten.

Weitere Hinweise findest du in der [Lageranleitung](../../docs/ep-03/hb-dev-013/handbuch.md). Das frühere [Offline-Beispiel](../dispo/README.md) verwendet eigene Testfälle. Seine Eingaben werden nicht in den Kalender übernommen.

## Gemeinsame Prüfung

Im Projektstamm nach Build und Paketinstallation. Setze `HB_MARIADB_BASE`, `HB_DEV_PACKAGE`, `ESBUILD` und `CHROMIUM` wie oben beziehungsweise auf die lokalen Programmpfade. Die Python-Prüfungen benötigen Playwright. Jede startet eine eigene Instanz.

```sh
node dev/kalender/contract-test.mjs
node dev/kalender/tel01/clock.mjs
node dev/disposition/examples20.mjs --run
python dev/kalender/ablauf21_test.py
python dev/kalender/dispo21_test.py
for test in offers19 plan19 retry19 ablauf19
do
  python "dev/kalender/${test}_test.py" innodb || exit 1
done
```

Für den Bestandsvergleich in `argus_test.py` benötigst du zusätzlich den gebauten Vorgänger aus #64 und #65 (Baum `60faa8a4901fbbc43e1514f9a7e32d5192deec18`). Setze `HB_LEGACY_SOURCE` auf dessen Projektstamm und `HB_LEGACY_PACKAGE` auf dessen installiertes Paket. Führe `python dev/kalender/argus_test.py` im aktuellen Stand aus. Die Probe prüft den Nachmittagswunsch auf Rasen im aktuellen Dienst und öffnet eine im Vorgänger erzeugte Hartflächenvormerkung im neuen Kalender.

Die [Schnittstellenbeispiele](../disposition/examples20.mjs) zeigen Anfrage, Ablehnung, Übernahme und Zwischenbelegung. Die [Formularprüfung](ablauf21_test.py) vergleicht die unterschiedlichen Kundenwege je Referenz. Die [Dispositionsprüfung](dispo21_test.py) umfasst unter anderem die Übernahme nach Antwortverlust, Neustart und Auswertung. Der bisherige Ablauf `ablauf19_test.py` prüft sechs Formularwege mit Tastatur und Touch bis zur Freigabe und vergleicht die Datenbank vor und nach den Übergaben. Die ältere Datei `online_test.py` bleibt ein gesonderter Kompatibilitätstest mit vorgegebenem Plan. Sie dient nicht als Abnahmenachweis für die neue Zeitwahl.

### S21-01 · Wiederholung und Zwischenbelegung

Bei abweichenden Angaben zum selben Vorgang bitten wir den Kunden, uns zu kontaktieren. Es wird keine neue Kennung vergeben. Bei einer zwischenzeitlichen Belegung wird der Kalender aktualisiert. Die Gegenprobe mit synthetischen Daten, Browser, Adapter und InnoDB läuft mit `python dev/kalender/key_test.py` in der gemeinsamen DEV-Prüfumgebung.

## MS2 2B R02 im isolierten DEV vorführen

Verwende den gemeinsamen lokalen Aufbau oben mit einem frischen, synthetischen Bestand.
Für den Prüffall vom 1. Mai mit Miettag 10. Juni gelten ausschließlich diese **Testwerte**.

```sh
export HB_DEV_NOW=2027-05-01T10:00:00+02:00
export HB_DEV_INVITE_HOURS=24
export HB_DEV_MANDATE_RESULT=valid
export HB_DEV_CARD_UNTIL=2027-06-30
HB_DEV_CUSTOMER=1 LAGER_ROLE=owner node dev/kalender/server.mjs innodb 0
```

1. Unter **Übergabezeiten** die beiden verbindlichen Zeitfenster für Selbstabholung und Rückgabe eintragen. Im Prüffall sind das `09:00-11:00` und `18:00-20:00`. Die einzelnen Wunschzeiten im Kundenformular bleiben davon unabhängig.
2. Auf der Kundenseite Mini-Zirkus für einen Miettag auf Rasen ohne Extras zur Selbstabholung am Vormittag anfragen. In der Disposition **Offene Termine** und dieselbe Referenz öffnen. Alle fünf Uhrzeiten dürfen leer bleiben. Ohne genaue interne Zeiten hält das System den Bestand vom Beginn des Packtags bis zum Ende des gewählten Tages der Einsatzbereitschaft belegt. Die beiden Übergabefenster prüft es vollständig.
3. **Vorschau** verändert nichts. **Reservierung freigeben** erzeugt eine lokale Einladung. Nach ENT-01 gilt eine zentral konfigurierbare Dauer von 24 Stunden ab Versand. Die interne Prüffrist bleibt separat. Ohne beide Fenster gibt es keine Freigabe im neuen Dialog.
4. Über **Einladung öffnen** die Kundenseite auf dem zweiten lokalen Dienst aufrufen. Die Adresse nicht kopieren oder protokollieren. Zum Fortsetzen die Einladung erneut über den Vorgang öffnen. Die Checkbox verwendet ausschließlich den vorhandenen Entwurf R03. Keine Kartendaten eingeben.
5. Die Testeinrichtung über 0 € starten. Bei gültigem simuliertem Ergebnis wird der Auftrag im DEV automatisch angenommen. **Keine** zusätzliche Vermieterbestätigung. Kalender neu laden und den Vorgang in seiner Mietwoche öffnen. Miete offen, Kaution separat. Nachrichten und externer Kalender sind lokale Belege.

Für Gegenproben mit frischem Bestand das Ergebnis auf `open`, `invalid` oder `cancelled` setzen. Ein unbekanntes Ergebnis oder eine fehlende Kartengültigkeit lässt die Klärung offen. Nach Ablauf kann der Vermieter unbenutzte oder endgültig gescheiterte Einladungen kontrolliert ablehnen. Bei ungeklärtem Ergebnis bleibt das Material gebunden. Der Dienst verarbeitet keine externen Rückmeldungen. Der interne Test für eine von der Browserrückkehr unabhängige Rückmeldung läuft direkt am lokalen Dienst.

```sh
node --test tests/ms2-booking.mjs
python3 dev/kalender/r02_test.py
python3 dev/kalender/r02_customer_test.py
python3 dev/kalender/r02_customer_test.py sqlite open
python3 dev/kalender/r02_customer_test.py sqlite invalid
```

## MS2 2B R03 · isolierte Prüfungen

Der DEV-Server verwendet nur lokale Dienste und synthetische Daten. Bei Lieferung bilden die angebotenen Liefer- und Abholzeiten jeweils den Beginn eines zweistündigen Fensters. Bei Selbstabholung gelten die beiden konfigurierten Bereiche. Eine genaue Zeit ist optional. Der Materialbedarf bleibt an der vorhandenen Vorgangsreferenz.

Die oben gezeigte Uhr und der Aufbau gelten weiter. Für M01 eine aktuell gültige Karte mit Ablauf vor Übergabe simulieren, zum Beispiel mit `HB_DEV_CARD_UNTIL=2027-05-31` und `HB_DEV_REPLACEMENT_UNTIL=2027-07-31`. Der Wechsel im Einladungsdialog ist freiwillig und innerhalb der Einladungsfrist möglich. Der bisherige Nachweis bleibt bis zur erfolgreichen Prüfung der Ersatzkarte erhalten. Die Baroption bleibt bestehen.

Für M02 den lokalen Dienst auf demselben Bestand mit Prüfuhr 11. Mai und `HB_DEV_REVIEW_RESULT` neu starten. Pro Start erfolgt ein Prüflauf. Die Folge `error`, `open`, `invalid`, `valid` zeigt zwei Wiederanläufe und eine einmalige Aufgabe am gebuchten Vorgang. Ein abgeschlossener Lauf wird nicht wiederholt. Keine automatische Mail oder Zahlung. Der Lauf betrifft nur den Zeitpunkt 30 Tage vor Mietbeginn.

```sh
node --test tests/ms2-booking.mjs tests/r03-integrations.mjs
python3 dev/kalender/r03_test.py sqlite smoke
python3 dev/kalender/r03_test.py innodb smoke
python3 dev/kalender/r03_test.py sqlite full
python3 dev/kalender/r03_test.py innodb full
python3 dev/kalender/r02_customer_test.py sqlite m01
python3 dev/kalender/r02_customer_test.py innodb m01
```

Die Variantenläufe enden nach dem erneuten Öffnen der bestätigten Buchung. Die fünf lokalen Versandbelege sind kein Postfachnachweis. Die isolierte Komposition in `dev/disposition/test-runtime.mjs` ist weder im lokalen HTTP-Dienst noch im Auslieferungspaket aktiviert. Die Tests injizieren Antworten für die Test-API, den Kalender und die beiden Postfachrollen. Eine spätere Einbindung benötigt eine freigegebene Kundenfassung, einen autorisierten TEST-Host mit geschützter Rückkehrsitzung, die vorhandene Website-Vormerkung, einen dauerhaften bedingt schreibbaren Speicher und einen Abgleich mit den beiden freigegebenen Postfächern. Der interne Versandmodus `deferred` hält den Zugang bis zum bestätigten Versand gesperrt. Niemals Versand oder Einrichtung über die Browser-Rückkehr allein bestätigen.

## MS2 I01 · gemeinsamer DEV-Prüfstand

Der Integrationscommit `cc689af` enthält die unveränderten Bäume der beiden R03-Zweige relativ zu #96. Die Bestandsregel in capacity.mjs gilt auch für die Kalenderprojektion. Ab Ende des geplanten Puffers binden gepackte, noch nicht ausgegebene Stücke ihre volle Menge. Bei Ausgabe zählt die Differenz zwischen Ausgabe und geprüfter Freigabe. Die Tagesverfügbarkeit berücksichtigt die Burg sowie die zugeordnete Tasche und das reguläre Gebläse. Offenes optionales Material bleibt in der Disposition sichtbar. Bei der Anfrage prüft der Dienst die konkrete Stückliste erneut.

Mit frischem Paket, lokalem Chromium und den Einstellungen der R03-Läufe ausführen. Die beiden Smoke-Fälle beginnen in jeder Datenbank mit zwei neuen Kundenanfragen und enden nach der Wiedereinlagerung mit der Auswahl eines Folgetermins. HB_I01_CAPTURE kann auf ein vorhandenes lokales Verzeichnis für synthetische Belege zeigen. Keine Rohdaten veröffentlichen.

```sh
HB_R03_ENGINES=sqlite,innodb node --test dev/disposition/r03-integrity.test.mjs
node --test tests/ms2-booking.mjs tests/r03-integrations.mjs
python3 dev/kalender/i01_test.py sqlite
python3 dev/kalender/i01_test.py innodb
```

### Getrennte TEST-Vorbereitung

Die lokalen HTTP-Dienste bleiben Simulationen. Der getrennte Einstieg `connectTestCandidate` in service.mjs ist ausschließlich für einen isolierten Kandidaten mit eigener Datenbank vorgesehen. Er wird weder beim Start des DEV-Servers noch im Netcup-Paket automatisch aufgerufen. Er erwartet die vertrauenswürdige Konfiguration von test-host.mjs. Vor einer tatsächlichen Nutzung sind Freigabe der Kundenfassung und rechtliche Prüfung M17/M17-R, geschützter HTTPS-Ursprung, eigene Testinstallation, Kalender mit Schreibrecht, zwei freigegebene Postfächer mit Empfangsabgleich, dauerhafter Belegspeicher und Testanbieter mit Null-Euro-Unterstützung nachzuweisen. Keine Live-Konfiguration verwenden.

- Nur der geschützte Host darf `handle` für die Kunden-API und den Anbieter-Webhook bereitstellen. Die Sitzungsablage speichert die Zuordnung serverseitig mit Ablauf und bindet die Rückkehr über ein undurchsichtiges, sicheres HttpOnly-Cookie. Das Fragment der Rückkehr dient nur der Zuordnung. Anbieterstatus immer serverseitig lesen.
- `owner` ausschließlich hinter der internen Berechtigungsprüfung aufrufen. Die Angebotsdaten stammen aus dem isolierten Konfigurationsspeicher. Die Freigabe setzt den Versand intern auf ausstehend. Die Frist beginnt mit bestätigter Übergabe. Nach einem unklaren Ergebnis zuerst dieselbe Referenz mit `sync` abgleichen.
- `resume` und `reviewDue` nur als interne Aufträge ausführen. Eine fehlende Bestätigung hält das Packen gesperrt. Abgleich eines gebuchten Termins verwendet die Buchungsversion unabhängig vom Fortschritt im Lager.
- Für den produktionsnahen persistenten Paketdienst fehlt weiterhin die gesondert freizugebende Integration dieser lokalen Auftrags- und Belegablage. Die simulierten Dienste gehören nicht in dieses Paket. Keine tatsächliche Zustellung oder Betriebsfreigabe aus den lokalen Tests ableiten.
