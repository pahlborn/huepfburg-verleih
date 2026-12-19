"""MS1-1A. Use the local build and a fresh synthetic SQLite file."""
from contextlib import contextmanager
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect


@contextmanager
def serve(folder):
    app = subprocess.Popen(['node', Path(__file__).resolve().with_name('start.mjs'),
                            'leer', '0', Path(sys.argv[1]).resolve()],
                           cwd=folder, env=dict(os.environ, LAGER_ROLE='owner'),
                           stdout=subprocess.PIPE, text=True)
    try:
        assert 'DEV' in app.stdout.readline()
        url = app.stdout.readline().strip()
        assert url.startswith('http://127.0.0.1:')
        yield url
    finally:
        app.terminate()
        app.wait(timeout=6)


def new(page, url):
    page.goto(url)
    page.get_by_role('button', name='Artikel anlegen', exact=True).click()
    expect(page.locator('.m04 h1')).to_be_focused()


def field(page, key):
    return page.locator('.m04 [name="'+key+'"]')


def save(page):
    page.locator('.m04 [type=submit]').click()


def find(page, key):
    search = page.get_by_role('combobox', name='Artikel suchen')
    search.fill(key)
    search.press('ArrowDown')
    page.keyboard.press('Enter')
    expect(field(page, 'number')).to_have_value('SKU-'+key)


def fits(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p = browser.new_page(viewport={'width': 360, 'height': 780}, has_touch=True)
    p.set_default_timeout(5000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    path = Path(work)/'lager-leer.sqlite'
    with serve(work) as url:
        for role in ['M', 'bag', 'fan']:
            new(p, url)
            fits(p)
            field(p, 'name').fill('DEV '+role)
            field(p, 'number').fill('SKU-'+role)
            field(p, 'bookingRole').select_option(role)
            field(p, 'site').fill('Halle')
            save(p)
            expect(field(p, 'place')).to_be_focused()
            field(p, 'place').fill('Fach '+role)
            field(p, 'qty').fill('1')
            field(p, 'inventory').fill('INV-'+role)
            if role != 'M':
                save(p)
                expect(field(p, 'fit')).to_be_focused()
                field(p, 'fit').check()
            if role == 'fan':
                def lost_response(route):
                    assert route.fetch().json()['status'] == 'saved'
                    route.abort()
                p.route('**/api/lager', lost_response, times=1)
                save(p)
                expect(p.locator('.m04 [role=alert]')).to_contain_text('unbestätigt')
            save(p)
            expect(p.locator('.m04 [role=status]')).to_contain_text('gespeichert')
            fits(p)
        with sqlite3.connect(path) as db:
            ids = db.execute('SELECT article,part,inventory FROM lag_stock ORDER BY part').fetchall()
            assert len(ids) == 3
            assert db.execute('SELECT count(*) FROM lag_movement').fetchone() == (3,)
    with serve(work) as url:
        for role in ['M', 'bag', 'fan']:
            new(p, url)
            find(p, role)
            expect(field(p, 'inventory')).to_have_value('INV-'+role)
            p.get_by_role('button', name='Bisherige Maske', exact=True).click()
            expect(p.locator('main')).to_contain_text('INV-'+role)
            if role != 'M':
                expect(p.locator('main')).to_contain_text('Mini-Zirkus')
            fits(p)
        p.set_viewport_size({'width': 1280, 'height': 800})
        new(p, url)
        find(p, 'fan')
        fits(p)
        # Abort before commit, change stock concurrently, replay the identical request.
        second = browser.new_page()
        new(second, url)
        find(second, 'fan')
        field(p, 'name').fill('Veraltete Bezeichnung')
        p.route('**/api/lager', lambda route: route.abort(), times=1)
        save(p)
        expect(p.locator('.m04 [role=alert]')).to_contain_text('unbestätigt')
        field(second, 'name').fill('Aktuelle Bezeichnung')
        save(second)
        expect(second.locator('.m04 [role=status]')).to_contain_text('gespeichert')
        save(p)
        expect(p.locator('.m04 [role=alert]')).to_contain_text('inzwischen geändert')
        expect(p.locator('[data-cancel]')).to_be_enabled()
        with sqlite3.connect(path) as db:
            assert db.execute('SELECT article,part,inventory FROM lag_stock ORDER BY part').fetchall() == ids
            assert db.execute('SELECT count(*) FROM lag_movement').fetchone() == (3,)
            assert db.execute("SELECT label FROM lag_master WHERE number_id='SKU-fan'").fetchone() == ('Aktuelle Bezeichnung',)
    assert not errors, errors
    browser.close()
    print('MS1-1A · Bestand, Fokus, Passung, Neustart, Verbindungsabbruch und Parallelzugriff OK')
