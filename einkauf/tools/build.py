"""Erzeugt ausschließlich die sechs Planungsseiten in einem neuen Verzeichnis."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    "einkauf-eu.html": ("castles.html", {"__DATA__": "castles.json"}),
    "zubehoer-eu.html": ("accessories.html", {"__DATA__": "accessories.json"}),
    "merkliste.html": ("merkliste.html", {"__DATA_B__": "castles.json", "__DATA_Z__": "accessories.json"}),
    "korb.html": ("basket.html", {"__DATA_B__": "castles.json", "__DATA_Z__": "accessories.json"}),
    "vergleich.html": ("vergleich.html", {"__DATA_M__": "markt.json"}),
    "wettbewerb.html": ("wettbewerb.html", {}),
}
HEAD = """<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
"""


def data(name):
    raw = (ROOT / 'data' / name).read_text(encoding="utf-8")
    obj = json.loads(raw)
    if name == "markt.json":
        # Die frühere Kundenvorschau bleibt abgeschaltet. Nur die Links entfernen.
        for item in obj["burgen"]:
            if item["a"] == "wir" and (item.get("u") or "").startswith(
                "https://pahlborn.github.io/huepfburg-verleih/huepfburgen/"
            ):
                item["u"] = None
        raw = json.dumps(obj, ensure_ascii=False, indent=1)
    return raw.replace("</", "<\\/")


def render(template, sources):
    html = (ROOT / "templates" / template).read_text(encoding="utf-8")
    for marker, name in sources.items():
        if html.count(marker) != 1:
            raise ValueError(f"{template}: Platzhalter {marker} fehlt oder ist doppelt")
        html = html.replace(marker, data(name))
    if sources:
        style, body = html.split("</style>", 1)
        html = HEAD + style + "</style>\n</head>\n<body>\n" + body + "\n</body>\n</html>\n"
    if any(x in html for x in ("claude.ai/code/artifact/", "kalendercodes.html",
                               "github.io/huepfburg-verleih/", "__DATA", "/_next/")):
        raise ValueError(f"{template}: unerwarteter Verweis")
    return html


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ziel", type=Path, help="noch nicht vorhandener Ordner")
    out = parser.parse_args().ziel
    pages = {name: render(*spec) for name, spec in PAGES.items()}
    out.mkdir()  # Nie in einen bestehenden Baum schreiben, auch nicht bei einem Symlink.
    for name, content in pages.items():
        (out / name).write_text(content, encoding="utf-8")
    print("Erzeugt:", ", ".join(pages))
