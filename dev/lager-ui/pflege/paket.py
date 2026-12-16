"""Build the portable DEV folder from a clean joint tree. No databases or dependencies."""
from pathlib import Path
import subprocess, sys, tempfile, zipfile

root = Path(__file__).resolve().parents[3]
parts = {'lager':'catalog current-bom data engine berlin',
         'lager-journal':'journal adapter inspection service server',
         'lager-ui':'fixtures shared pflege/start'}
with tempfile.TemporaryDirectory() as work, zipfile.ZipFile(sys.argv[1],'x',zipfile.ZIP_DEFLATED) as out:
    html = Path(work)/'pflege.html'
    subprocess.run(['node',root/'dev/lager-ui/pflege/build.mjs',html],check=True)
    out.write(html,html.name)
    for folder,names in parts.items():
        for name in names.split():
            path = f'dev/{folder}/{name}.mjs'
            out.write(root/path,path)
    guide='docs/ep-03/hb-dev-013/handbuch.md'
    out.write(root/guide,guide)
    for picture in sorted((root/guide).parent.joinpath('r1').glob('*.webp')):
        out.write(picture, picture.relative_to(root))
    out.writestr('start.mjs',"import './dev/lager-ui/pflege/start.mjs'\n")
    for mode in ('beispiel','leer'):
        out.writestr(mode+'.cmd',f'@echo off\r\ncd /d "%~dp0"\r\nnode start.mjs {mode}\r\npause\r\n')
    out.writestr('Anleitung.txt',"""Lagerverwaltung Ahlborn | HB-DEV-013 R1 | Lokale Entwicklungsversion für erfundene Daten

1. ZIP vollständig entpacken. Node.js 24 oder 26 wird benötigt.
2. Unter Windows beispiel.cmd oder leer.cmd öffnen. Alternativ im entpackten
   Ordner im Terminal node start.mjs beispiel oder node start.mjs leer ausführen.
3. Sobald die Adresse erscheint, http://127.0.0.1:8787/ im Browser öffnen.
   Das Terminal offen lassen. Die HTML-Datei braucht den lokalen Dienst.
4. Zum Beenden im Terminal Strg+C drücken. Zum Wechseln den anderen Start wählen
   und die Seite neu laden. Die beiden SQLite-Dateien bleiben getrennt erhalten.
   Für einen Neustart mit eigenen Änderungen denselben Ordner verwenden.

Das Handbuch liegt in docs/ep-03/hb-dev-013/handbuch.md.
Vorher- und Nachherbilder liegen im benachbarten Ordner r1.
Kein Betriebssystemdienst, kein Versand, keine Reservierung.
""".replace('\n','\r\n'))
    if len(sys.argv)>2:
        out.writestr('Pruefstand.txt','\n'.join(sys.argv[2:])+'\n')
