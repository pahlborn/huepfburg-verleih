"""Local read-only browser regression. Requires Python Playwright, Node and Chromium."""
import os
from pathlib import Path
import subprocess
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
server = subprocess.Popen(['node', 'dev/lager/serve.mjs', '0'], cwd=root,
                          stdout=subprocess.PIPE, text=True)
try:
    url = server.stdout.readline().strip()
    assert url.startswith('http://127.0.0.1:')
    with urlopen(url + 'lib/booking-time.mjs') as module:
        assert module.headers.get_content_type() == 'text/javascript'
        assert module.read() == (root / 'lib/booking-time.mjs').read_bytes()
    for path, method in [('serve.mjs', 'GET'), ('package.json', 'GET'), ('', 'POST'),
                         ('lib/', 'GET'), ('lib/booking-validation.ts', 'GET'),
                         ('lib/booking-time.mjs', 'POST'), ('lib/booking-time.mjs?x', 'GET')]:
        try:
            urlopen(Request(url + path, method=method))
            raise AssertionError(path)
        except HTTPError as error:
            assert error.code == 404
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for width in (360, 1366):
            page = browser.new_page(viewport={'width': width, 'height': 850}, timezone_id='UTC')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda req: errors.append(req.url) if not req.url.startswith(url) else None)
            page.goto(url)
            picker = page.locator('#case')
            result = page.locator('#result')
            expect(result).to_contain_text('11:00')
            expect(result).to_contain_text('M, P')
            options = picker.locator('option').evaluate_all('(options) => options.map(o=>o.value)')
            assert len(options) >= 19
            for key in options:
                picker.select_option(key)
                expect(result.locator('h2')).to_contain_text(key+' ·')
                expect(result.locator('table').first).to_be_visible()
                result.locator('summary').first.click()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width,key)
            picker.select_option('LAG-04-R1')
            castle = result.locator('[data-article="M"]')
            expect(castle).to_contain_text('Durchgehend verfügbar · kein Exemplar · Beteiligte Vorgänge A, B')
            expect(castle.locator('[data-label="Frei"]')).to_have_text(['1', '1'])
            expect(castle.locator('[data-label="Zuteilbar"]')).to_have_text(['0', '0'])
            expect(castle.locator('[data-label="Fehlt"]')).to_have_text(['1', '1'])
            page.locator('#end').fill('2027-06-10T14:00')
            expect(castle).to_contain_text('Durchgehend verfügbar · M-02')
            picker.select_option('LAG-04-R1-F')
            expect(castle).to_contain_text('Durchgehend verfügbar · M-02')
            expect(castle.locator('[data-label="Zuteilbar"]')).to_have_text(['1', '1'])
            picker.select_option('LAG-04-R1-U')
            expect(castle).to_contain_text('Zuordnung ungeklärt')
            expect(castle.locator('[data-label="Zuteilbar"]')).to_have_text(['offen', 'offen'])
            picker.select_option('R7')
            expect(result).to_contain_text('Spätestens bestellen am 10.06.2027 · 10:00')
            page.locator('#end').fill('2027-06-10T15:00')
            expect(result).not_to_contain_text('Erster Engpass')
            page.locator('#start').fill('2027-06-10T15:00')
            expect(page.get_by_role('alert')).to_be_visible()
            page.get_by_role('button',name='Zurücksetzen').click()
            expect(result).to_contain_text('Erster Engpass')
            picker.select_option('A04')
            expect(result).to_contain_text('Eigenlösung')
            assert not page.locator('[data-article=mat]').count()
            picker.select_option('A04-S2')
            expect(result).to_contain_text('Bedarf ungeklärt')
            picker.select_option('LAG-06')
            result.locator('summary').first.click()
            expect(result).to_contain_text('11.06.2027')
            page.locator('#day').fill('2027-06-12')
            expect(result).to_contain_text('Überfällig')
            assert not errors, errors
            print(width, len(options), 'OK')
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
