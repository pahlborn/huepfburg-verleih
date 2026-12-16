"""R1-A / K03. Check live details and inspection history across a service restart."""
import os
import subprocess
import sys
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright
from fach_test import START, UI

CASES = (
    ('bulk', 'days', 30, '10.07.2027'),
    ('single', 'months', 6, '10.12.2027'),
)


@contextmanager
def service(work, pw):
    with subprocess.Popen(['node', START, 'leer', '0', Path(sys.argv[1]).resolve()],
                          cwd=work, stdout=subprocess.PIPE, text=True,
                          env={**os.environ, 'LAGER_ROLE': 'owner'}) as process:
        browser = None
        try:
            process.stdout.readline()
            url = process.stdout.readline().strip()
            assert url.startswith('http://127.0.0.1:')
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
            page = browser.new_page(locale='de-DE', timezone_id='Europe/Berlin', has_touch=True)
            page.set_default_timeout(12000)
            page.goto(url)
            page.locator('[data-action=new]').wait_for()
            print('R1-A', process.pid, browser.version)
            yield UI(page)
        finally:
            process.terminate()
            process.wait(timeout=10)
            if browser is not None:
                browser.close()


def period(ui, day):
    if not ui.loc('.dates').evaluate('e=>e.open'):
        ui.loc('.dates summary').tap()
    for key, suffix in [('from', 'T08:00'), ('to', 'T20:00'), ('asOf', '')]:
        ui.loc('#period [name='+key+']').fill('2027-06-'+day+suffix)
    return ui.submit('#period')


def check(ui, day, failures):
    data = period(ui, day)
    for mode, _, _, due in CASES:
        for change in ('10', '11'):
            ident = mode+change
            key = next(a['id'] for a in data['catalog']['articles'] if a['number'] == ident)
            ui.row(key).tap()
            current = ui.loc('section.panel').filter(has_text='Lagerplätze und Zustand').inner_text()
            history = ui.loc('section.panel').filter(has_text='Fälligkeit laut Prüfung').inner_text()
            assert 'Bestanden' in history and due in history, history
            part, = data['scenario']['stock'][key]
            if day < change:
                assert 'Geprüft' in current and due in current and part['due'], current
            else:
                assert 'Prüffrei' in current, current
                if 'Fälligkeit' in current or part.get('due') or part.get('reminders'):
                    failures.append((ident, day, current.splitlines()[-1], part.get('due')))
            ui.action('back')


def run():
    failures = []
    with TemporaryDirectory() as work, sync_playwright() as pw:
        for initial in (True, False):
            with service(work, pw) as ui:
                if initial:
                    for mode, interval, duration, due in CASES:
                        for change in ('10', '11'):
                            ident = mode+change
                            ui.save('new', name='Prüfartikel '+ident, number=ident, mode=mode,
                                    policy='rule', interval=interval, duration=duration)
                            extra = dict(inventory='INV-'+ident) if mode == 'single' else {}
                            ui.save('move', reason='Einkauf', **extra)
                            ui.save('inspection')
                            assert due in ui.text()
                            ui.save('edit', date='2027-06-'+change, policy='free')
                            ui.action('back')
                for day in ('10', '11', '10'):
                    check(ui, day, failures)
    assert not failures, failures
    print('K03 R1-A · Menge und Einzelstück, gleicher und späterer Regelwechsel, Verlauf und Neustart OK')


if __name__ == '__main__':
    run()
