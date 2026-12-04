"""Holt den JB-Katalog über die Store-API des Shops (dieselbe Schnittstelle, die die
Webseite selbst benutzt) und legt die Rohdaten als JSON ab.

Aufruf: fetch_jb_api.py <zielverzeichnis>
Ergebnis: <ziel>/jb_api_products.json mit allen Produkten samt Maßen, Gewicht,
Preis (netto), Kategorien, Slug und Eigenschaften (Farben, Lieferumfang, Personen).
"""
import json, sys, os, time
import urllib.request

API = "https://shopware.huepfburgenwelt.de/store-api/product"
KEY = "SWSCEU8XM3ZEDMFONEXGRK84MQ"  # öffentlicher Schlüssel aus der Shop-Seite
DE_LANG = "01982bc3b3c172a28e5f5da37536b4e2"  # deutsche Sprache im Shop
OUT = os.path.join(sys.argv[1], "jb_api_products.json")
LIMIT = 100

BODY = {
    "limit": LIMIT,
    "total-count-mode": 1,
    "associations": {
        "seoUrls": {},
        "categories": {},
        "properties": {"associations": {"group": {}}},
        "cover": {"associations": {"media": {}}},
    },
}


def call(page):
    body = dict(BODY, page=page)
    req = urllib.request.Request(
        API, data=json.dumps(body).encode(),
        headers={"sw-access-key": KEY, "Content-Type": "application/json",
                 "Accept": "application/json", "Accept-Language": "de",
                 "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                               "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read())


def slim(e):
    """Nur die Felder behalten, die wir brauchen."""
    props = []
    for p in e.get("properties") or []:
        props.append([((p.get("group") or {}).get("name") or ""), p.get("name") or ""])
    slugs, de_slug = [], None
    for u in e.get("seoUrls") or []:
        path = u.get("seoPathInfo")
        if not path:
            continue
        slugs.append(path)
        if u.get("languageId") == DE_LANG and not u.get("isDeleted"):
            de_slug = path
    cover = ((e.get("cover") or {}).get("media") or {}).get("url")
    return {
        "nr": e.get("productNumber"),
        "name": (e.get("translated") or {}).get("name") or e.get("name"),
        "price": (e.get("calculatedPrice") or {}).get("unitPrice"),
        "l": e.get("length"), "w": e.get("width"), "h": e.get("height"),
        "kg": e.get("weight"),
        "cats": [c.get("name") for c in (e.get("categories") or []) if c.get("name")],
        "slugs": slugs,
        "de": de_slug,
        "img": cover,
        "stock": e.get("availableStock"),
        "props": props,
        "desc": ((e.get("translated") or {}).get("description") or "")[:1500],
    }


first = call(1)
total = first.get("total") or 0
pages = (total + LIMIT - 1) // LIMIT
out = [slim(e) for e in first.get("elements", [])]
print(f"{total} Produkte, {pages} Seiten")
for p in range(2, pages + 1):
    for attempt in range(3):
        try:
            d = call(p)
            break
        except Exception as ex:
            print(f"  Seite {p} Versuch {attempt + 1}: {type(ex).__name__}")
            time.sleep(3)
    else:
        print(f"  Seite {p} ausgelassen")
        continue
    out.extend(slim(e) for e in d.get("elements", []))
    if p % 5 == 0:
        print(f"  Seite {p}/{pages}, {len(out)} Produkte")
    time.sleep(0.3)

json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
print("geschrieben:", OUT, len(out), "Produkte")
