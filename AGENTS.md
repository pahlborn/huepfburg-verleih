# Hüpfburg-Verleih Ahlborn · Arbeitsregeln für Agenten

Diese Regeln gelten für das Repository `pahlborn/huepfburg-verleih` und seine Unterverzeichnisse. Sie erteilen keine Zugriffs- oder Betriebsfreigaben.

## Vor dem ersten Arbeitsschritt

1. Lies das [Auftragsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7649942532), dein zugewiesenes Issue einschließlich der neuesten Kommentare und das [Umgebungsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7667912408). Prüfe Zuständigkeit, erlaubte Umgebung und freigegebenen Stand.
2. Die führende Fassung ist das [private Betriebsregister](https://github.com/pahlborn/huepfburg-betrieb/blob/main/HB-Betriebsregister.md) auf main. Lies die für den Auftrag nötigen Abschnitte über die GitHub-Verbindung deiner eigenen Sitzung. Prüfe bei Betriebsaufträgen die aktuelle Installation und Konfigurationsrevision. Ein alter Anhang, der öffentliche Index oder der erfolgreiche Zugriff eines anderen Agenten genügt dafür nicht. Fehlt der Zugriff, melde die konkrete Lücke privat. Unabhängige DEV-Arbeiten können weiterlaufen. Keine Zugangsdaten im Chat anfordern.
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

### Registerpflicht für jeden Auftrag und jede Übergabe

[Betriebsregister · führende Fassung](https://github.com/pahlborn/huepfburg-betrieb/blob/main/HB-Betriebsregister.md) · [Auftragsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7649942532) · [Umgebungsregister](https://github.com/pahlborn/huepfburg-verleih/issues/2#issuecomment-7667912408)

- Atlas0 verlinkt alle drei Register in jedem Erst-, Folge-, Nacharbeits-, Prüf- und Mergeauftrag und nennt Umgebung, Basis und Zuständigkeit. Peter übernimmt die manuelle Übergabe an die Agentenchats. Fachrollen erhalten denselben Bezug.
- Jeder verantwortliche Agent prüft vor Beginn und vor Rückgabe den aktuellen Registerstand und die tatsächlichen GitHub-Stände. Im Auftrag Umgebung, Zweig, Basis, Kopf, Prüfergebnis und Abweichungen bestätigen. Private Details ausschließlich im privaten Repository. Bei fehlendem Zugriff oder Widerspruch die betroffene Integration anhalten und Atlas0 informieren. Unabhängige DEV-Prüfungen dürfen weiterlaufen.
- Gemeinsame Prüfstände vor der Rückgabe als eigene GitHub-Commits mit beiden Eltern und nachgewiesener Baum-ID sichern. Referenzzweige nicht überschreiben. Abweichungen zum Prüflauf vor Freigabe aufklären.
- Wer integriert, pflegt unmittelbar nach jedem Merge den DEV-Eintrag im privaten Betriebsregister und im öffentlichen Umgebungsregister sowie den Auftragsstatus. Vor jeder Änderung neu lesen, parallele Änderungen erhalten und Ergebnis zurücklesen. Erst nach Übereinstimmung von GitHub main, Registern und Integrationsnachweis den nächsten Merge übergeben. Atlas0 kontrolliert bei jeder Abnahme und vor jedem Folgeauftrag. Keine Betriebsänderung aus einem Git-Merge ableiten.

## Rücklauf und Übergabe

Dokumentiere Übernahme, Fortschritt, Prüfungen, Blockaden und Ergebnis im zugehörigen GitHub-Issue. Nenne Umgebung, Commit, Zeitpunkt in Europe/Berlin und offene Nachweise. Trenne Simulation von extern bestätigten Ergebnissen. Kein Live-Monitor.

Das Repository ist öffentlich. Halte interne Adressen, Konten, vollständige Ressourcen-IDs, Kunden- und Zahlungsdaten sowie private Protokolle aus Repository, Issues und Pull Requests heraus. Kennwörter, Schlüssel und Sitzungstokens gehören in keinen der Registereinträge.

Halte im öffentlichen Auftragsregister nur den neutralen Stand fest. Interne Aufträge, Rückläufe und Nachträge gehören in die [privaten Übergaben](https://github.com/pahlborn/huepfburg-betrieb/tree/main/uebergaben). Nutze dort die Vorlage, nenne Absender, Empfänger und Auftragsbezug und beachte die dortige AGENTS.md. Aktualisiere bestätigte Betriebsänderungen zusätzlich im privaten Register. Bei fehlendem Schreibzugriff den Rücklauf privat an Atlas0 übergeben. Schließe nicht mehr benötigte eigene Browser-Tabs und zeige bei einer Übergabe die benötigte Ansicht.
