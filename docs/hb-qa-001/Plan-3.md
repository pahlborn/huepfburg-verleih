# Vorabplan · dritte Prüfserie

## PK-19 · K01–K30

[Entscheidung vom 13.12.2026](https://github.com/pahlborn/huepfburg-verleih/issues/12#issuecomment-7673430281). Stichtag ist die gleiche Uhrzeit in Europe/Berlin, 14 oder 3 Kalendertage vor bestätigter Übergabe. Eingang bis einschließlich Stichtag erhält die günstigere Stufe. Die reguläre Staffel gilt ohne Wetterfall. Bemessungsgrundlage 229 EUR nach Rabatt inklusive Zubehör, ohne Kaution und Lieferkosten. Die berechneten Stichtage für 09:00 Uhr werden gegen explizite Zeitpunkte mit festem UTC-Versatz geprüft.

- 14 Tage jeweils eine Sekunde vor, genau auf und eine Sekunde nach Stichtag. 0 / 0 / 11450 Cent.
- 3 Tage entsprechend 11450 / 11450 / 16030 Cent.
- Je fünf Übergaben pro Grenze. Sommerzeit, Frühjahrswechsel, Herbstwechsel, Jahreswechsel und Schaltjahr. Beide Node-Versionen jeweils in UTC und Europe/Berlin. Die Rechnerzeitzone darf keinen Unterschied machen.

## PK-04 und PK-06 · MySQL-Versuch im getrennten lokalen Testbestand

Nur synthetische Daten, keine Verbindung zu TEST. Pro Fall einen neuen Bestand in einer nur für diesen Lauf angelegten Datenbank verwenden. Jede Reservierung umfasst Burg und vollständige bestätigte Zubehörmenge an allen Tagen. Ohne ausreichenden Vorrat kein Teilabschluss. Die fachliche Vormerkung 6/4/2 ist separat von der verbindlichen Belegung zu behandeln.

- S01–04 Alle vier geordneten Paare Anfrage und Direktweg, ohne Kalenderauskunft. Nach Erfolg der ersten Buchung identische Burg und Zeitraum ablehnen, exakt ein Bestandseintrag je Tag und Artikel.
- S05 Zwei verschiedene Burgen, beide benötigen sechs von zehn Matten. Je Runde genau ein vollständiger Erfolg und vier verbleibende Matten. Zwei unabhängige Verbindungen, 20 Runden.
- S06 Zwei Burgen und zwölf Matten. Beide erfolgreich, Rest null.
- S07 Mehrtägige Buchung, letzter Tag belegt. Vollständiges Rollback auch für frühere freie Tage.
- S08 Während der Transaktion abbrechen. Keine Restbelegung, Neuversuch möglich.
- S09 Veraltete Freigabe nach Neubuchung. Neue Belegung bleibt unangetastet.
- S10 Antwortverlust, identische Referenz erneut senden. Keine weitere Abbuchung vom Bestand. Geänderte Nutzdaten unter gleicher Referenz ablehnen.
