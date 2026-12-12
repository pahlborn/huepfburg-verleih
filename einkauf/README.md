# Einkaufsrecherche Hüpfburgen und Zubehör

Die sechs Seiten werden separat für GitHub Pages gebaut. Das freigegebene Ziel ist der Branch `planung-pages`, Ordner `/ (root)`. Die alten Branches `gh-pages` und `archiv/gh-pages-2026-12-12` enthalten auch Kundenseiten und dürfen nicht als Quelle ausgewählt werden.

## Paket und Prüfung

Aus dem Repository-Stamm mit Python 3.10+ ein neues Ziel außerhalb des Arbeitsbaums angeben.

```sh
ziel=$(mktemp -d)
bash scripts/deploy-pages.sh "$ziel/pages"
(cd "$ziel/pages" && sha256sum *.html)
python3 tests/planning.py
```

Der Browser-Test benötigt Playwright für Python und Chromium. Optional zeigt `CHROMIUM` auf die ausführbare Datei und `LEAFLET_DIST` auf den lokalen dist-Ordner von Leaflet 1.9.4. Er verwendet kurzlebige Browserprofile und fängt alle Anfragen lokal ab. Ohne Kartenbibliothek bleiben Rechner und Tabellen bedienbar.

Beide bisherigen Veröffentlichungsskripte erzeugen nur noch ein lokales Paket. Vorhandene Ziele werden abgewiesen. Keine Dateien aus `public/`, `out/` oder alten Veröffentlichungen hinzukopieren. Die dort noch vorhandenen historischen HTML-Kopien sind keine Quelle für Pages. Der Netcup-Worker filtert sie aus.

| URL-Datei | Vorlage in einkauf/templates |
| --- | --- |
| einkauf-eu.html | castles.html |
| zubehoer-eu.html | accessories.html |
| merkliste.html | merkliste.html |
| korb.html | basket.html |
| vergleich.html | vergleich.html mit markt.json |
| wettbewerb.html | vollständige statische Wettbewerbsseite aus 8c07c19, inklusive eingebetteter Daten |

Die Wettbewerbsseite wird als vollständiges Dokument gepflegt. wettbewerber.json ist kein Generator dieser Seite. Die neue Navigation verbindet nur diese sechs Seiten. Externe Schriftarten, Produktbilder und die Karte benötigen Netzwerkzugriff. Alle Inhalte einschließlich der Preisüberlegungen sind nach Veröffentlichung öffentlich. noindex ist kein Zugriffsschutz.

## Aktivierung und spätere Änderungen

1. Geprüfte sechs Dateien als vollständigen neuen Dateibaum in `planung-pages` einstellen. Bei Updates einen Folgecommit auf der bisherigen Spitze verwenden. Kein Force-Push. Den Remote-Baum und alle Prüfsummen gegen das lokale Paket abgleichen.
2. Unter Settings → Pages → Build and deployment „Deploy from a branch“ wählen, `planung-pages` und `/ (root)` speichern. Keine eigene Domain eintragen.
3. Nach dem Build die sechs Dateinamen unter https://pahlborn.github.io/huepfburg-verleih/ ohne Anmeldung prüfen. Startseite, Buchung, Buchungsbestätigung, Zahlung und alte Burgseiten müssen 404 liefern. Bei unerwartetem Inhalt Pages deaktivieren und den letzten geprüften Planungsstand als neuen Commit wiederherstellen.
4. Links mit Parametern ausschließlich mit synthetischen Testdaten in einem separaten Profil prüfen. Das Öffnen eines geteilten Links kann die Auswahl im jeweiligen Browser ergänzen. Ein Deployment sichert keine Browserdaten.

Die vier Einkaufsseiten teilen sich den Browser-Speicher: `hb-merkliste-v1` (gemerkte
Artikel), `hb-merkliste-assign-v1` (Zubehör je Burg) und `hb-korb-v1`
(Stückzahlen im Korb, Vorlage `templates/basket.html`). Jede Liste reist über
die Adresszeile mit: `?f=` Merkliste, `&g=` Zuordnung, `?k=` Korb mit
Stückzahl.

- `data/base_castles.json`: Grunddaten der Burgen (Stand 9. Oktober 2026), ohne Angebote.
- `data/castles.json`: aktueller Stand mit Preisen, Rabatten und Outlet-Burgen. Wird bei jedem Lauf neu geschrieben.
- `data/accessories.json`: Zubehör und Gebläse.
- `data/watchlist.txt`: Merkliste-Link oder Produkt-URLs, die im Bericht mit ★ markiert werden.
- `templates/`: Seitenvorlagen, `__DATA__` wird durch die JSON-Daten ersetzt.

## Zertifizierung (Feld `cz`)

`tools/classify_cert.py` liest den Seitentext jeder Burg und setzt drei Stufen:

- `z` – Zertifikat einer Prüfstelle genannt (Drittprüfung behauptet), `csn: true` wenn eine Seriennummer dabeisteht
- `n` – nur Normangabe wie „gefertigt nach EN 14960“ (Eigenerklärung des Herstellers)
- `k` – keine Angabe zu EN 14960 gefunden, auch wenn die Seite nicht lesbar war

`cq` hält die gefundene Textstelle als Nachweis; sie steht auf der Seite im
Tooltip der Pille. Das alte Ja/Nein-Feld `en` ist entfallen: es war wahr,
sobald „14960“ irgendwo auf der Seite vorkam, und traf damit 424 von 428
Modellen. „TÜV geprüft“ ohne Nennung der Norm zählt nicht als Nachweis.

## Wöchentlicher Lauf

```
einkauf/run_weekly.sh            # Preise lesen, zusammenführen, Seiten bauen, Bericht in einkauf/work/report.md
bash einkauf/tools/publish_static.sh "$ziel/neu"  # alternativer lokaler Build
```

Die Abrufe beachten robots.txt. Gesperrte Seiten werden nicht umgangen.
