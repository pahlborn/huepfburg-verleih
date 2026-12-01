"""Ordnet jeder Burg einen Zertifizierungs-Nachweis aus dem Seitentext zu.

Drei Stufen im Feld 'cz':
  'z' = Zertifikat einer Prüfstelle genannt (Drittprüfung behauptet)
  'n' = nur Normangabe, z. B. "gefertigt nach EN 14960" (Eigenerklärung)
  'k' = keine Angabe zu EN 14960 gefunden (auch wenn die Seite nicht lesbar war)
Dazu 'cq' = die gefundene Textstelle als Nachweis und 'csn' = True, wenn eine
Seriennummer genannt ist (modellbezogenes Zertifikat statt Sortiments-Aussage).

Aufruf: classify_cert.py <castles.json> <html-ordner> [base_castles.json ...]
Dateinamen im html-ordner wie in fetch_pages.py: md5(url).hexdigest() + '.html'.
Fehlende Seiten werden nachgeladen, robots.txt wird beachtet.
"""
import json, sys, os, re, html as htmlmod, time, hashlib, collections
import urllib.request, urllib.robotparser, urllib.parse, urllib.error

UA = "Mozilla/5.0 (compatible; research-bot; checks product prices once)"
CJ, HDIR = sys.argv[1], sys.argv[2]
EXTRA = sys.argv[3:]

# Nachweis für eine echte Drittprüfung. Alle Muster gelten nur, wenn die Norm
# auf der Seite steht - "TÜV geprüft" allein zählt nicht.
CERT = [
    r"zertifikat\s+(?:einer\s+)?pr(?:ü|ue)fstelle",
    r"zulassungsbescheinigung",
    r"(?:europ(?:ä|ae)isch(?:es)?\s+)?zertifikat\s+(?:DIN\s+|NEN-)?EN\s*14960",
    r"EN\s*14960[^.\n]{0,60}mit\s+seriennummer",
    r"mit\s+seriennummer",
    r"T(?:Ü|U)V\s*(?:S(?:Ü|U)D|Rheinland|Nord|Austria)?[^.\n]{0,20}(?:zertifiziert|gepr(?:ü|ue)ft)",
    r"europ(?:ä|ae)isch\s+zertifiziert",
    r"keurmerkinstituut",
    r"certificaat\s+van\s+goedkeuring",
    r"gecertificeerd",
]
CERT_RE = [re.compile(p, re.I) for p in CERT]
NORM_RE = re.compile(r"14960", re.I)
SN_RE = re.compile(r"seriennummer", re.I)

robots = {}
FAIL = {}


def rp_for(u):
    host = urllib.parse.urlparse(u).netloc
    if host not in robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            rp.parse(urllib.request.urlopen(urllib.request.Request(
                f"https://{host}/robots.txt", headers={"User-Agent": UA}), timeout=12
            ).read().decode("utf-8", "ignore").splitlines())
        except Exception:
            rp.parse([])
        robots[host] = rp
    return robots[host]


def page_text(u):
    """Seitentext aus dem Ordner, sonst einmal nachladen. None = nicht lesbar."""
    fn = os.path.join(HDIR, hashlib.md5(u.encode()).hexdigest() + ".html")
    raw = None
    if os.path.exists(fn):
        raw = open(fn, "rb").read()
    else:
        if not rp_for(u).can_fetch(UA, u):
            return None
        try:
            raw = urllib.request.urlopen(urllib.request.Request(
                u, headers={"User-Agent": UA, "Accept-Language": "de"}), timeout=25).read(3000000)
            os.makedirs(HDIR, exist_ok=True)
            open(fn, "wb").write(raw)
            time.sleep(0.4)
        except Exception:
            return None
    s = raw.decode("utf-8", "ignore")
    s = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", s)
    s = re.sub(r"(?s)<[^>]+>", " ", s)
    s = htmlmod.unescape(s)
    return re.sub(r"[ \t\xa0]+", " ", s)


def classify(txt, url=""):
    if txt is None:
        return "k", FAIL.get(url, "Seite nicht lesbar"), False
    if not NORM_RE.search(txt):
        return "k", "EN 14960 auf der Seite nicht gefunden", False
    for rx in CERT_RE:
        m = rx.search(txt)
        if not m:
            continue
        a, b = max(0, m.start() - 45), min(len(txt), m.end() + 45)
        q = " ".join(txt[a:b].split())[:140]
        return "z", q, bool(SN_RE.search(txt))
    m = NORM_RE.search(txt)
    a, b = max(0, m.start() - 55), min(len(txt), m.end() + 55)
    return "n", " ".join(txt[a:b].split())[:140], False


d = json.load(open(CJ))

# Fehlende Seiten parallel vorab laden; bereits geladene bleiben liegen.
missing = [a["u"] for a in d["items"]
           if not os.path.exists(os.path.join(HDIR, hashlib.md5(a["u"].encode()).hexdigest() + ".html"))]
if missing:
    import concurrent.futures as cf
    os.makedirs(HDIR, exist_ok=True)

    def grab(u):
        if not rp_for(u).can_fetch(UA, u):
            FAIL[u] = "Abruf laut robots.txt nicht erlaubt"
            return
        try:
            raw = urllib.request.urlopen(urllib.request.Request(
                u, headers={"User-Agent": UA, "Accept-Language": "de"}), timeout=25).read(3000000)
            open(os.path.join(HDIR, hashlib.md5(u.encode()).hexdigest() + ".html"), "wb").write(raw)
            time.sleep(0.4)
        except urllib.error.HTTPError as e:
            FAIL[u] = ("Produktseite nicht erreichbar (HTTP 404)" if e.code == 404
                       else f"Abruf durch den Anbieter blockiert (HTTP {e.code})")
        except Exception:
            FAIL[u] = "Seite nicht lesbar"
    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(grab, missing))
    print(f"nachgeladen: {len(missing)} Seiten")

cnt = collections.Counter()
by_prov = collections.defaultdict(collections.Counter)
ev = {}
for a in d["items"]:
    cz, cq, csn = classify(page_text(a["u"]), a["u"])
    a["cz"], a["cq"] = cz, cq
    if csn:
        a["csn"] = True
    else:
        a.pop("csn", None)
    a.pop("en", None)
    cnt[cz] += 1
    by_prov[d["providers"][a["p"]]["n"]][cz] += 1
    ev[a["u"]] = (cz, cq)
json.dump(d, open(CJ, "w"), ensure_ascii=False, separators=(",", ":"))

# Werte in die Basisdaten zurückschreiben, damit sie erhalten bleiben
for path in EXTRA:
    if not os.path.exists(path):
        continue
    b = json.load(open(path))
    for a in b["items"]:
        if a["u"] in ev:
            a["cz"], a["cq"] = ev[a["u"]]
            a.pop("en", None)
    json.dump(b, open(path, "w"), ensure_ascii=False, separators=(",", ":"))

print("Zertifizierung:", dict(cnt))
for p, c in sorted(by_prov.items(), key=lambda x: -sum(x[1].values())):
    print(f"  z={c['z']:4d} n={c['n']:4d} k={c['k']:4d}  {p}")
