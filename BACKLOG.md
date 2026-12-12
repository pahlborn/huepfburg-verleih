# Backlog — Hüpfburg-Verleih Peter Ahlborn

**Ziel:** Eine funktionsfähige Webseite für den Betrieb in Haimhausen, über die Kunden
verbindlich buchen können und über die Bestellungen zuverlässig beim Betreiber ankommen.

**Stand:** 11. Dezember 2026

## Wie dieses Dokument zu lesen ist

Die Anforderungen sind **implementierungsneutral** formuliert: Sie beschreiben, *was*
gelten muss, nicht *wie* eine bestimmte Codebasis es löst. Damit überleben sie die
Entscheidung aus E0.7 und E0.2 — auch einen Wechsel auf ein anderes System.

Zu jeder Anforderung gehört ein **Abnahmekriterium**: woran man erkennt, dass sie erfüllt
ist. Ohne das ist eine Anforderung eine Meinung.

**Befunde** sind etwas anderes als Anforderungen. Sie sind Tatsachen über eine konkrete
Version und stehen im Anhang, der Version zugeordnet, aus der sie stammen:

| Kürzel | Version |
|---|---|
| **A** | Repository `pahlborn/huepfburg-verleih`, selbst gebaute Anwendung |
| **B** | Relaunch-Version unter `…chatgpt.site` |

Verweise wie `[A3]` zeigen auf den Anhang. Ein Befund zu A sagt nichts über B und
umgekehrt — das ist der Grund für E0.7.

**Ablage:** Dieses Dokument liegt derzeit im Repository von A, weil dort die
Versionsgeschichte liegt. Es gehört inhaltlich zu keiner der beiden Versionen. Fällt die
Entscheidung in E0.7 auf B, zieht es mit.

## Nummerierung und Status

Epics tragen `E<n>`, Stories `E<n>.<m>`. Die Nummern bleiben vergeben, auch wenn eine
Story entfällt — sie werden nicht neu verteilt.

| Status | Bedeutung |
|---|---|
| `offen` | noch nicht begonnen |
| `läuft` | in Arbeit |
| `erledigt` | abgeschlossen |
| `blockiert` | wartet auf eine andere Story oder eine Entscheidung |
| `zurückgestellt` | bewusst verschoben |

---

# E0 — Entscheidungen

Diese Punkte blockieren alles Weitere. Keine davon ist eine Programmieraufgabe.

| Nr. | Entscheidung | Status |
|---|---|---|
| E0.7 | **Welche Codebasis geht in Betrieb.** Es gibt zwei Versionen dieser Webseite. Solange das nicht entschieden ist, werden Befunde am falschen Stand abgearbeitet und Arbeit doppelt bezahlt. **Abnahme:** Entscheidung schriftlich festgehalten, die andere Version eingefroren oder abgeschaltet. Siehe `[A1]`, `[B1]` | offen |
| E0.1 | **Hosting festlegen.** Maßgeblich ist nicht der Anbietername, sondern ob er die Anforderungen aus E1 bis E5 und E9 erfüllt: eigene Domain, Postfach, serverseitige Ausführung (nur falls Phase 4 kommt), Datenbank, zeitgesteuerte Aufgaben, Sicherung, AVV. Marktübersicht im Anhang unter „Anbieterkandidaten". **Abnahme:** Anbieter benannt, Anforderungsliste abgehakt, Kosten pro Jahr bekannt | offen |
| E0.2 | **Technologieentscheidung.** Selbst gebaute Anwendung behalten oder auf ein Standardsystem (WordPress mit Mietplugin) wechseln. Bei einem Standardsystem müssen Preisregeln an das anpassbar sein, was das System kann — betroffen sind Wochenendfestpreis, größenabhängige Zubehörpreise und die Zubehörpflicht bei hartem Untergrund. **Abnahme:** Entscheidung getroffen und, falls Standardsystem, benannt welche Preisregeln entfallen | offen |
| E0.3 | **Domain auswählen und registrieren.** Voraussetzung für Zahlungsdienst-Verifizierung und Mailversand. Kandidaten im Anhang. **Abnahme:** Domain registriert, DNS-Verwaltung zugänglich | offen |
| E0.4 | **Vertragsmodell festlegen.** Variante A: Kunde stellt eine Reservierungsanfrage, der Vertrag entsteht mit der Zahlung, der Betreiber kann vorher ablehnen. Variante B: Die Buchung ist sofort verbindlich. Entscheidet Buttonbeschriftung, Mietbedingungen und ob ein manueller Prüfschritt bleibt. **Abnahme:** Entscheidung festgehalten, E6.1 bis E6.4 darauf ausgerichtet | offen |
| E0.5 | **Fallschutzmatten entscheiden.** 17 Matten liegen im Einkaufskorb. **Abnahme:** gekauft oder gestrichen | zurückgestellt |
| E0.6 | **Vier fehlende Kostenzahlen liefern:** Haftpflichtversicherung pro Jahr, jährliche Prüfung nach EN 14960, Einkaufspreis der Safety-Sets, Kilometerkosten mit Anhänger. **Abnahme:** Jahresrechnung mit Break-even vollständig | offen |

---

# E1 — Erreichbarkeit und Inbetriebnahme

Ein kostenloser Projekt-Hosting-Dienst ist keine Grundlage für ein Gewerbe. GitHubs
Nutzungsbedingungen untersagen ausdrücklich, Pages als freien Webspace für ein
Online-Geschäft zu nutzen. Siehe `[A2]`.

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E1.1 | Hosting-Konto besteht und ist grundeingerichtet. **Abnahme:** Zugang vorhanden, Zwei-Faktor-Anmeldung aktiv (E7.13) | offen | E0.1 |
| E1.2 | Die Seite ist unter der eigenen Domain erreichbar. **Abnahme:** `https://<domain>/` liefert die Startseite | offen | E0.3, E1.1 |
| E1.3 | Es gibt ein geschäftliches Postfach unter der eigenen Domain. **Abnahme:** Mail an `info@<domain>` kommt an und kann von dort versendet werden | offen | E1.2 |
| E1.4 | Die Domain ist für Mailversand authentifiziert. **Abnahme:** SPF, DKIM und DMARC gesetzt; **genau ein** SPF-Eintrag, in dem Postfach **und** Versanddienst gemeinsam stehen; eine Prüfung bei einem Mailtester bestätigt alle drei | offen | E1.3, E5.1 |
| E1.5 | Die Seite wird in der Domainwurzel ausgeliefert, ohne Unterordner im Pfad. **Abnahme:** keine Seite und keine Datei enthält noch einen Projektnamen im Pfad. Siehe `[A3]` | offen | E0.1 |
| E1.6 | Alle öffentlichen Seiten sind erreichbar. **Abnahme:** Start, Hüpfburgen, Burgdetailseiten, Preise und Liefergebiet, FAQ, Mietbedingungen, Impressum, Datenschutz und Kontakt liefern HTTP 200 | offen | E1.5 |
| E1.7 | Die Seite darf gefunden werden. **Abnahme:** keine `noindex`-Angabe mehr im Quelltext, `robots.txt` erlaubt Indexierung, Sitemap vorhanden und gültig. Siehe `[A4]` | offen | E1.6 |
| E1.8 | Es gibt **genau einen** dokumentierten Weg, eine Änderung live zu bringen. Alte Wege sind entfernt. **Abnahme:** die Anleitung steht im Repository und wurde einmal von Anfang bis Ende befolgt. Siehe `[A5]` | offen | E1.6 |
| E1.9 | Die alte Veröffentlichung ist abgeschaltet, damit keine zweite Version im Netz steht. **Abnahme:** alte Adresse liefert nichts mehr oder leitet auf die neue Domain | offen | E1.6, E0.7 |
| E1.10 | Für das interne Vergleichs- und Einkaufswerkzeug ist entschieden, wo es liegt. Es enthält keine Kundendaten und ist nicht öffentlich. **Abnahme:** Ablage festgelegt, Zugriffsschutz geprüft | offen | — |
| E1.11 | HTTPS gilt für alle Seiten und erneuert sich selbst. **Abnahme:** Aufruf über HTTP leitet auf HTTPS, Zertifikat gültig, Erneuerung automatisch | offen | E1.2 |

---

# E2 — Bestellung erreicht den Betreiber

**Dies ist ein Defekt, kein Ausbauwunsch.** In Version A erreicht eine abgeschickte
Bestellung den Betreiber überhaupt nicht — siehe `[A6]`. Höchste Priorität nach E0.

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E2.1 | Jede abgeschickte Bestellung erreicht den Betreiber dauerhaft nachvollziehbar. **Abnahme:** Testbestellung liegt vollständig im Postfach des Betreibers — Burg, Zeitraum, Übergabeart, Adresse, Untergrund, Zubehör, Preis, Kontaktdaten. Nach einem Neuladen der Seite ist sie nicht verloren | offen | E1.6 |
| E2.2 | Der Kunde erhält eine Eingangsbestätigung. **Abnahme:** Mail kommt binnen einer Minute an und nennt Referenznummer und nächsten Schritt | offen | E2.1 |
| E2.3 | Der zu zahlende Betrag wird **ausschließlich serverseitig** ermittelt. **Abnahme:** eine manipulierte Anfrage mit verändertem Betrag führt zum serverseitig berechneten Preis, nicht zum übermittelten | offen | E2.1 |
| E2.4 | Eingaben werden gegen Positivlisten geprüft. **Abnahme:** Postleitzahl, Untergrund und Zeitfenster werden nur aus festen Listen angenommen; Name und Bemerkungsfeld haben Längengrenzen; alles andere wird abgewiesen | offen | E2.1 |
| E2.5 | Was nicht lieferbar ist, kann nicht gebucht werden. **Abnahme:** eine Adresse außerhalb der drei Zonen führt zu einer Anfrage, nicht zu einer Buchung | offen | E2.3 |

---

# E3 — Verfügbarkeit und Buchungsdaten

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E3.1 | Es gibt ein Datenmodell für Buchungen, belegte Tage, Status, Zeitstempel und Referenz. **Abnahme:** Schema dokumentiert und angelegt | offen | E0.1 |
| E3.2 | Verfügbarkeit kommt aus einem dauerhaften Datenspeicher, nicht aus dem Arbeitsspeicher und nicht aus dem Browser. **Abnahme:** nach einem Neustart der Anwendung sind alle Buchungen und Sperren noch vorhanden. Siehe `[A6]` | offen | E3.1 |
| E3.3 | Zwei gleichzeitige Buchungen können denselben Termin nicht beide erhalten. **Abnahme:** zwei parallel abgeschickte Buchungen für denselben Tag — genau eine ist erfolgreich, die andere erhält eine verständliche Absage | offen | E3.2 |
| E3.4 | Ein begonnener Buchungsvorgang sperrt den Termin befristet. **Abnahme:** Sperre ist nach 20 Minuten ohne Zahlung von selbst erloschen | offen | E3.2 |
| E3.5 | Abgelaufene Sperren werden zuverlässig freigegeben, auch wenn ein Lauf ausfällt. **Abnahme:** nach einem absichtlich übersprungenen Lauf räumt der nächste alles Liegengebliebene mit auf | offen | E3.4 |
| E3.6 | Belegte Tage sind für Kunden sichtbar, bevor sie buchen. **Abnahme:** der Kalender auf der Burgseite zeigt belegte Tage als nicht wählbar | offen | E3.2 |
| E3.7 | Buchungsreferenzen sind zufällig und nicht erratbar, mindestens 12 Zeichen. **Abnahme:** 1.000 erzeugte Referenzen sind eindeutig und zeigen keine aufsteigende Ordnung. Siehe `[A7]` | offen | — |
| E3.8 | Mindestvorlaufzeit und Sperrtage wirken auch serverseitig, nicht nur in der Anzeige. **Abnahme:** eine Buchung unterhalb der Vorlaufzeit wird vom Server abgewiesen, auch wenn sie am Browser vorbei geschickt wird | offen | E3.2 |
| E3.9 | **Falls eine Kalenderanbindung gewünscht ist**, enthält der Kalendereintrag nur, was unterwegs gebraucht wird: Burg, Mietzeitraum, Reservierungsnummer, Status, Übergabeart, Ortscode, Übergabezeiten. Anschrift und Telefon nur, soweit für die Lieferung nötig. **Preise, E-Mail-Adresse und Freitextbemerkungen gehören nicht in den Kalender** (Datenminimierung, Art. 5 Abs. 1 lit. c DSGVO). Besser als ein zweiter Datenbestand ist ein geschützter Zugriff auf die Buchung selbst. **Abnahme:** Feldliste entschieden und umgesetzt, ein Beispieltermin geprüft. Siehe `[B2]` | offen | E3.2, E0.7 |
| E3.10 | Es gibt genau eine maßgebliche Quelle für den Belegungsstand. **Abnahme:** festgelegt, welche das ist, und wie bei Abweichung zwischen Kalender und Datenbank verfahren wird | offen | E3.9 |

---

# E4 — Zahlungsanbindung

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E4.1 | Das Zahlungsdienstkonto ist vollständig verifiziert und zeigt die richtige Webseitenadresse. Sie erscheint auf Rechnungen und auf der Bezahlseite. **Abnahme:** Verifizierung ohne offene Punkte, hinterlegte Adresse liefert HTTP 200. Siehe `[B3]` | offen | E0.3 |
| E4.2 | Der gesamte Zahlungsweg ist im Testmodus einmal durchgespielt. **Abnahme:** Zahlung ausgelöst, Status auf „bezahlt" gewechselt, erneuter Aufruf abgelehnt, Rückerstattung durchgeführt | läuft | — |
| E4.3 | Beim Buchungsabschluss wird eine Zahlung beim Zahlungsdienst angelegt und der Kunde zu dessen Bezahlseite geführt, mit der eigenen Referenz als Zuordnung. **Abnahme:** Testbuchung landet auf der Bezahlseite, Betrag und Beschreibung stimmen, Referenz ist beim Zahlungsdienst sichtbar | offen | E3.4 |
| E4.4 | Eingehende Zahlungsmeldungen werden auf Echtheit geprüft. **Abnahme:** eine Meldung mit falscher Signatur wird abgewiesen; der Vergleich erfolgt zeitkonstant; das Geheimnis ist wechselbar, ohne den Betrieb zu unterbrechen. Siehe Anhang „Zahlungsdienst" | offen | E4.3 |
| E4.5 | Maßgeblich ist der beim Zahlungsdienst abgefragte Status, nicht der Inhalt der Meldung. Mehrfache Meldungen führen nicht zu doppelter Bestätigung. **Abnahme:** dieselbe Meldung dreimal zugestellt — genau eine Bestätigung, genau eine Mail | offen | E4.4 |
| E4.6 | Die angebotenen Zahlungsmethoden sind bewusst gewählt. **Abnahme:** Entscheidung dokumentiert. Grundlage: Karte 1,80 % + 0,25 €, Überweisung 0,35 € pauschal, Klarna 2,99 % + 0,35 €. Vorschlag: Karte und Überweisung aktiv, Klarna aus — sie kostet bei Vorauszahlung das Doppelte ohne Gegenwert | offen | — |
| E4.7 | Jede bezahlte Buchung erzeugt eine Rechnung mit dem Hinweis auf § 19 UStG und ohne Umsatzsteuerausweis. **Abnahme:** Musterrechnung geprüft, Hinweis vorhanden, keine Umsatzsteuer ausgewiesen | offen | E4.1 |
| E4.8 | Die Kaution ist vom Online-Zahlbetrag getrennt und wird bar bei Übergabe fällig. **Abnahme:** Preisanzeige, Angebotsmail, Bezahlseite und Rechnung weisen sie getrennt aus und ziehen sie nicht online ein | offen | — |
| E4.9 | Der Echtbetrieb ist einmal mit echtem Geld geprüft. **Abnahme:** Live-Schlüssel aktiv, Testmodus aus, eine Zahlung über einen Kleinbetrag vollständig durchlaufen und zurückerstattet | offen | E4.1, E4.5 |

---

# E5 — E-Mail-Kommunikation

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E5.1 | Es gibt einen Versandweg für automatische Mails, der von der eigenen Domain absendet. **Abnahme:** Dienst eingerichtet, Domain verifiziert, Testmail kommt mit Absender `info@<domain>` an. Kandidaten im Anhang | offen | E0.3 |
| E5.2 | **Reservierungsbestätigung:** Anfrage eingegangen, Termin vorgemerkt, Frist genannt. **Abnahme:** Vorlage abgenommen, Testversand geprüft | offen | E5.1 |
| E5.3 | **Angebot mit Zahlungsweg:** Zusammenfassung, aufgeschlüsselter Preis, Barkaution, Frist, Hinweis zum Vertragsschluss nach gewähltem Modell. **Abnahme:** wie E5.2 | offen | E5.1, E0.4 |
| E5.4 | **Buchungsbestätigung** nach Zahlungseingang: Termin, Uhrzeit, Adresse, was der Kunde vorbereiten muss. **Abnahme:** wie E5.2 | offen | E5.1 |
| E5.5 | **Rechnung** als Mail oder Anhang. **Abnahme:** wie E5.2, zusätzlich § 19-Hinweis vorhanden | offen | E4.7 |
| E5.6 | Der Betreiber wird bei jeder Buchung und bei jedem Zahlungseingang benachrichtigt. **Abnahme:** beide Mails kommen an, auch bei einer Buchung außerhalb der Geschäftszeiten | offen | E5.1 |
| E5.7 | Automatische Mails erreichen den Posteingang, nicht den Spamordner. **Abnahme:** Testversand an GMX, Gmail, Outlook und T-Online, jeweils im Posteingang belegt | offen | E1.4, E5.2 |
| E5.8 | **Ein fehlgeschlagener Mailversand darf eine Buchung nie verlieren**, und der angezeigte Versandstatus muss der Wirklichkeit entsprechen. **Abnahme:** bei absichtlich abgeschaltetem Versand bleibt die Buchung gespeichert, der Betreiber wird gewarnt, und der Status zeigt den tatsächlichen Zustand. Siehe `[B4]` | offen | E5.1 |

---

# E6 — Recht und Steuern

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E6.1 | Die Mietbedingungen beschreiben den Vertragsschluss so, wie er technisch tatsächlich abläuft. **Abnahme:** Abschnitt neu formuliert, stimmt mit dem gewählten Modell aus E0.4 überein | offen | E0.4 |
| E6.2 | Die Mietbedingungen enthalten einen **Abschnitt „Zahlung"**: Zahlungswege, Fälligkeit, Frist des Angebots, Folgen des Fristablaufs, Barkaution. **Abnahme:** Abschnitt vorhanden. Siehe `[A8]` | offen | E0.4 |
| E6.3 | Der Storno-Abschnitt regelt Rückerstattung und Fristen. **Abnahme:** Regel vorhanden und mit E4.9 technisch durchführbar | offen | E6.2 |
| E6.4 | Die Beschriftung des Buchungsbuttons entspricht dem gewählten Vertragsmodell. **Abnahme:** Text geprüft, kein Widerspruch zu den Mietbedingungen | offen | E0.4 |
| E6.5 | **Widerrufsrecht geklärt.** Ein Fernabsatzvertrag mit Verbrauchern bedeutet grundsätzlich 14 Tage Widerruf. § 312g Abs. 2 BGB nennt eine Ausnahme für Dienstleistungen im Zusammenhang mit Freizeitbetätigungen zu einem bestimmten Termin. Ob eine Hüpfburgvermietung darunter fällt, ist anwaltlich zu klären — ohne die Ausnahme könnte ein Kunde binnen 14 Tagen widerrufen und Rückzahlung verlangen. **Abnahme:** schriftliche Einschätzung vorhanden, Belehrung oder Ausnahmehinweis auf der Seite entsprechend | offen | — |
| E6.6 | Mit jedem Dienst, der Kundendaten verarbeitet, besteht ein AVV nach Art. 28 DSGVO: Hoster, Mailversand, Zahlungsdienst und, falls genutzt, Kalenderdienst. **Abnahme:** alle Verträge abgeschlossen und abgelegt. Hinweis zum Weg bei netcup im Anhang | offen | E0.1, E5.1 |
| E6.7 | Die Datenschutzerklärung nennt alle Auftragsverarbeiter namentlich; bei Anbietern außerhalb der EU auch die Drittlandübermittlung und ihre Grundlage. **Abnahme:** Liste stimmt mit den tatsächlich genutzten Diensten überein | offen | E6.6 |
| E6.8 | Eine USt-IdNr. liegt vor. **Abnahme:** beim BZSt beantragt und erteilt | offen | — |
| E6.9 | **Reverse Charge ist mit dem Steuerberater geklärt.** Leistungen ausländischer Unternehmen lösen § 13b UStG aus. Als Kleinunternehmer schuldet man die 19 %, kann sie nicht als Vorsteuer abziehen und muss eine Umsatzsteuervoranmeldung abgeben. Betroffen ist jeder ausländische Dienst, der Zahlungsdienst eingeschlossen. **Abnahme:** Verfahren schriftlich festgelegt, erste Voranmeldung abgegeben | offen | E6.8 |
| E6.10 | **Löschkonzept, nach Datenart getrennt:** erfolglose Anfragen, Buchungen, Rechnungen (10 Jahre, § 147 AO), Protokolldateien, Sicherungen und — falls vorhanden — Kalendertermine. **Abnahme:** je Datenart eine Frist festgelegt und technisch umgesetzt; Lieferadressen und Bemerkungsfelder verlassen die laufende Datenbank nach 12 Monaten | offen | E3.1 |
| E6.11 | Impressum und Datenschutzerklärung nennen die tatsächliche Domain und den tatsächlichen Hoster. **Abnahme:** Angaben geprüft | offen | E1.2 |
| E6.12 | **Kein privates Konto für geschäftliche Zwecke.** Für ein privates Konto bei einem Anbieter gibt es keinen AVV und keine geklärte Drittlandübermittlung. **Abnahme:** alle geschäftlich genutzten Zugänge laufen über geschäftliche Konten oder das eigene Domain-Postfach. Siehe `[A9]` | offen | E1.3 |
| E6.13 | Die Datenschutzerklärung ist inhaltlich vollständig: Zwecke, **Rechtsgrundlagen** (für Reservierungsdaten regelmäßig Art. 6 Abs. 1 lit. b, Vertragsanbahnung und -erfüllung), Empfänger, Speicherfristen oder deren Kriterien, Betroffenenrechte. **Abnahme:** jeder Punkt im Text belegbar | offen | E6.10 |
| E6.14 | **Eine namentlich zuständige Person** für Updates, Fehlermeldungen, Wiederherstellung und Datenschutzvorfälle ist festgelegt, mit Vertretung. Die Meldefrist nach Art. 33 DSGVO beträgt 72 Stunden. **Abnahme:** Name, Erreichbarkeit und Vertretung schriftlich festgehalten | offen | — |

---

# E7 — Sicherheit

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E7.13 | **Zwei-Faktor-Anmeldung für alle Zugänge:** Hoster, Versionsverwaltung, Zahlungsdienst, Mailversand, Domainverwaltung. Die wirksamste einzelne Maßnahme überhaupt. **Abnahme:** bei jedem Dienst aktiv, Wiederherstellungscodes sicher abgelegt | offen | E1.1 |
| E7.1 | Der Termin wird erst gesperrt, wenn der Kunde die Bezahlseite erreicht, nicht schon beim Absenden des Formulars. **Abnahme:** ein abgebrochener Vorgang vor der Bezahlseite hinterlässt keine Sperre | offen | E4.3 |
| E7.2 | Der Buchungsendpunkt ist in der Aufrufhäufigkeit begrenzt. **Abnahme:** nach wenigen Versuchen je Stunde und Herkunft wird abgewiesen; der Nachweis ist ein Testlauf, nicht der Quelltext | offen | E4.3 |
| E7.3 | Die Zahl gleichzeitig offener Reservierungen je Herkunft und je E-Mail-Adresse ist begrenzt. **Abnahme:** der dritte Versuch wird abgewiesen | offen | E3.4 |
| E7.4 | Nur wer die Buchungsseite tatsächlich geladen hat, kann buchen. **Abnahme:** eine Anfrage ohne gültigen, serverseitig ausgestellten Token wird abgewiesen | offen | E4.3 |
| E7.5 | Einfache Bots werden abgefangen, ohne Kunden ein Rätsel vorzusetzen. **Abnahme:** ausgefülltes Honeypot-Feld oder unrealistisch kurze Verweildauer führt zur Abweisung | offen | E2.1 |
| E7.6 | Kein Geheimnis liegt im Quelltext oder in der Versionsgeschichte. **Abnahme:** alle Schlüssel als Umgebungsvariablen, Secret-Scanning aktiv, Verlauf einmal geprüft | offen | E1.1 |
| E7.7 | Zeitgesteuerte Aufgaben kann nur auslösen, wer dazu berechtigt ist. **Abnahme:** Aufruf ohne Geheimnis wird abgewiesen | offen | E3.5 |
| E7.8 | Die Seite sendet Sicherheitskopfzeilen: HSTS, Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy`. **Abnahme:** externe Prüfung bestätigt alle vier | offen | E1.6 |
| E7.9 | Fremdabhängigkeiten werden automatisch auf bekannte Lücken geprüft, Versionen sind festgelegt. **Abnahme:** automatische Meldungen aktiv, keine offene Meldung hoher Schwere. Siehe `[A10]` | offen | — |
| E7.10 | **Kein Anmeldebereich in der öffentlichen Webseite.** Buchungen werden per Mail und über den Datenspeicher eingesehen. Eine Anmeldeseite im Internet ist die Angriffsfläche, die bewusst vermieden wird. **Abnahme:** Entscheidung dokumentiert, keine Anmeldeseite vorhanden | offen | — |
| E7.11 | Buchungsdetails sind nicht durch Durchprobieren von Referenzen abrufbar. **Abnahme:** die Statusseite ist in der Aufrufhäufigkeit begrenzt und zeigt nur, was der Kunde braucht | offen | E3.7 |
| E7.12 | Datenbankabfragen entstehen nie durch Zusammenbauen von Zeichenketten. **Abnahme:** ausschließlich Platzhalter oder eine Abfrageschicht, einmal durchgesehen | offen | E3.2 |
| E7.14 | Die öffentliche Verfügbarkeitsabfrage gibt **ausschließlich** freie und belegte Tage zurück. Keine Namen, keine Termindetails, keine Buchungsdaten — auch nicht in Feldern, die die Webseite nicht anzeigt. **Abnahme:** die rohe Antwort von außen abgerufen und Feld für Feld geprüft, nicht nur der Quelltext gelesen | offen | E3.6 |
| E7.15 | Zugriffsschlüssel liegen ausschließlich serverseitig, und jeder Zugang hat nur die Rechte, die er braucht. **Abnahme:** kein Schlüssel im ausgelieferten Browsercode; falls ein Kalenderdienst angebunden wird, ist das Dienstkonto nur für den Verleihkalender berechtigt | offen | E3.9 |

---

# E8 — Inhalte und Daten

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E8.1 | Jede Burg ist mit Fotos der **tatsächlich vorhandenen** Burg dargestellt. **Abnahme:** alle Bilder zeigen das vermietete Gerät, keine Platzhalter mehr. Siehe `[A11]` | offen | — |
| E8.2 | Das Dach des kleinen Modells ist als Nutzen beschrieben: Schutz kleiner Kinder vor Sonneneinstrahlung. Es ist das Unterscheidungsmerkmal gegenüber allen untersuchten Wettbewerbern im Umkreis. **Abnahme:** Hinweis auf Burgseite und in der Übersicht vorhanden | offen | — |
| E8.3 | Die veröffentlichten Preise stimmen mit den beschlossenen überein: Tagespreise 169, 199 und 209 €, Wochenendpakete 229, 269 und 279 €, Lieferzonen 59, 89 und 109 €. **Abnahme:** jede Zahl auf jeder Seite geprüft, keine Abweichung | offen | — |
| E8.4 | Die FAQ beantwortet die vier Fragen, die tatsächlich kommen: Wochenendregelung, Zubehörpakete, harter Untergrund, Halle. **Abnahme:** Antworten vorhanden und widerspruchsfrei zu den Mietbedingungen | offen | — |
| E8.5 | Die beschriebenen Zubehörinhalte entsprechen dem tatsächlichen Bestand. **Abnahme:** Inhalt beider Sets gegen den Einkauf abgeglichen | offen | E0.5 |
| E8.6 | Ein Seitenaufruf überträgt höchstens 600 KB. **Abnahme:** gemessen mit einem Browserwerkzeug auf Start- und Burgdetailseite. Siehe `[A12]` | offen | — |

---

# E9 — Betrieb und Überwachung

| Nr. | Anforderung | Status | Abhängig von |
|---|---|---|---|
| E9.1 | Buchungsdaten werden täglich gesichert, dorthin, wo der Betreiber selbst Zugriff hat. **Abnahme:** Sicherung läuft automatisch, letzte Sicherung ist nicht älter als 24 Stunden | offen | E3.1 |
| E9.2 | Der Betreiber erfährt täglich, ob der Betrieb läuft. **Abnahme:** Tagesmail mit Buchungen, offenen Reservierungen und Fehlern; bleibt sie aus, ist das selbst das Alarmsignal | offen | E3.5 |
| E9.3 | Ausfälle der Seite und des Buchungswegs werden gemeldet, nicht entdeckt. **Abnahme:** externe Überwachung aktiv, Testausfall löst eine Meldung aus | offen | E1.6 |
| E9.4 | Eine Preisänderung ist ohne Rückfrage durchführbar. **Abnahme:** die Anleitung aus E1.8 wurde einmal von einer anderen Person als dem Entwickler befolgt | offen | E1.8 |
| E9.5 | Für den Ausfall am Veranstaltungstag gibt es einen aufgeschriebenen Ablauf. **Abnahme:** eine Seite Papier, die auch unter Druck verständlich ist | offen | E9.3 |
| E9.6 | Laufende Kosten können nicht unbemerkt steigen. **Abnahme:** Verbrauchsgrenze gesetzt, harter Stopp eingeschaltet, Benachrichtigung getestet | offen | E1.1 |
| E9.7 | Die Wiederherstellung wurde **tatsächlich durchgeführt**, nicht nur eingerichtet. **Abnahme:** eine Buchung aus der Sicherung vollständig wiederhergestellt und gegen Mails und, falls vorhanden, Kalender abgeglichen — sonst kann nach einem Datenverlust eine Burg als frei erscheinen oder ein Kalendereintrag ohne Buchung übrig bleiben | offen | E9.1 |
| E9.8 | Die Sicherung umfasst **alle** aufbewahrungsrelevanten Daten, auch die Geschäftskorrespondenz. **Abnahme:** geprüft, was die mitgelieferte Sicherung des Hosters ausschließt, und die Lücke geschlossen. Hinweis zu netcup im Anhang | offen | E0.1 |
| E9.9 | **Zwei Fehlerregeln stehen im Code, nicht im Handbuch.** Erstens: Fällt der Datenspeicher oder der Kalender aus, wird **keine** Reservierung bestätigt. Zweitens: Fällt der Mailversand aus, bleibt die gespeicherte Reservierung erhalten und der Betreiber wird benachrichtigt. **Abnahme:** beide Fälle absichtlich herbeigeführt und das Verhalten belegt | offen | E5.8 |
| E9.10 | Sicherungen liegen verschlüsselt. **Abnahme:** Verschlüsselung aktiv, Entschlüsselung einmal erfolgreich geprüft | offen | E9.1 |

---

# E10 — Marktbeobachtung

Bestehendes internes Werkzeug, enthält keine Kundendaten.

| Nr. | Anforderung | Status |
|---|---|---|
| E10.1 | Die Wettbewerbsdaten sind nicht älter als ein Quartal. **Abnahme:** Stand im Datensatz vermerkt, letzte Aktualisierung innerhalb von drei Monaten | offen |
| E10.2 | Die Merkliste wird wöchentlich durchgesehen. **Abnahme:** Datum der letzten Durchsicht vermerkt | offen |
| E10.3 | **Nach dem Saisonstart wird gezählt**, wie viele Anfragen außerhalb der Geschäftszeiten kommen und wie viele davon kalt werden. Diese Zahl entscheidet, ob die Zahlungsautomatik aus Phase 4 wirtschaftlich ist. **Abnahme:** nach einer Saison liegt die Zahl vor | offen |

---

# E11 — Abnahme vor dem ersten echten Kunden

Kein Ausbau, sondern ein Tor. Diese Punkte werden **nachgewiesen**, nicht behauptet. Sie
sind aussagekräftiger als jedes zusätzlich angebotene Sicherheitspaket eines Anbieters.

| Nr. | Nachweis | Status | Abhängig von |
|---|---|---|---|
| E11.1 | **Verträge liegen vor.** AVV mit allen Diensten abgeschlossen und abgelegt; bei jedem Dienst außerhalb der EU ist die Grundlage der Übermittlung geklärt | offen | E6.6, E6.12 |
| E11.2 | **Öffentlicher Test zeigt ausschließlich Belegungsdaten.** Von außen, ohne Anmeldung, die rohe Antwort abgerufen und belegt, dass keine Namen und keine Termindetails enthalten sind | offen | E7.14 |
| E11.3 | **Eine Buchung ist aus der Sicherung vollständig wiederherstellbar.** Einmal durchgeführt, nicht nur eingerichtet | offen | E9.7 |
| E11.4 | **Eine Reservierungsmail ist tatsächlich zugestellt** — an ein echtes Fremdpostfach, nicht nur im Protokoll als versendet markiert | offen | E5.7 |
| E11.5 | Abnahmeprotokoll mit Datum, Prüfer und Ergebnis liegt in der zentralen Ablage | offen | E11.1–E11.4 |

---

# Fahrplan

## Phase 1 — Entscheiden (E0)

**Was als Nächstes dran ist:** E0.7, dann E0.1, E0.2, E0.3.

E0.7 steht zuerst, weil alles andere sonst am falschen Stand gemacht wird.

## Phase 2 — Seite in Betrieb nehmen

E1 komplett, E2 komplett, E8.1 bis E8.4, E6.11.

Am Ende dieser Phase läuft die Seite unter eigener Domain, ist auffindbar, und eine
Bestellung landet zuverlässig beim Betreiber. Zahlungswege werden von Hand erzeugt, etwa
drei Minuten pro Buchung.

> ### Hier ist das Ziel erreicht.
> Eine funktionsfähige Webseite für den Betrieb, über die Kunden bestellen und bezahlen.
> Alles Folgende ist Ausbau, nicht Voraussetzung.

## Phase 3 — Rechtlich sauber abschließen

E6 komplett, dazu E7.13. Läuft parallel zu Phase 2 und muss **vor der ersten echten
Buchung** fertig sein — insbesondere E6.5 (Widerrufsrecht), E6.2 (Abschnitt Zahlung),
E6.6 (AVV) und E6.12 (private Konten).

Ohne jede Entscheidung sofort machbar: **E7.13** (Zwei-Faktor-Anmeldung) und **E6.14**
(zuständige Person). Zusammen eine halbe Stunde.

## Phase 4 — Zahlung automatisieren

E3 komplett, E4 komplett, E5 komplett, E7.1 bis E7.5, E7.7, E7.11, E7.12, E7.14, E7.15.

Danach läuft der Ablauf ohne Zutun: Kunde bucht, Termin wird gesperrt, Kunde zahlt,
Buchung ist bestätigt, beide Mails sind raus. Auch sonntagabends um elf.

**Voraussetzung:** ein Hosting, das Servercode ausführt (E0.1), und die Zahl aus E10.3.

## Phase 5 — Betrieb absichern

E7.6, E7.8 bis E7.10, E9 komplett, E8.5, E8.6.

Die Phase, die man gern überspringt und beim ersten Ausfall schmerzlich vermisst.

## Phase 6 — Abnahme und Freigabe

E11 komplett. Dann echte Kundendaten. Nicht vorher.

---

# Anhang

## Befunde Version A — Repository `pahlborn/huepfburg-verleih`

Eigene Prüfung am 10. und 11. Dezember 2026.

| Nr. | Befund |
|---|---|
| A1 | **Keine Kalenderanbindung vorhanden.** Der gesamte Quelltext enthält keinen Zugriff auf einen Kalenderdienst. Der einzige Treffer auf „google" ist eine Schriftart-Einbindung in `app/layout.tsx`; die Dateien mit „calendar" im Namen sind der lokale Datumsauswähler |
| A2 | Veröffentlicht über GitHub Pages. Dessen Nutzungsbedingungen untersagen die Nutzung als freien Webspace für ein Online-Geschäft ausdrücklich |
| A3 | `next.config.mjs` setzt `output: 'export'`, `basePath` und `trailingSlash` nur, wenn die Umgebungsvariable `GITHUB_PAGES` gesetzt ist — fünf Zeilen, der Fall „läuft nicht auf GitHub Pages" ist vorgesehen. `lib/base-path.ts` liefert ohne die Variable einen leeren Pfad |
| A4 | Die Seite sendet `robots: noindex, nofollow` |
| A5 | Ausrollweg ist `scripts/deploy-pages.sh`, baut mit `GITHUB_PAGES=1` nach `out/` und schiebt per Force-Push auf den Branch `gh-pages` |
| A6 | **Die Bestellung erreicht den Betreiber nicht.** `app/buchung/actions.ts` trägt den Kommentar, es laufe im Browser, solange es kein Backend gebe. `lib/availability.ts` ist ein Mock mit `TODO(DB)`-Markierungen und dem Hinweis, es sei die einzige Datei, die später an eine Datenbank angebunden werden müsse. Ein Mailversand existiert nirgends im Projekt. Null serverseitige Endpunkte. Der Kunde bekommt eine Bestätigungsseite mit Referenznummer, danach ist die Bestellung verloren |
| A7 | Die Buchungsreferenz entsteht aus `crypto.randomUUID()` — zufällig, also richtig — wird aber auf 8 Hexzeichen gekürzt, rund 4 Milliarden Möglichkeiten |
| A8 | Die Mietbedingungen haben 14 Abschnitte, darunter **keinen** zur Zahlung. Der Vertragsschluss ist dort an den Button „Zahlungspflichtig buchen" und eine Bestätigung geknüpft |
| A9 | Beim Zahlungsdienst ist ein privates Gmail-Konto hinterlegt |
| A10 | 13 direkte Fremdpakete |
| A11 | Die zwei Bilder der dritten Burg zeigen noch das zuvor erwogene Modell und sind im Quelltext mit `// PLATZHALTER` markiert |
| A12 | Gemessen am fertigen Build: Startseite 41 Anfragen und rund 2,1 MB, Burgdetailseite 37 Anfragen und 1,9 MB, Preisseite 32 Anfragen und 1,7 MB |

## Befunde Version B — Relaunch-Version

Aus einer externen Analyse vom 11. Dezember 2026. **Nicht selbst geprüft** — die Adresse
liefert von außen HTTP 401.

| Nr. | Befund |
|---|---|
| B1 | Es gibt eine Google-Kalender-Anbindung |
| B2 | Der Kalendereintrag enthält Nachname und Ortscode im Titel sowie Straße, Ort, E-Mail, Telefonnummer, Preise und Freitextnotizen in der Beschreibung. Zusätzlich wird der Buchungsdatensatz separat gespeichert — doppelte Datenhaltung |
| B3 | Die beim Zahlungsdienst hinterlegte Webseitenadresse zeigt auf diese Version und liefert HTTP 401 |
| B4 | Bei einem Test meldete die Statusanzeige „Versand ausstehend", obwohl die Mails zugestellt waren |

## Anbieterkandidaten

Stand 11. Dezember 2026, zur Entscheidung E0.1. Kosten pro Jahr, gerundet.

| Anbieter | Kosten | Servercode | Anmerkung |
|---|---|---|---|
| netcup Webhosting 4000 | ~97 € inkl. Domain und Postfach | ja (Node.js) | deutsch, Server Nürnberg, 25 Datenbanken, 25 zeitgesteuerte Aufgaben, 12 Monate Laufzeit; Ausrollen über SSH |
| Vercel Pro | ~222 € + Domain und Postfach | ja, ohne Umbau | US-Anbieter, Postfach nicht enthalten, Verbrauchsabrechnung über dem Inklusivvolumen |
| Deutscher Webspace ohne Node.js | ~70 € + Domain und Postfach | nein | nur Phase 2 möglich |
| Netlify, kostenloser Tarif | 0 € | ja | **nicht empfohlen:** die Nutzungsvereinbarung erlaubt Abschaltung ohne Grund und Vorankündigung, keine Verfügbarkeitszusage, keine Gewährleistung |
| Mittwald Managed vServer | ~516 € netto | ja | deutsch mit Telefonsupport; der Anbieter verweist für diese Art Anwendung selbst auf Vercel oder Netlify |

Mailversand: Resend (3.000/Monat, 100/Tag, US), Brevo oder Mailjet (EU).

Domain: `huepfburg-ahlborn.de`, `huepfburgverleih-ahlborn.de`, `huepfburg-haimhausen.de`,
`ahlborn-huepfburgen.de`, `huepfburg-dachau.de` — am 10.12.2026 ohne DNS-Eintrag, also
vermutlich frei. Normaler Jahrespreis einer .de im Mittel 6,99 €; Erstjahrespreise unter
1 € sind Lockangebote.

## Zahlungsdienst — geprüfte Einzelheiten

Aus der Dokumentation des Zahlungsdienstes, geprüft am 10. und 11. Dezember 2026.

- Zahlungsmeldungen tragen eine Kopfzeile `X-Mollie-Signature`: HMAC-SHA256 über den
  unveränderten Nachrichtenkörper, berechnet mit einem Geheimnis aus dem Dashboard. Der
  Vergleich muss zeitkonstant erfolgen. Das Geheimnis ist über „Roll secret" wechselbar,
  der alte Schlüssel verfällt binnen eines Tages.
- Der Anbieter empfiehlt HSTS ausdrücklich.
- Maßgeblich ist der aktiv abgefragte Zahlungsstatus, nicht der Inhalt der Meldung. Eine
  fehlgeschlagene Meldung beendet die Zahlung nicht; sie bleibt offen und der Kunde kann
  erneut zahlen. Mehrfachaufrufe sind vorgesehen.
- Gebühren: Karte 1,80 % + 0,25 €, SEPA-Überweisung 0,35 € pauschal (Anbieterangabe),
  Klarna 2,99 % + 0,35 € (Drittquelle), Pay by Bank 0,45 % + 0,25 € (Drittquelle).
- Rechnungen ohne Umsatzsteuerausweis sind möglich, mit einem Memo-Feld für den
  § 19-Hinweis.

## netcup — geprüfte Einzelheiten

Geprüft am 11. Dezember 2026, relevant nur falls E0.1 so entschieden wird.

- **AVV:** Customer Control Panel → Stammdaten → Reiter Auftragsverarbeitung →
  „AV-Vertrag erstellen". Kostenlos, Selbstbedienung, elektronische Signatur genügt,
  netcup legt eine Kopie ab. Individuelle Anpassung ist nicht möglich.
- **Backup-Manager:** enthalten, **sichert aber keine E-Mails** — Mail- und Webserver
  laufen getrennt. Wiederherstellung nur auf dasselbe Hosting; über 2 GB nur über den
  Support.

## Herkunft der Anforderungen

| Quelle | Daraus entstanden |
|---|---|
| Eigene Prüfung von Version A | E1.5, E1.7, E1.8, E2 komplett, E3.2, E3.7, E6.2, E7.9, E8.1, E8.6 |
| Dokumentation des Zahlungsdienstes | E4.4, E4.5, E4.6, E7.8 |
| netcup-Dokumentation | E6.6, E9.8 |
| Externe Analyse vom 11.12.2026 | E3.9, E3.10, E5.8, E6.10, E6.12, E6.13, E6.14, E7.13, E7.14, E7.15, E9.7, E9.9, E9.10, E11 komplett |
| Wirtschaftlichkeitsrechnung | E10.3, E9.6 |

Zur externen Analyse: Ihre beiden netcup-Angaben wurden nachgeprüft, beide stimmen. Ihr
Befund zur Kalenderanbindung betrifft Version B; auf Version A trifft er nicht zu, siehe
`[A1]`. Daraus ist E0.7 entstanden.

## Was bewusst nicht im Backlog steht

| Thema | Grund |
|---|---|
| PayPal | zurückgestellt — privates Konto nicht nutzbar, Umwandlung ist einseitig |
| Umsatzsteueroption | zurückgestellt; E6.9 bleibt davon unberührt |
| Eigener Anmeldebereich | bewusst nicht gebaut, siehe E7.10 |
| Mehrsprachigkeit | kein Bedarf im Liefergebiet |
| Online-Kaution | Kaution bleibt bar, siehe E4.8 |
