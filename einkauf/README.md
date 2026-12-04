# Einkaufsrecherche Hüpfburgen und Zubehör

Daten und Werkzeuge hinter `public/einkauf-eu.html`, `public/zubehoer-eu.html`,
`public/merkliste.html` und `public/korb.html`.

Die vier Seiten teilen sich den Browser-Speicher: `hb-merkliste-v1` (gemerkte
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
einkauf/tools/publish_static.sh  # nur die drei Seiten in gh-pages übernehmen
```

Die Abrufe beachten robots.txt. Gesperrte Seiten werden nicht umgangen.
