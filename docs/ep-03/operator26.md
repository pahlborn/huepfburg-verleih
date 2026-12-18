# HB-DEV-026 · I04 · Anschluss des Betreiberprofils

[Auftrag](https://github.com/pahlborn/huepfburg-verleih/issues/82) · [Kernvertrag](reset26.md) · [Adapter](../../dev/operator26/profile.mjs) · [synthetischer Vertragstest](../../tests/operator26.mjs)

`operate(input, mode, fingerprint)` baut die Schnittstellen für den unveränderten Kern im Speicher auf und ruft ihn unmittelbar auf. Der Einstieg kapselt die Freigabe je Modus. Der direkte Aufruf des Kernprogramms mit einem beliebigen Profil umgeht diese Prüfung. Es gibt hier weder einen CLI-Einstieg noch einen Zieltreiber. Keine Aufnahme ins Kundenpaket.

## Private Grenze

Der private Aufrufer schützt Code, Schlüssel, Laufdatei und lokale Uhr. Er stellt die unabhängig geprüften `pins`, den expliziten `scope` einschließlich Kontrolltagen und Sonderbelegen, eine stabile `runId`, `key`, `path`, eine neue Verbindung über `connect()` sowie die schmale bedingte Operation `remove(calendar,id,options)` gemäß Kernvertrag bereit. Er muss die Sperre auch bei Prozessabbruch halten, parallele Änderungen verhindern und Fehler vor der Ausgabe auf neutrale Codes reduzieren. Keine Weitergabe von Rohdaten. Ein unklarer Ausgang hält die Buchung geschlossen.

Die sieben getrennten Ed25519-Prüfschlüssel in `keys` sind ein DEV-Vertragsvorschlag. Die privaten Quellen müssen unabhängig kontrolliert werden. Unterschiedliche Schlüssel allein belegen keine organisatorische Trennung oder Wahrheit der Messung. Die Testdoppel erzeugen kurzlebige Schlüssel im selben Prozess. Keine Vorgabe zur Beschaffung eines Signaturdienstes.

`read(role,nonce)` liefert UTF-8-JSON als Zeichenkette `payload` und die Signatur der exakten Bytes als Buffer `signature`. Inhalt ist das Array `["HB026/I04",role,nonce,at,binding,data]`. Die lokale Erfassung erfolgt innerhalb des Anfragefensters von höchstens 30 Sekunden, Zeit in Unix-Millisekunden. `binding` ist SHA-256 über JSON von `[runId,pins,scope,mode,fingerprint]`, bei Vorschau mit null. Alle Quellen verwenden dieselbe Feldreihenfolge und ermitteln den Kontext aus dem separat hinterlegten Auftrag. Die Abfrage liefert ihnen keine Sollantworten. Feldformen und Negativfälle stehen im Vertragstest.

| Quelle | Geprüfte Beobachtung |
| --- | --- |
| identity | Vollständige Zielzuordnung, Konfigurationsdigest, Betriebsart, Kalenderrolle und Metadatensicht. Der Kern prüft die tatsächliche DB-Verbindung zusätzlich. |
| permit | Freigabe-ID, Ablauf, Modus, Plan, Ziel, Umfang und bei Eingriffen der konkrete Rückspielbeleg. Bei Wiederaufnahme dieselbe Freigabe-ID und Sperre mit neuem Modusbeleg. |
| pause | Geschlossener Eingang, gestoppter Zeitgeber, gesperrte Wiederholung, leere Arbeitslisten sowie übereinstimmende Journal- und Quittungsdigests für Zahlung, Versand und Erinnerungen. |
| calendar und ownership | Durchgängige Seitenfolge desselben Stands und unabhängige Herkunft je Ereignisdigest. Keine Ableitung aus Titel oder Datum. Nur ein bestätigtes cancelled mit HTTP 200 für genau diese Kalender- und Ereignis-ID. 410 bleibt ungeklärt. Vor Entfernung erneuter Gesamtvergleich, danach bedingter Zugriff ohne Benachrichtigung und Kontrolle durch den Kern. |
| restore | Gesondertes Rückspielziel, Belegkennung und identische Digests für Original und Rücklesung von DB und Kalender. Der Kern vergleicht den Erstbeleg mit dem tatsächlichen Ausgangsstand. |
| customer | Vor Eingriff vollständige Messreihe und unabhängige Prognose aus der Rückspielprobe. Nach Commit erneute Istprüfung mit aktuellem Kalenderdigest und DB-Digest über die geöffnete Verbindung. Pro Miettag zählen blockierende Aufträge, Dispositionen, manuelle Sperren und externe Belegungen. Nur vier Nullwerte ergeben frei. |

Die privaten Quellen verantworten vollständige Bestandsabfragen, die Normalisierung der Belege, die fachliche Berechnung der Blockaden und die Durchsetzung von If-Match. Eine Abweichung erst nach Commit kann den Abschluss sperren, aber bereits bestätigte Wirkungen nicht zurücknehmen. Kein automatischer Rückweg.

## DEV-Prüfung

Mit der lokalen MariaDB und dem vorbereiteten Treiberpaket gemäß Projektanleitung nur `node --test tests/operator26.mjs` ausführen. Die isolierte Instanz wird verworfen. Die Prüfung umfasst Vorschau, Sperren vor Änderung, Abbruch nach Laufanlage, Drift trotz gleichem ETag, Wiederaufnahme und erneute Kontrolle. Sie bestätigt keine externe Installation, Freigabe oder Wiederherstellung.

## I04-R1 · Herkunft und Aufhebung

Der [Kernvertrag](reset26.md) beschreibt die Pflichtmatrix. Die signierte Quelle `ownership` muss zusätzlich zum aktuellen Ereignisbestand die unabhängig ermittelte historische Zuordnung `history` des ursprünglichen Auftrags über alle Phasen stabil belegen. Ohne Ausnahme ist die Zuordnung leer. Die Quelle `permit` bindet den freigegebenen Umfang einschließlich dieser Belege. Ein Beleg, der nur aus dem Fehlen einer Zeile erzeugt wurde, ist unzulässig.

Bei Fremdterminen enthält die signierte Zeile `origin="foreign"`, den Digest des vollständigen Rohereignisses, die fremde Reservierungsangabe unverändert in `ref` (sonst null) und den Digest `receipt` eines unabhängigen Herkunftsnachweises. Dieselbe Belegkennung muss im genehmigten Umfang stehen. Der Kern vergleicht den Digest einschließlich der hinzugefügten Herkunft. Das Kalenderdoppel simuliert diese Grenze mit zwei Schlüsseln. Die Unabhängigkeit realer Quellen ist damit nicht geprüft.

Die signierte Kalenderseite liefert in `deleted` je aufgehobenem Ereignis exakt `{calendar,id,http:200,status:"cancelled"}` nach Prüfung der konkreten Ressource. Der Adapter übergibt die positiven Belege als `cancellations` und daraus die IDs als `gone`. Der Rückspielvergleich behält die normalisierte Form mit Ereignissen und IDs. Bei unklarer Antwort stoppt auch die Wiederaufnahme.
