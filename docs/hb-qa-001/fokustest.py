"""Steuerung in einer temporären Kopie, keine Änderung an Quelltext oder Export."""
import pathlib, subprocess, sys, tempfile
from hashlib import sha256
src=pathlib.Path('tests/cart-ui.py').read_bytes()
assert sha256(src).hexdigest()=='b984880e96b169d86c14c96e8c84db2e71a8a57a5c0e2cf27cec9a246221e13a'
orig=src.decode()
p=subprocess.run([sys.executable,'tests/cart-ui.py'],capture_output=True,text=True)
print('W01 Original',p.returncode,p.stdout,p.stderr[-700:],flush=True)
if p.returncode and ('line 87' not in p.stderr or 'outlineWidth' not in p.stderr):
    raise RuntimeError('Abweichender Fehler')
marker='    page.goto(url)'
assert orig.count(marker)==3
with tempfile.TemporaryDirectory() as d:
    script=pathlib.Path(d)/'kopie.py'
    script.write_text(orig.replace(marker,marker+"""
    page.add_style_tag(content='aside[aria-labelledby="warenkorb"] button { transition-property: color, background-color !important }')""",1))
    for i in range(3):
        print('W02',i+1,flush=True)
        subprocess.run([sys.executable,str(script)],check=True)
