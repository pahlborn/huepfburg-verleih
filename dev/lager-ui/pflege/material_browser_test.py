"""Synthetic local UI check; use actual Desk.stock from an isolated synthetic database."""
import json, os, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[3]
with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
    html=Path(work)/'pflege.html'
    subprocess.run(['node',str(root/'dev/lager-ui/pflege/build.mjs'),str(html)],check=True)
    server=subprocess.Popen(['node',str(root/'dev/lager-ui/pflege/start.mjs'),'beispiel','0',str(html)],cwd=work,stdout=subprocess.PIPE,text=True,env=dict(os.environ,LAGER_ROLE='owner'))
    try:
        server.stdout.readline(); url=server.stdout.readline().strip()
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        page=browser.new_page(viewport={'width':360,'height':780},has_touch=True)
        errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))
        fixture=Path(work)/'stock.json'
        subprocess.run(['node',str(root/'dev/lager-ui/pflege/material_fixture.mjs'),str(Path(work)/'fixture.sqlite'),str(fixture)],check=True)
        data=json.loads(fixture.read_text())
        def route(r):
            if json.loads(r.request.post_data).get('action')=='read':
                r.fulfill(status=200, json=data)
            else:
                r.continue_()
        page.route('**/api/lager',route)
        page.goto(url)
        page.get_by_role('button',name='Artikel anlegen',exact=True).click()
        search=page.get_by_role('combobox',name='Artikel suchen'); search.fill('INV-M-1'); search.press('ArrowDown'); page.keyboard.press('Enter')
        expect(page.locator('.m04 .material')).to_contain_text('Beim Kunden')
        expect(page.locator('.m04 .material')).to_contain_text('Ausgegeben')
        page.locator('.m04 .material summary').click()
        expect(page.locator('.m04 .material')).to_contain_text('Testperson')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print('360px Materialkarte, Verlauf, kein horizontaler Überlauf: bestanden')
        page.reload()
        page.get_by_role('button',name='Artikel anlegen',exact=True).click()
        search=page.get_by_role('combobox',name='Artikel suchen'); search.fill('bag-P'); search.press('ArrowDown'); page.keyboard.press('Enter')
        expect(page.locator('.m04 .material')).to_contain_text('Im Lager')
        expect(page.locator('.m04 .material')).to_contain_text('Aufenthaltsort')
        expect(page.locator('.m04 .material')).to_contain_text('Lager')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print('Ungebundenes Stück: Lager und Im Lager sichtbar')
        print('Browserfehler:',errors)
        assert not errors
        browser.close()
    finally:
        server.terminate(); server.wait(timeout=6)
