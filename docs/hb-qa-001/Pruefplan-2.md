# Vorabfestlegung · PK-04, zweite Prüfserie · 13.12.2026

Ausgangspunkt ist der Prüfentwurf e9aae96 und das unveränderte DEV-Paket von 1681c3d aus Laeufe.md. Node 24 und 26. Keine Netcup-Konfiguration. Jeder Paketlauf verwendet die synthetischen Testdoubles aus tests/booking.mjs. Für die isolierte Gegenprobe wird nur der Aufruf in der Testumgebung an einen lokalen Speicherprototyp geleitet. Die Anwendung selbst wird nicht editiert.

## Vergleich D01–D13

Erst alle D-Fälle aus Zusatztests.md unverändert ausführen. D05 und D06 sollen den bekannten Fehler zeigen. Danach dieselben Eingaben, Prüfbedingungen und Statuscodes mit vorgeschaltetem Prototyp wiederholen. Kein Ändern der Sollwerte. Ziele sind 13/13, 409 vor jedem zweiten Auftrag für einen belegten Termin, genau ein Kalendereintrag und keine zusätzliche Mail oder Zahlung. Der Prototyp darf keinen erlaubten zweiten Termin blockieren.

## Grenzen und Wiederanlauf

- G01 Zwei überlappende Anfragen mit gleichem Randtag konkurrieren. Auch bei gemeinsamer Sekunde genau ein Gewinner und kein Teilbestand für den Verlierer.
- G02 Selbe ID und Nutzdaten nach Antwortverlust. Ein Ergebnis und ein Satz Nebenwirkungen. Geänderte Nutzdaten bei gleicher ID ablehnen.
- G03 Der Server weist eine Eingabe vor Außenwirkung sicher ab. Eine neue korrekte Anfrage darf anschließend buchen.
- G04 Unbekannter Ausgang bei Verbindungsverlust nach Anlage. Erneuter Aufruf und fremde Buchung dürfen keine weitere Anlage auslösen, auch nach erneutem Öffnen des Speichers.
- G05 Erledigte Freigabe mit richtiger Referenz. Veraltete Freigabe darf die neue Buchung nicht entfernen. Alter Versuch darf nicht erneut anlegen.
- G06 Verschiedene Burgen für denselben Zeitpunkt unabhängig zulassen. Fehlendes Zubehör ist nicht Bestandteil dieses Burgentests.
- G07 Bedientechnisch gleichzeitiger Start von Anfrage und Direktweg mit unterschiedlichen IDs. Je Richtung eine Reservierung, nur der Sieger sendet oder startet den Checkout.
- G08 Zwei unabhängige Prozesse greifen über separate Datenbankverbindungen auf denselben Zeitraum zu. In jeder von 20 Runden genau ein Gewinner, ein Konflikt, eine belegte Buchung.
- G09 Bei belegter Datenbankschreibsperre keine Weiterleitung. Nach Aufhebung erneute Prüfung mit unveränderten Daten möglich.

Die Ausgangsprüfung unterscheidet technische Ablehnung, Konflikt und ungeklärten Status. Fehlende, mehrdeutige oder unklare Ergebnisse dürfen nicht als Belegungserfolg zählen. SQLite ist nur ein lokaler Versuchsaufbau. Kein Rückschluss auf MySQL, auf bestehende Altdaten oder auf einen sicheren Betrieb in TEST. Keine Freigabe von Änderungen durch diese Prüfserie.

## W · Warenkorb und T · Stornofristen

- W01 Original aus tests/cart-ui.py auf 1440 px, höchste Priorität für den unveränderten Test. Bei Abbruch Zeile dokumentieren.
- W02 Dieselbe Prüfung in einer lokalen Kopie mit einer CSS-Überschreibung ausschließlich im Browser für Buttons im Warenkorb. Beschränkung der animierten Eigenschaften auf Farben. Keine Wartezeit hinzufügen. Drei unabhängige Läufe mit jeweils 1440, 390 und 320 px. Originaler Sollwert bleibt mindestens 2 px direkt nach Fokus.
- T01–T06 Reguläre Übergabe 10.07.2027, 09 Uhr Ortszeit. Grundlage 199 EUR plus 30 EUR Zubehör. Je eine Sekunde vor, genau auf und nach der Grenze von 14 und 3 Tagen. Erwartung 0/0/114,50 EUR und 114,50/114,50/160,30 EUR. Die Probe liest die Staffel aus dem geprüften Quellstand.
- T07–T08 Unterschied zwischen Kalendertagen und verstrichenen Stunden bei Umstellung der Uhr. Bei Übergabe am 03.04. bzw. 06.11.2027 jeweils um 09 Uhr und Absage 14 lokale Tage zuvor um 09 Uhr 335 bzw. 337 Stunden Zeitabstand erwarten. Fachliche Abweichungen offen ausweisen. Keine eigenständige Vertragsänderung.
