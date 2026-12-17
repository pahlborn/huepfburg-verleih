"""#63 • Terminabstimmung über D01 nach build:booking. Optionales Argument innodb wie bei ablauf19_test.py."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright, expect
from ablauf19_test import database, process, NODE, NOW


@contextmanager
def host(db, role):
    path, env = db
    options = dict(env, LAGER_ROLE=role, HB_DEV_NOW=NOW, HB_DEV_CUSTOMER='0')
    with process(['dev/kalender/server.mjs', path, '0'], options) as stream:
        url = stream.readline().strip()
        assert url.startswith('http://127.0.0.1:')
        yield url


def probe(browser, width, db):
    touch = width == 360
    page = browser.new_page(viewport={'width': width, 'height': 845}, has_touch=touch,
                            is_mobile=touch, timezone_id='America/Chicago')
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    # sample() only supplies a valid customer payload. No appointment is passed to the desk.
    make = """import {sample} from './dev/disposition/online.mjs'
    import {slot} from './dev/disposition/examples.mjs'
    const p = await sample('P', {...slot,delivery:process.argv[1]==='360'})
    p.wish = {start:'09:00',party:'11:00',end:'17:00'}
    console.log(JSON.stringify(p))
    """
    payload = json.loads(subprocess.check_output([NODE, '--input-type=module', '-e', make, str(width)]))
    dialog = page.locator('dialog[open]')

    def press(selector):
        el = dialog.locator(selector)
        if touch:
            el.tap()
        else:
            el.focus()
            page.keyboard.press('Enter')

    def field(name):
        return dialog.locator(f'[name={name}]')

    def fill(name, time):
        field(name).fill('2027-06-10T' + time)

    def current():
        return page.request.post(url + '/api/dispo', data={'action': 'read', 'ref': ref}).json()['order']

    with host(db, 'owner') as url:
        start = page.request.post(url + '/api/dispo', data={'action': 'online', 'payload': payload}).json()
        assert start['ok'], start
        order = start['order']
        ref = order['ref']
        assert order['slot'] is None and order['wish']['start'] == '09:00'
        dest = '/#day=2027-06-10&ref=' + ref
        page.goto(url + dest)
        expect(dialog.locator('[data-do=plan]')).to_be_visible()
        expect(dialog.locator('[data-do=confirm]')).to_have_count(0)
        press('[data-do=plan]')
        expect(dialog.get_by_role('heading', level=2)).to_have_text('Termin abstimmen')
        assert dialog.evaluate('d=>d.scrollWidth<=d.clientWidth')
        times = dict(pack='08:00', start='09:00', party='11:00', end='17:00', ready='21:00')
        for name, time in times.items():
            expect(field(name)).to_have_value('')
            fill(name, time)
        field('reason').fill('Telefonische Vereinbarung')
        if touch:
            expect(dialog.locator('[data-window]')).to_contain_text('19:00')
        field('pack').fill('2027-10-31T02:30')
        press('[data-preview]')
        expect(dialog.locator('#feedback')).to_contain_text('Berliner')
        fill('pack', '08:00')
        press('[data-preview]')
        expect(dialog.locator('[data-result]')).to_contain_text('Noch nicht gespeichert')
        assert current() == order
        fill('ready', '21:30')
        expect(dialog.locator('[data-result]')).to_be_empty()
        fill('start', '13:00')
        fill('party', '15:00')
        press('[type=submit]')
        expect(field('agreed')).to_be_focused()
        assert current() == order
        field('agreed').check()
        field('weekend').check()
        field('by').fill('DEV')
        press('[data-preview]')
        expect(dialog.locator('[data-result]')).to_contain_text('Noch nicht gespeichert')
        fill('ready', '22:00')
        expect(field('agreed')).not_to_be_checked()
        expect(field('weekend')).not_to_be_checked()
        field('agreed').check()
        assert current() == order
        press('[type=submit]')
        expect(dialog.locator('[data-do=confirm]')).to_be_visible()
        planned = current()
        assert planned['status'] == 'held' and planned['version'] == 2 and planned['dueAt'] == order['dueAt']
        assert planned['slot']['delivery'] == touch and planned['slot']['collection'] == touch
        assert planned['wish'] == order['wish']
        press('[data-do=plan]')
        expect(field('start')).to_have_value('2027-06-10T13:00')
        press('[data-cancel]')
        expect(dialog.locator('[data-do=plan]')).to_be_focused()
        assert current() == planned
    with host(db, 'read') as url:
        page.goto(url + dest)
        expect(dialog).to_contain_text('13:00')
        expect(dialog.locator('[data-do=plan]')).to_have_count(0)
        assert current() == planned
    assert not errors, errors
    page.close()
    print(width, '· preview, consent reset, cancel, DST, read-only restart OK')


if __name__ == '__main__':
    engine = sys.argv[1] if len(sys.argv) > 1 else 'sqlite'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        for width in [1366, 360]:
            with tempfile.TemporaryDirectory() as tmp, database(engine, Path(tmp)) as db:
                probe(browser, width, db)
        browser.close()
