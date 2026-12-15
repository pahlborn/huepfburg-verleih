# Hüpfburg-Verleih Ahlborn · Arbeitsregeln für Agenten

Diese Regeln gelten für das Repository `pahlborn/huepfburg-verleih` und seine Unterverzeichnisse. Sie erteilen keine Zugriffs- oder Betriebsfreigaben.

## Vor dem ersten Arbeitsschritt

1. Lies das [Auftragsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7649942532), dein zugewiesenes Issue einschließlich der neuesten Kommentare und das [Umgebungsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7667912408). Prüfe Zuständigkeit, erlaubte Umgebung und freigegebenen Stand.
2. Lies das [private Betriebsregister](https://chatgpt.com/library?file_id=libfile_f9f6c7224d2c8191b40220df1e6b4248&account_id=personal) in Peters ChatGPT-Dateien unter `Hüpfburg/HB-Betriebsregister.md`. Nutze in der eigenen Sitzung den Dateizugriff auf ChatGPT Library mit der Datei-ID aus dem Link oder suche nach dem exakten Dateinamen im Projektordner. Wenn dieser Weg nicht verfügbar ist, öffne die Originaldatei im bereits autorisierten, angemeldeten ChatGPT-Browser. Prüfe vor einem Betriebseingriff den Dokumentstand und die zum Auftrag passenden Abschnitte. Der Link, ein Dateiname oder die Angaben eines anderen Agenten belegen keinen eigenen Zugriff.
   - Ist das Original nicht lesbar, melde Atlas0 privat die je Zugangsweg festgestellte Hürde. Eine gezielt angehängte Kopie gilt nur für den abgeglichenen Stand. Prüfe vor Änderungen die Aktualität erneut.
   - Unabhängige DEV-Arbeiten dürfen weiterlaufen. Pausiere betroffene Betriebsschritte bei ungeklärter Zuordnung. Fehlende Schreibrechte separat melden. Keine Teständerung, öffentliche Kopie oder Anforderung von Zugangsdaten im Chat.
3. Prüfe bestehende Entscheidungen im Auftrag, in der Projektdokumentation, im Code und in zugehörigen Pull Requests. Frage Peter nur nach offenen Entscheidungen oder tatsächlich fehlendem Zugriff. Bei Widersprüchen dokumentiere den Konflikt im Issue und beziehe Atlas0 ein.
4. Prüfe tatsächliche Lese- und Schreibrechte, Arbeitsverzeichnis, Branch, lokale Änderungen, Commit und aktuellen Stand von `origin/main`. Verwende ein eigenes Verzeichnis und einen eigenen Arbeitsbranch. Keine fremden Arbeitsstände ändern, kein Force-Push.

## Zielabgleich vor Folgeaufträgen und nach Rückläufen

- Lies im Auftragsregister Projektziel, Etappenziel und nächsten offenen Nachweis. Ordne die aktuelle Aufgabe dem ursprünglichen Auftrag und seinen Abnahmekriterien zu.
- Prüfe bisherige Entscheidungen, funktionierende Vorgängerstände, Code und Testergebnisse. Öffne entschiedene Fragen nur bei neuen Erkenntnissen und benenne, was sich geändert hat.
- Wähle den einfachsten freigegebenen Schritt zum nächsten Nachweis. Behandle ein Hindernis nur dann als Voraussetzung, wenn es genau diesen Schritt verhindert. Halte unabhängige Abnahmepunkte offen und führe mögliche Prüfungen fort. Eine Erweiterung des Auftrags erfordert Peters Zustimmung.
- Kehre nach einer Fehlerbehebung zum unterbrochenen Anwendungsfall zurück. Wiederhole bereits belegte Prüfungen nur bei relevanten Änderungen oder begründetem Zweifel.
- Atlas0 gleicht jeden Rücklauf mit dem Ziel ab und hält im bestehenden Auftragsregister bei wesentlichen Änderungen fest, was erreicht ist, was offen bleibt und wer den nächsten Schritt übernimmt. Nenne Peter bei Meilensteinen Ziel, Ergebnis, offene Punkte, nächsten Schritt und etwaige Abweichungen. Nutze bestehende Issues und Testfälle.

## Zuständigkeiten und Freigaben

Peter verantwortet das Produkt und die Freigaben. Atlas0 koordiniert Konzept, gemeinsame Dateien und Integration. Für aktuelle Zuständigkeiten, Pausen und den Umfang der Freigaben gilt das Auftragsregister zusammen mit dem jeweils letzten Auftrag. Bleibe im freigegebenen Umfang. Keine eigenständigen Konzeptänderungen.

| Bezeichnung | Arbeitsregel |
| --- | --- |
| DEV | GitHub `main` ist die führende Quelle. Prüfe Änderungen nach der [Projektanleitung](README.md) und reiche sie per Pull Request ein. Kein Merge ohne Freigabe. |
| TEST | Ein geschützter Netcup-Testhost. Vergleiche Domain, Startdatei, Paket, Commit und Ressourcen mit Auftrag und Betriebsregister. Ein Merge stellt keine Version bereit. Nur den ausdrücklich für TEST freigegebenen Stand ausrollen. |
| PROD | Kundenbetrieb. Keine Änderungen, Bereitstellungen oder echten Zahlungsvorgänge ohne gesonderte ausdrückliche Freigabe. |
| ARCHIV | Sicherungen und inaktive Stände. Vor einer Wiederherstellung laufende Vorgänge und Datenänderungen abgleichen. Eine Rückspielprobe erfolgt in einem separaten Ziel. |
| PLANUNG | Die [Planungsseiten](einkauf/README.md) werden separat über GitHub Pages veröffentlicht. Keine Kundenseiten oder Betriebsdaten dort ablegen. |

## Buchung und Zahlung in TEST

- Beachte [Netcup-Anleitung](deploy/netcup/README.md), [Testmatrix](docs/ep-02/phase-1.md) und [Auftrag #5](https://github.com/pahlborn/huepfburg-verleih/issues/5). Keine direkten Codekorrekturen auf dem Host.
- Verwende ausschließlich die zugeordnete Laufzeitdatenbank mit TLS und Hostnamenprüfung. Prüfe die getrennte Testkalender-ID und die Schreibrolle des Dienstkontos. Keine Testeinträge im Verleihkalender.
- Lasse `BOOKING_LIVE` ungesetzt. Nutze nur Mollie-Testschlüssel, synthetische Kunden und die beiden freigegebenen Testpostfächer. Prüfe Absender, Vermieterziel und Formularadresse vor dem Versand.
- Prüfe vor externen Buchungen den Zugriffsschutz, die lesende Verfügbarkeitsabfrage, den Testmodus und den vorgesehenen Webhook. Stoppe betroffene Tests bei unklarer Zuordnung, Zahlungs- oder Versandlage. Keine blinden Wiederholungen.

## Rücklauf und Übergabe

Dokumentiere Übernahme, Fortschritt, Prüfungen, Blockaden und Ergebnis im zugehörigen GitHub-Issue. Nenne Umgebung, Commit, Zeitpunkt in Europe/Berlin und offene Nachweise. Trenne Simulation von extern bestätigten Ergebnissen. Kein Live-Monitor.

Das Repository ist öffentlich. Halte interne Adressen, Konten, vollständige Ressourcen-IDs, Kunden- und Zahlungsdaten sowie private Protokolle aus Repository, Issues und Pull Requests heraus. Kennwörter, Schlüssel und Sitzungstokens gehören in keinen der Registereinträge.

Aktualisiere bei Änderungen die betroffenen Verweise und den öffentlichen Stand im Umgebungsregister sowie die konkreten Zuordnungen im privaten Betriebsregister. Vermerke fehlende Schreibrechte im Issue. Schließe nicht mehr benötigte eigene Browser-Tabs und zeige bei einer Übergabe die benötigte Ansicht.
