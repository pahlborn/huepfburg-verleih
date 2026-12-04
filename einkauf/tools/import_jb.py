"""Pflegt den über die Store-API geholten JB-Katalog in unsere Datendateien ein.

Aufruf: import_jb.py <jb_api_products.json> <datenverzeichnis>

Vorhandene JB-Einträge werden über die URL wiedererkannt und aktualisiert, ohne
die von Hand erfassten Felder (Material, Versandhinweis, Notizen) zu verlieren.
Fehlende Burgen und Zubehörartikel kommen neu dazu. Andere Anbieter bleiben
unberührt.
"""
import json, sys, os, re

API_FILE, DATA = sys.argv[1], sys.argv[2]
BASE = "https://www.huepfburgenwelt.de/"

BURG_CATS = {
    "Standard Hüpfburg Kaufen", "Kleine Hüpfburg Kaufen", "Große Hüpfburg kaufen",
    "Slide Combo Hüpfburg", "Multifun Hüpfburg", "Hüpfburg Multiplay Klein",
    "Hüpfburg Multiplay Standard", "Hüpfburg Multiplay Groß", "Disco Hüpfburgen",
    "Midi", "Midi Multifun", "Mini mit dach", "Doubleslide Hüpfburg",
}
ZUB_CATS = {
    "Hüpfburgen Zubehör", "Hüpfburgen & Zubehör", "Gebläse", "Bodenplane",
    "Fallmatten", "Sackkarre", "Reinigung & Wartung", "Zubehör",
    "Rutsch & Kletterplane",
}
FARBEN = {"blauw": "blau", "geel": "gelb", "groen": "grün", "rood": "rot",
          "oranje": "orange", "roze": "rosa", "wit": "weiß", "bruin": "braun",
          "zwart": "schwarz", "grijs": "grau"}


def props(p, group):
    return [v for g, v in p["props"] if g == group]


def one(p, group):
    v = props(p, group)
    return v[0] if v else None


def colors(p):
    out = []
    for v in props(p, "Specs inflated product base colors"):
        de = FARBEN.get(v.strip().lower(), v.strip())
        if de not in out:
            out.append(de)
    return out


def num(v):
    try:
        return round(v / 1000, 2) if v else None
    except Exception:
        return None


def persons(p):
    v = one(p, "Anzahl der Benutzer")
    if v and v.strip().isdigit() and int(v) > 0:
        return int(v)
    cap = one(p, "Specs inflated product capacity filters") or ""
    m = re.findall(r"\d+", cap)
    return int(m[-1]) if m else None


def cert(p):
    """Zertifizierungsstufe aus den Produkteigenschaften des Shops."""
    z = props(p, "Zertifikat")
    inkl = props(p, "Inklusive")
    schein = any("Zulassungsbescheinigung" in i for i in inkl)
    if any("Prüfstelle" in x for x in z):
        q = "Eigenschaft im Shop: Zertifikat einer Prüfstelle nach NEN-EN 14960"
        if schein:
            q += "; Zulassungsbescheinigung gemäss EN14960 im Lieferumfang"
        return "z", q, schein
    if schein:
        return "z", "Zulassungsbescheinigung gemäss EN14960 im Lieferumfang", True
    if any("14960" in x for x in z):
        return "n", "Eigenschaft im Shop: " + z[0], False
    return "k", "EN 14960 in den Produkteigenschaften nicht genannt", False


def burg_cat(p):
    if any("Multiplay" in c for c in p["cats"]):
        return "Multiplay/Combo"
    if "Ja" in props(p, "Specs inflated product has slide"):
        return "Hüpfburg mit Rutsche"
    return "Hüpfburg"


def zub_cat(p):
    n = p["name"].lower()
    if re.search(r"heizelement|deflator|trichter|schalldämmung|absaugadapter|manometer", n):
        return "Gebläse-Zubehör"
    if re.search(r"gebläse|blower|hochdruck", n):
        return "Gebläse"
    if re.search(r"unterlegplane|bodenplane|fallmatte|schaummatte|rutschplane|kletter- und", n):
        return "Matten und Planen"
    if re.search(r"erdnäg|erdnagel|wassersäck|wassersack|sandsack|spanngurt|veranker", n):
        return "Befestigung"
    if re.search(r"sackkarre|transporttasche|transportsack|kreuz transport", n):
        return "Transport"
    if re.search(r"sicherheitswest|sicherheitsregel|banner", n):
        return "Strom und Sicherheit"
    if re.search(r"reparatur|tear-aid|reiniger|schimmel|covid", n):
        return "Reinigung und Reparatur"
    return "Spiel und Spaß"


def kw_of(p):
    n = p["name"]
    m = re.search(r"(\d+[,.]\d+)\s*kW", n, re.I)
    if m:
        return float(m.group(1).replace(",", "."))
    m = re.search(r"(\d{3,4})\s*W(?:att)?\b", n, re.I)
    if m:
        return round(int(m.group(1)) / 1000, 3)
    return None


def hp_of(p):
    m = re.search(r"(\d+[,.]?\d*)\s*HP", p["name"], re.I)
    return float(m.group(1).replace(",", ".")) if m else None


def nm(p):
    """Produktname ohne überzählige Leerzeichen aus dem Shop."""
    return re.sub(r"\s+", " ", p["name"]).strip()


def clean(html):
    t = re.sub(r"<[^>]+>", " ", html or "")
    return re.sub(r"\s+", " ", t).strip()


prods = json.load(open(API_FILE))
by_url = {}
for p in prods:
    if p.get("de"):
        by_url[BASE + p["de"].lstrip("/")] = p

burgen = {u: p for u, p in by_url.items() if set(p["cats"]) & BURG_CATS}
zub = {u: p for u, p in by_url.items() if set(p["cats"]) & ZUB_CATS and u not in burgen}
print(f"API: {len(burgen)} Burgen, {len(zub)} Zubehörartikel mit deutscher URL")


def burg_record(u, p, old=None):
    cz, cq, csn = cert(p)
    inkl = props(p, "Inklusive")
    col = colors(p)
    r = dict(old or {})
    r.update({
        "p": 0, "n": nm(p), "u": u,
        "pn": p["price"], "pf": "netto",
        "po": f"{p['price']:,.2f} € netto".replace(",", "X").replace(".", ",").replace("X", "."),
        "l": num(p["l"]), "w": num(p["w"]), "h": num(p["h"]),
        "k": persons(p), "kg": p["kg"] or None,
        "bl": "Gebläse" in inkl,
        "sl": "Ja" in props(p, "Specs inflated product has slide"),
        "r": "Ja" in props(p, "Specs inflated product has cover"),
        "t": one(p, "Specs inflated product theme"),
        "c": burg_cat(p), "img": p["img"],
        "used": bool(re.match(r"gebrauchte", nm(p), re.I)),
        "cz": cz, "cq": cq, "col": col or None,
        "nr": p["nr"], "stock": p.get("stock"),
    })
    if csn:
        r["csn"] = True
    else:
        r.pop("csn", None)
    teile = []
    if col:
        teile.append("Farben: " + ", ".join(col))
    if inkl:
        teile.append("Lieferumfang: " + ", ".join(sorted(set(inkl))))
    g = one(p, "Garantie")
    if g:
        teile.append(g)
    t = one(p, "Zeit für Auf- und Abbau")
    if t:
        teile.append("Auf- und Abbau " + t)
    gw = one(p, "Gewicht pro Gebläse")
    if gw:
        teile.append(gw)
    neu = "; ".join(teile)
    alt = (old or {}).get("nt") or ""
    # Von Hand erfasste Notizen behalten, Shop-Angaben dahinter
    r["nt"] = (alt.split(" | Shop:")[0] + " | Shop: " + neu).strip(" |") if alt else neu
    if not r.get("m"):
        r["m"] = None
    return r


def zub_record(u, p, old=None):
    col = colors(p)
    r = dict(old or {})
    size = None
    if p["l"] and p["w"]:
        size = f"{num(p['l'])} x {num(p['w'])}" + (f" x {num(p['h'])}m" if p["h"] else " m")
    r.update({
        "p": 0, "n": nm(p), "u": u, "img": p["img"],
        "c": zub_cat(p), "pn": p["price"], "pf": "netto",
        "po": f"{p['price']:,.2f} € netto".replace(",", "X").replace(".", ",").replace("X", "."),
        "kw": kw_of(p) or (old or {}).get("kw"),
        "hp": hp_of(p) or (old or {}).get("hp"),
        "kg": p["kg"] or (old or {}).get("kg"),
        "size": size or (old or {}).get("size"),
        "col": col or None, "nr": p["nr"], "stock": p.get("stock"),
    })
    d = clean(p.get("desc"))
    teile = []
    if col:
        teile.append("Farbe: " + ", ".join(col))
    if d:
        teile.append(d[:260])
    neu = "; ".join(teile)
    alt = (old or {}).get("nt") or ""
    r["nt"] = (alt.split(" | Shop:")[0] + " | Shop: " + neu).strip(" |") if alt else neu
    return r


def merge(path, src, rec_fn, label):
    d = json.load(open(os.path.join(DATA, path)))
    idx = {}
    for i, a in enumerate(d["items"]):
        if a.get("p") == 0:
            idx[a["u"]] = i
    upd = add = 0
    for u, p in src.items():
        if u in idx:
            d["items"][idx[u]] = rec_fn(u, p, d["items"][idx[u]])
            upd += 1
        else:
            d["items"].append(rec_fn(u, p))
            add += 1
    jb_total = sum(1 for a in d["items"] if a.get("p") == 0)
    json.dump(d, open(os.path.join(DATA, path), "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"{path}: {upd} aktualisiert, {add} neu -> {jb_total} JB-{label}, {len(d['items'])} gesamt")


merge("castles.json", burgen, burg_record, "Burgen")
merge("base_castles.json", burgen, burg_record, "Burgen")
merge("accessories.json", zub, zub_record, "Zubehör")
