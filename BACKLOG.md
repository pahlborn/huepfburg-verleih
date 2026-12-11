# Backlog — Hüpfburg-Verleih Peter Ahlborn

**Ziel:** Eine funktionsfähige Webseite für den Betrieb in Haimhausen, über die Kunden
verbindlich buchen können und über die Bestellungen zuverlässig beim Betreiber ankommen.

**Stand:** 11. Dezember 2026
**Ablage:** dieses Repository, `BACKLOG.md`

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

| Nr. | Story | Status |
|---|---|---|
| E0.1 | **Hosting-Anbieter festlegen.** Kandidaten: netcup Webhosting 4000 (8,10 €/Monat, deutsch, Node.js, Domain und Postfach inklusive), Vercel Pro (20 $/Monat, nativ für Next.js), deutscher Webspace ohne Node.js (~6 €/Monat, nur Stufe 1). | offen |
| E0.2 | **Technologieentscheidung.** Bestehende Anwendung behalten oder auf WordPress wechseln. Bei WordPress entfällt das erarbeitete Preismodell (Wochenendfestpreis, Safety-Set-Logik, Größenpreise). | offen |
| E0.3 | **Domain auswählen und registrieren.** Geprüft und vermutlich frei: huepfburg-ahlborn.de, huepfburgverleih-ahlborn.de, huepfburg-haimhausen.de, ahlborn-huepfburgen.de, huepfburg-dachau.de. Voraussetzung für Mollie-Verifizierung und Mailversand. | offen |
| E0.4 | **Vertragsmodell festlegen.** Variante A: „Reservierung anfragen", Vertrag entsteht mit der Zahlung, Betreiber kann ablehnen. Variante B: „Zahlungspflichtig buchen", Buchung ist sofort verbindlich. Entscheidet den Button-Text und die Mietbedingungen. | offen |
| E0.5 | **Fallschutzmatten entscheiden.** 17 Matten liegen im Einkaufskorb, Entscheidung wurde zurückgestellt. | zurückgestellt |
| E0.6 | **Vier fehlende Kostenzahlen liefern:** Haftpflichtversicherung pro Jahr, jährliche Prüfung nach EN 14960, Einkaufspreis der Safety-Sets, Kilometerkosten mit Anhänger. Erst damit ist die Jahresrechnung vollständig. | offen |
| E0.7 | **Zwei parallele Implementierungen klären — dringend.** Die externe Analyse vom 11.12.2026 beschreibt eine Google-Kalender-Anbindung, die Nachname und Ortscode in den Termintitel und Anschrift, E-Mail, Telefon, Preise und Freitextnotizen in die Beschreibung schreibt. **In diesem Repository existiert diese Anbindung nicht** (geprüft: der einzige Google-Bezug ist eine Schriftart-Einbindung in `app/layout.tsx`, die Kalender-Dateien sind der lokale Datumsauswähler). Die Analyse betrifft offenbar die Relaunch-Version unter `…chatgpt.site`. Festlegen, welche Codebasis in Betrieb geht — sonst werden Befunde auf dem falschen Stand abgearbeitet und doppelt bezahlt. | offen |

---

# E1 — Hosting und Inbetriebnahme

Die Seite muss von GitHub Pages weg: GitHubs Nutzungsbedingungen erlauben dort kein
Gewerbe („not intended for or allowed to be used as a free web hosting service to run your
online business, e-commerce site").

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E1.1 | Hosting-Konto anlegen und Grundeinrichtung | offen | E0.1 |
| E1.2 | Domain mit dem Hosting verbinden (DNS-Einträge) | offen | E0.3, E1.1 |
| E1.3 | Postfach `info@<domain>` einrichten | offen | E1.2 |
| E1.4 | **SPF, DKIM und DMARC setzen.** Achtung: nur **ein** SPF-Eintrag pro Name — Postfach und Versanddienst müssen gemeinsam hinein, sonst landen Buchungsbestätigungen im Spam. | offen | E1.3, E5.1 |
| E1.5 | `next.config.mjs` von GitHub Pages auf Domainwurzel umstellen (`isPages`-Zweig entfernen, `basePath` leer) | offen | E0.1 |
| E1.6 | Erstes Ausrollen; alle sieben Seiten auf HTTP 200 prüfen (Start, Hüpfburgen, Preise, FAQ, Mietbedingungen, Impressum, Datenschutz, Kontakt) | offen | E1.5 |
| E1.7 | `noindex` entfernen, damit die Seite gefunden wird; `robots.txt` und Sitemap prüfen | offen | E1.6 |
| E1.8 | `scripts/deploy-pages.sh` entfernen, neuen Ausrollweg dokumentieren | offen | E1.6 |
| E1.9 | GitHub Pages abschalten (gh-pages-Branch) | offen | E1.6 |
| E1.10 | Verbleib des internen Einkaufs- und Vergleichswerkzeugs unter `einkauf/` klären — reines HTML, kann bleiben oder mitziehen | offen | — |
| E1.11 | HTTPS und Zertifikatserneuerung prüfen (beim gewählten Anbieter automatisch?) | offen | E1.2 |

---

# E2 — Bestellung erreicht den Betreiber

**Befund vom 10.12.2026:** Das Buchungsformular ruft `submitBooking` auf, darüber steht
„Läuft im Browser, solange es kein Backend gibt". `lib/availability.ts` ist ein Mock mit
`TODO(DB)`-Markierungen, einen Mailversand gibt es nirgends im Projekt. Der Kunde bekommt
eine Bestätigungsseite mit Referenznummer, die Bestellung ist danach verloren.

Dies ist ein Defekt, nicht ein Ausbauwunsch, und hat die höchste Priorität nach E0.

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E2.1 | Bestellung als Mail an den Betreiber. Inhalt: Burg, Zeitraum, Übergabeart, Adresse, Untergrund, Zubehör, berechneter Preis, Kontaktdaten | offen | E1.6 |
| E2.2 | Eingangsbestätigung an den Kunden („Wir haben Ihre Anfrage erhalten") | offen | E2.1 |
| E2.3 | **Preis serverseitig nachrechnen.** Was aus dem Browser kommt, wird bei Beträgen ignoriert; es gilt `lib/pricing.ts` auf dem Server | offen | E2.1 |
| E2.4 | Pflichtfelder und Positivlisten prüfen: Postleitzahl, Untergrund und Zeitfenster nur aus festen Listen, Längengrenzen auf Name und Bemerkung | offen | E2.1 |
| E2.5 | Abweisen, was nicht lieferbar ist: Postleitzahl außerhalb der drei Zonen nur als Anfrage, nicht als Buchung | offen | E2.3 |

---

# E3 — Verfügbarkeit und Buchungsdaten

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E3.1 | Datenbankschema entwerfen: Buchungen, belegte Tage, Status, Zeitstempel, Referenz | offen | E0.1 |
| E3.2 | `lib/availability.ts`: Mock durch echte Datenbank ersetzen (`getBookedDates`, `checkAvailability`, `createBooking`) | offen | E3.1 |
| E3.3 | **Verfügbarkeitsprüfung und Eintrag in einer Transaktion**, oder Unique-Constraint auf Burg + Tag. Verhindert, dass zwei gleichzeitige Buchungen denselben Samstag erwischen | offen | E3.2 |
| E3.4 | Reservierung mit Verfall: Status `pending`, 20 Minuten Gültigkeit | offen | E3.2 |
| E3.5 | Aufräum-Job, der abgelaufene Reservierungen freigibt. Muss so gebaut sein, dass ein verpasster Lauf beim nächsten Mal mit aufräumt | offen | E3.4 |
| E3.6 | Belegte Tage im Kalender der Burgseiten anzeigen | offen | E3.2 |
| E3.7 | Buchungsreferenz von 8 auf 12 Zeichen verlängern (`crypto.randomUUID()` ist schon richtig, aber 8 Hex-Zeichen sind nur ~4 Mrd. Möglichkeiten) | offen | — |
| E3.8 | Mindestvorlaufzeit und Sperrtage aus `lib/booking-rules.ts` gegen die Datenbank prüfen | offen | E3.2 |
| E3.9 | **Kalenderanbindung entscheiden.** Falls du die Buchungen unterwegs im Kalender sehen willst: datensparsam halten. Vorschlag — Burg, Mietzeitraum, Reservierungsnummer, Status, Abholung/Lieferung, Ortscode, Übergabezeiten. Anschrift und Telefon nur, soweit für die Lieferung nötig. **Preise, E-Mail-Adresse und Freitextbemerkungen gehören nicht in den Kalender.** Datenminimierung nach Art. 5 Abs. 1 lit. c DSGVO. Besser als ein zweiter Datenbestand: ein geschützter Zugriff auf die Buchung selbst | offen | E3.2, E0.7 |
| E3.10 | Doppelte Datenhaltung vermeiden: falls Kalender und Datenbank beides führen, festlegen, welche Quelle maßgeblich ist, und wie bei Abweichung verfahren wird | offen | E3.9 |

---

# E4 — Zahlungsanbindung Mollie

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E4.1 | **Mollie-Verifizierung abschließen.** „Geschäftstätigkeit" ist offen. Dabei die hinterlegte Webseiten-URL von der Relaunch-Adresse (liefert HTTP 401) auf die echte Domain umstellen — sie erscheint auf Rechnungen und auf der Bezahlseite | offen | E0.3 |
| E4.2 | Testmodus-Durchlauf abschließen: Zahlungslink öffnen, bezahlen, Status auf „Bezahlt" prüfen, Link erneut öffnen (muss abgelehnt werden), Rückerstattung auslösen | läuft | — |
| E4.3 | `/api/buchung`: Zahlung bei Mollie anlegen, Referenz in `metadata`, Weiterleitung auf `_links.checkout` | offen | E3.4 |
| E4.4 | **Webhook mit Signaturprüfung.** Mollie sendet `X-Mollie-Signature`: HMAC-SHA256 über den unveränderten Nachrichtenkörper, zeitkonstanter Vergleich. Geheimnis aus dem Dashboard, über „Roll secret" wechselbar | offen | E4.3 |
| E4.5 | Status aktiv bei Mollie abholen statt dem Inhalt des Webhooks zu glauben; Handler idempotent, damit Mehrfachaufrufe nicht doppelt bestätigen | offen | E4.4 |
| E4.6 | **Zahlungsmethoden festlegen.** Vorschlag: Karte und Überweisung aktiv, **Klarna abschalten** (2,99 % + 0,35 € gegen 1,80 % + 0,25 € bei Karte; bringt bei Vorauszahlung keinen Nutzen) | offen | — |
| E4.7 | Rechnung mit § 19-Hinweis. Mollie Invoicing bietet „Ohne Mehrwertsteuer" und ein Memo-Feld für den Kleinunternehmer-Satz | offen | E4.1 |
| E4.8 | Kaution bleibt bar und läuft **nicht** über den Checkout — in Preisanzeige, Mail und Rechnung getrennt ausweisen | offen | — |
| E4.9 | Live-Schlüssel einrichten, Testmodus abschalten, erste echte Zahlung mit Kleinbetrag prüfen | offen | E4.1, E4.5 |

---

# E5 — E-Mail-Kommunikation

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E5.1 | Versanddienst auswählen und Domain verifizieren. Kandidaten: Resend (3.000/Monat, 100/Tag, US), Brevo oder Mailjet (EU) | offen | E0.3 |
| E5.2 | Vorlage **Reservierungsbestätigung** (Anfrage eingegangen, Termin vorgemerkt, Frist) | offen | E5.1 |
| E5.3 | Vorlage **Angebot mit Zahlungslink** (Zusammenfassung, aufgeschlüsselter Preis, Barkaution, Frist, Hinweis zum Vertragsschluss) | offen | E5.1, E0.4 |
| E5.4 | Vorlage **Buchungsbestätigung** nach Zahlungseingang (Termin, Uhrzeit, Adresse, was der Kunde vorbereiten muss) | offen | E5.1 |
| E5.5 | Vorlage **Rechnung** mit § 19-Hinweis | offen | E4.7 |
| E5.6 | Betreiber-Benachrichtigung bei jeder Buchung und bei jedem Zahlungseingang | offen | E5.1 |
| E5.7 | Zustellbarkeit testen: an GMX, Gmail, Outlook und T-Online senden und prüfen, wo die Mail landet | offen | E1.4, E5.2 |
| E5.8 | **Ein fehlgeschlagener Mailversand darf die Buchung nie verlieren.** Versandstatus getrennt vom Buchungsstatus führen, Wiederholung einbauen, Betreiber benachrichtigen. Und: der angezeigte Status muss der Wirklichkeit entsprechen — in der Relaunch-Version meldete die Anzeige „Versand ausstehend", obwohl die Mails zugestellt waren | offen | E5.1 |

---

# E6 — Recht und Steuern

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E6.1 | Mietbedingungen, Abschnitt „Geltungsbereich und Vertrag": Vertragsschluss nach gewählter Variante neu formulieren | offen | E0.4 |
| E6.2 | Mietbedingungen: **Abschnitt „Zahlung" ergänzen** — fehlt bisher vollständig in den 14 Abschnitten | offen | E0.4 |
| E6.3 | Storno-Abschnitt: Rückerstattungsregel und Fristen ergänzen | offen | E6.2 |
| E6.4 | Buchungsbutton-Text an die gewählte Variante anpassen (`components/booking/booking-form.tsx`) | offen | E0.4 |
| E6.5 | **Widerrufsrecht klären.** Fernabsatzvertrag mit Verbrauchern bedeutet grundsätzlich 14 Tage Widerruf. Für Dienstleistungen im Zusammenhang mit Freizeitbetätigungen zu einem bestimmten Termin gibt es eine Ausnahme (§ 312g Abs. 2 BGB). Ob eine Hüpfburgvermietung darunter fällt, muss anwaltlich geklärt werden — ohne die Ausnahme könnte ein Kunde binnen 14 Tagen widerrufen und Rückzahlung verlangen | offen | — |
| E6.6 | AVV nach Art. 28 DSGVO mit Hoster, Versanddienst und Mollie abschließen. **Bei netcup konkret:** Customer Control Panel → Stammdaten → Reiter Auftragsverarbeitung → „AV-Vertrag erstellen". Kostenlos, Selbstbedienung, elektronische Signatur genügt, netcup legt eine Kopie ab. Individuelle Anpassung ist nicht möglich. [geprüft bei netcup] | offen | E0.1, E5.1 |
| E6.7 | Datenschutzerklärung: alle Auftragsverarbeiter namentlich nennen; bei US-Anbietern Drittlandübermittlung und Data-Privacy-Framework ergänzen | offen | E6.6 |
| E6.8 | USt-IdNr. beim BZSt beantragen | offen | — |
| E6.9 | **Reverse Charge mit dem Steuerberater klären.** Mollie sitzt in den Niederlanden: § 13b UStG greift auf die Gebühren. Als Kleinunternehmer schuldest du die 19 %, kannst sie nicht als Vorsteuer abziehen und musst eine Umsatzsteuervoranmeldung abgeben. Gilt zusätzlich für jeden ausländischen Dienst (Vercel, Resend) | offen | E6.8 |
| E6.10 | **Löschkonzept, nach Datenart getrennt:** erfolglose Anfragen, Buchungen, Rechnungen (10 Jahre, § 147 AO), Protokolldateien, Sicherungen und — falls es sie gibt — Kalendertermine. Jede Art hat eine eigene Frist; Lieferadressen und Bemerkungsfelder nach 12 Monaten aus der laufenden Datenbank entfernen | offen | E3.1 |
| E6.11 | Impressum und Datenschutzerklärung auf die neue Domain und den neuen Hoster aktualisieren | offen | E1.2 |
| E6.12 | **Privates Google-Konto geschäftlich genutzt.** Bei Mollie ist `peter.ahlborn.001@gmail.com` hinterlegt. Für ein privates Gmail-Konto gibt es keinen AVV und keine geklärte Drittlandübermittlung. Entweder auf das eigene Domain-Postfach umstellen oder Google Workspace mit AVV nehmen. Gilt für jeden geschäftlich genutzten Google-Dienst, Kalender eingeschlossen | offen | E1.3 |
| E6.13 | Datenschutzerklärung inhaltlich vervollständigen: Zwecke, **Rechtsgrundlagen** (für Reservierungsdaten regelmäßig Art. 6 Abs. 1 lit. b — Vertragsanbahnung und -erfüllung), Empfänger, Speicherfristen oder deren Kriterien, Betroffenenrechte | offen | E6.10 |
| E6.14 | **Namentlich zuständige Person festlegen** für Updates der Buchungssoftware, Fehlermeldungen, Wiederherstellung und Datenschutzvorfälle. Bei einer Datenschutzverletzung läuft die Meldefrist nach Art. 33 DSGVO von 72 Stunden — dafür muss klar sein, wer handelt, auch im Urlaub | offen | — |

---

# E7 — Sicherheit

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E7.1 | **Sperre erst beim Checkout**, nicht beim Absenden des Formulars. Verkürzt das Fenster, in dem jemand Termine blockieren kann | offen | E4.3 |
| E7.2 | Aufrufbegrenzung auf `/api/buchung`, etwa fünf pro Stunde und IP | offen | E4.3 |
| E7.3 | Obergrenze offener Reservierungen: höchstens zwei pro IP-Adresse und pro E-Mail-Adresse | offen | E3.4 |
| E7.4 | Signierter Token, der beim Aufbau der Buchungsseite ausgestellt wird und den der Endpunkt verlangt — nur wer die Seite geladen hat, kann buchen | offen | E4.3 |
| E7.5 | Honeypot-Feld und Mindestverweildauer gegen einfache Bots | offen | E2.1 |
| E7.6 | Alle Geheimnisse als Umgebungsvariablen; Secret-Scanning im Repository einschalten | offen | E1.1 |
| E7.7 | Cron-Endpunkt mit eigenem Geheimnis absichern, sonst kann jeder den Aufräum-Job auslösen | offen | E3.5 |
| E7.8 | Sicherheitskopfzeilen in `next.config.mjs`: HSTS (von Mollie ausdrücklich empfohlen), Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy` | offen | E1.6 |
| E7.9 | Dependabot einschalten; 13 direkte Fremdpakete niedrig halten, Versionen festnageln | offen | — |
| E7.10 | **Architekturentscheidung festhalten: kein Admin-Login in der Webseite.** Buchungen werden per Mail und in der Datenbank eingesehen. Eine Anmeldeseite im Internet ist die Angriffsfläche, die wir vermeiden | offen | — |
| E7.11 | Bestätigungsseite gegen Durchprobieren von Referenzen absichern (Aufrufbegrenzung) und nur die nötigen Daten anzeigen | offen | E3.7 |
| E7.12 | SQL ausschließlich mit Platzhaltern, nie durch Zusammenbauen von Zeichenketten | offen | E3.2 |
| E7.13 | **Zwei-Faktor-Anmeldung** für alle Zugänge einschalten: Hoster, GitHub, Mollie, Google. Das ist die wirksamste einzelne Maßnahme überhaupt — ein gestohlenes Hoster-Passwort gibt Zugriff auf alles | offen | E1.1 |
| E7.14 | **Öffentliche Verfügbarkeitsschnittstelle prüfen:** Sie darf ausschließlich freie und belegte Tage zurückgeben. Keine Namen, keine Termindetails, keine Buchungsdaten — auch nicht in Feldern, die die Webseite nicht anzeigt. Ausdrücklich im Abnahmetest nachsehen, nicht nur im Code | offen | E3.6 |
| E7.15 | Schlüssel ausschließlich serverseitig. Falls eine Kalenderanbindung kommt: Dienstkonto nur für den Verleihkalender berechtigen, nicht für das ganze Konto | offen | E3.9 |

---

# E8 — Inhalte und Daten

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E8.1 | **Clown-Fotos ersetzen.** Die zwei Bilder in `lib/castles.ts` zeigen noch die alte Kiddyfun-Burg und sind mit `// PLATZHALTER` markiert. Gebraucht werden Fotos der JB „Hüpfburg klatschender Clown Standard" | offen | — |
| E8.2 | Dachhinweis beim Mini-Zirkus in den Text aufnehmen: schützt kleine Kinder vor Sonneneinstrahlung — das Unterscheidungsmerkmal gegenüber den Wettbewerbern im Umkreis | offen | — |
| E8.3 | Preise, Zonen und Pakete auf der Webseite gegen `einkauf/data/markt.json` prüfen (169/199/209 €, Pakete 229/269/279 €, Zonen 59/89/109 €) | offen | — |
| E8.4 | FAQ durchsehen: Wochenendregelung, Safety-Sets, harter Untergrund, Halle | offen | — |
| E8.5 | Safety-Set-Inhalte gegen den tatsächlichen Einkauf prüfen (Set 1: Matten, 2 Warnwesten, Windmesser; Set 2: zusätzlich Wassersäcke, 160 kg je Ankerpunkt) | offen | E0.5 |
| E8.6 | Burgfotos komprimieren. Gemessen 1,7 bis 2,1 MB pro Seitenaufruf bei 32 bis 41 Anfragen — für eine Seite dieser Art reichlich | offen | — |

---

# E9 — Betrieb und Überwachung

| Nr. | Story | Status | Abhängig von |
|---|---|---|---|
| E9.1 | **Backup der Buchungen.** Täglicher Export dorthin, wo du ihn selbst in der Hand hast. Die Saison darf nicht an einer Datenbank hängen, die du nicht sichern kannst | offen | E3.1 |
| E9.2 | Tagesmail mit Kennzahlen: Buchungen, offene Reservierungen, Fehler. Weder Vercel noch netcup meldet, wenn der Cron-Job stirbt | offen | E3.5 |
| E9.3 | Erreichbarkeitsüberwachung der Seite und des Buchungsendpunkts | offen | E1.6 |
| E9.4 | Ausrollprozess dokumentieren, damit eine Preisänderung ohne Rückfrage möglich ist | offen | E1.8 |
| E9.5 | Notfallablauf aufschreiben: Was tun, wenn die Seite am Samstagmorgen nicht erreichbar ist | offen | E9.3 |
| E9.6 | Spend Limit bzw. Verbrauchsgrenze beim Hoster setzen und harten Stopp einschalten (bei Vercel voreingestellt 200 $ ohne harten Stopp) | offen | E1.1 |
| E9.7 | **Wiederherstellung vor dem Start tatsächlich durchführen**, nicht nur die Sicherung einrichten. Danach die wiederhergestellten Buchungen gegen den Kalender bzw. die Mails abgleichen — sonst kann nach einem Datenverlust eine Burg als frei erscheinen oder ein Kalendereintrag ohne Buchung übrig bleiben | offen | E9.1 |
| E9.8 | **Tariflücke bei netcup:** Der Backup-Manager ist enthalten, **sichert aber keine E-Mails** — Mail- und Webserver laufen getrennt. Wiederherstellung nur auf dasselbe Hosting, über 2 GB nur mit Support. Wenn aufbewahrungspflichtige Korrespondenz im Geschäftspostfach liegt, braucht sie eine eigene Sicherung. [geprüft bei netcup] | offen | E0.1 |
| E9.9 | **Zwei Fehlerregeln festschreiben.** Erstens: Fällt die Datenbank oder der Kalender aus, wird **keine** Reservierung bestätigt. Zweitens: Fällt der Mailversand aus, bleibt die gespeicherte Reservierung erhalten und der Betreiber wird benachrichtigt. Beides gehört in den Code, nicht in ein Handbuch | offen | E5.8 |
| E9.10 | Sicherungen verschlüsselt ablegen | offen | E9.1 |

---

# E10 — Marktbeobachtung

Bestehendes internes Werkzeug, läuft weiter.

| Nr. | Story | Status |
|---|---|---|
| E10.1 | Wettbewerbsdaten in `einkauf/data/markt.json` aktuell halten (Stand: 7.12.2026, 21 Anbieter, 91 Burgen) | offen |
| E10.2 | Merkliste wöchentlich prüfen (`einkauf/data/watchlist.txt`) | offen |
| E10.3 | Nach dem Saisonstart erfassen, wie viele Anfragen außerhalb der Geschäftszeiten kommen und wie viele davon kalt werden — die Zahl entscheidet, ob die Zahlungsautomatik wirtschaftlich ist | offen |

---

# E11 — Abnahme vor dem ersten echten Kunden

Kein Ausbau, sondern ein Tor. Diese vier Punkte werden **nachgewiesen**, nicht behauptet,
und erst danach geht die Buchungsstrecke mit echten Kundendaten live. Sie sind
aussagekräftiger als jedes zusätzlich angebotene „Security-Paket" des Hosters.

| Nr. | Nachweis | Status | Abhängig von |
|---|---|---|---|
| E11.1 | **Verträge liegen vor.** AVV mit Hoster, Versanddienst und Mollie abgeschlossen und abgelegt. Falls ein Google-Dienst geschäftlich genutzt wird: geklärt, welcher Vertrag ihn und das verwendete Konto abdeckt, Drittlandübermittlung eingeschlossen | offen | E6.6, E6.12 |
| E11.2 | **Öffentlicher Test zeigt ausschließlich Belegungsdaten.** Von außen, ohne Anmeldung, die Verfügbarkeitsschnittstelle abrufen und belegen, dass keine Namen und keine Termindetails sichtbar sind | offen | E7.14 |
| E11.3 | **Eine Buchung ist aus der Sicherung vollständig wiederherstellbar.** Einmal durchgeführt, nicht nur eingerichtet | offen | E9.7 |
| E11.4 | **Eine Reservierungsmail ist tatsächlich zugestellt** — an ein echtes Fremdpostfach, nicht nur im Protokoll als versendet markiert | offen | E5.7 |
| E11.5 | Abnahmeprotokoll mit Datum und Ergebnis in diesem Repository ablegen | offen | E11.1–E11.4 |

---

# Fahrplan

## Phase 1 — Entscheiden (E0)

Ohne diese Antworten kann nichts gebaut werden: **welche Codebasis** (E0.7),
**Hosting** (E0.1) und **Technologie** (E0.2). Dazu die **Domain** (E0.3), weil Mollie und
der Mailversand darauf warten.

**Was als Nächstes dran ist:** E0.7, dann E0.1, E0.2, E0.3.

E0.7 steht zuerst, weil alles andere sonst am falschen Stand gemacht wird. Es gibt zwei
Versionen dieser Webseite, und die Befunde der externen Analyse betreffen die andere.

## Phase 2 — Seite in Betrieb nehmen

E1 komplett, E2 komplett, E8.1 bis E8.3, E6.11.

Am Ende dieser Phase läuft die Seite unter eigener Domain, ist auffindbar, und eine
Bestellung landet zuverlässig in deinem Postfach. Zahlungslinks machst du von Hand in
Mollie, etwa drei Minuten pro Buchung.

> ### Hier ist das Ziel erreicht.
> Eine funktionsfähige Webseite für den Betrieb, über die Kunden bestellen und bezahlen.
> Alles Folgende ist Ausbau, nicht Voraussetzung.

## Phase 3 — Rechtlich sauber abschließen

E6 komplett. Diese Phase läuft parallel zu Phase 2 und muss **vor der ersten echten
Buchung** fertig sein — insbesondere E6.5 (Widerrufsrecht), E6.2 (Abschnitt Zahlung in den
Mietbedingungen), E6.6 (AVV) und E6.12 (privates Google-Konto).

Dazu gehören jetzt auch die Sofortmaßnahmen, die unabhängig von allem anderen gelten:
**E7.13 (Zwei-Faktor-Anmeldung)** und **E6.14 (zuständige Person)**. Beides kostet eine
halbe Stunde und ist ohne Entscheidung machbar.

## Phase 4 — Zahlung automatisieren

E3 komplett, E4 komplett, E5 komplett, E7.1 bis E7.5, E7.7, E7.11, E7.12, E7.14, E7.15.

Danach läuft der ganze Ablauf ohne dein Zutun: Kunde bucht, Termin wird gesperrt, Kunde
zahlt, Buchung ist bestätigt, beide Mails sind raus. Auch sonntagabends um elf.

**Voraussetzung:** Hosting mit Node.js (E0.1) und die Erkenntnis aus E10.3, dass sich der
Aufwand lohnt.

## Phase 5 — Betrieb absichern

E7.6, E7.8 bis E7.10, E9 komplett, E8.6.

Backup, Überwachung, Benachrichtigung, verschlüsselte Sicherungen, die beiden Fehlerregeln
aus E9.9. Das ist die Phase, die man gern überspringt und die man beim ersten Ausfall
schmerzlich vermisst.

## Phase 6 — Abnahme und Freigabe

E11 komplett. Vier Nachweise, dann geht es mit echten Kundendaten live. Nicht vorher.

---

## Herkunft der Punkte

| Quelle | Was daraus eingeflossen ist |
|---|---|
| Eigene Prüfung des Repositories, 10.–11.12.2026 | E2 (Formular liefert nichts), E3.7 (Referenzlänge), E8.1 (Platzhalterfotos), E8.6 (Seitengewicht gemessen: 32–41 Anfragen, 1,7–2,1 MB), E7.9 (13 Fremdpakete) |
| Mollie-Dokumentation | E4.4 (Signaturprüfung `X-Mollie-Signature`, HMAC-SHA256, zeitkonstanter Vergleich), E4.5, E7.8 (HSTS) |
| netcup-Dokumentation, geprüft 11.12.2026 | E6.6 (AVV im CCP), E9.8 (Backup-Manager sichert keine E-Mails) |
| Externe Analyse, 11.12.2026 | E3.9, E3.10, E5.8, E6.10, E6.12, E6.13, E6.14, E7.13, E7.14, E7.15, E9.7, E9.9, E9.10, E11 komplett |

Zur externen Analyse: Ihre beiden netcup-Angaben habe ich nachgeprüft, beide stimmen. Ihr
Befund zur Google-Kalender-Anbindung trifft auf **dieses** Repository nicht zu — daher
E0.7.

---

## Was bewusst nicht im Backlog steht

| Thema | Grund |
|---|---|
| PayPal | zurückgestellt — privates Konto nicht nutzbar, Umwandlung ist einseitig |
| Umsatzsteueroption | zurückgestellt (E6.9 bleibt davon unberührt) |
| Eigener Admin-Bereich | bewusst nicht gebaut, siehe E7.10 |
| Mehrsprachigkeit | kein Bedarf im Liefergebiet |
| Online-Kaution | Kaution bleibt bar, siehe E4.8 |
