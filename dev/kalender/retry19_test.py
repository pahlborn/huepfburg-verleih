"""S19-01. Run after the combined booking build, like ablauf19_test.py.
A second operator confirms a saved plan while the first operator lacks its reply.
"""
import os
from pathlib import Path
import sys
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from ablauf19_test import DUE, customer, database, server


def probe(browser, db):
    with server(db) as (origin, shop):
        ctx = browser.new_context(viewport={'width': 360, 'height': 850}, has_touch=True,
                                  timezone_id='Europe/Berlin', service_workers='block')
        ctx.set_default_timeout(10000)
        ctx.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).hostname == '127.0.0.1' else r.abort())
        day = '2027-06-10'
        wish = dict(start='09:00', party='11:00', end='17:00')
        shopper = ctx.new_page()
        ref = customer(shopper, shop, day, 'clown-standard', False, wish)
        shopper.close()
        page = ctx.new_page()
        dialog = page.locator('dialog[open]')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        api = origin + '/api/dispo'

        def other(action, **fields):
            response = ctx.request.post(api, data=dict(action=action, ref=ref, **fields))
            assert response.ok and response.json()['ok'], (action, response.status)
            return response.json()

        first = other('read')['order']
        assert first['pendingPlan'] and first['version'] == 1 and first['dueAt'] == DUE
        page.goto(origin + '/#day=' + day + '&ref=' + ref)
        expect(dialog).to_contain_text('Termin offen')
        expect(dialog.locator('[data-do=confirm]')).to_have_count(0)
        dialog.locator('[data-do=plan]').tap()
        for field, time in dict(pack='08:00', ready='21:00', **wish).items():
            dialog.locator(f'[name={field}]').fill(day + 'T' + time)
        dialog.locator('[name=reason]').fill('DEV Termin')
        dialog.locator('[data-preview]').tap()
        expect(dialog.locator('[data-result]')).to_contain_text('Noch nicht gespeichert')
        assert other('read')['order'] == first

        attempts = []

        def interrupt(route):
            cmd = route.request.post_data_json
            if cmd.get('action') == 'plan' and not cmd.get('preview'):
                attempts.append(cmd)
                if len(attempts) == 1:
                    # Forward exactly once. Only the return path is interrupted.
                    response = route.fetch()
                    assert response.ok and response.json()['order']['version'] == 2
                    return route.abort()
                if len(attempts) in (2, 3):
                    code = 'STORAGE' if len(attempts) == 2 else 'BUSY'
                    return route.fulfill(status=503, json=dict(ok=False, code=code))
            return route.continue_()

        page.route(api, interrupt)
        dialog.locator('[type=submit]').tap()
        expect(dialog).to_contain_text('Speicherung ungewiss')
        planned = other('read')['order']
        assert planned['version'] == 2 and planned['status'] == 'held'
        assert planned['dueAt'] == DUE and planned['wish'] == first['wish']
        booked = other('confirm', version=2, key='second-operator')['order']
        assert booked['version'] == 3 and booked['status'] == 'booked'
        history = other('history')['history']
        page.reload()
        expect(dialog).to_contain_text('Speicherung ungewiss')
        for count in (2, 3):
            with page.expect_response(lambda r: r.url == api and r.status == 503):
                dialog.locator('[data-retry]').tap()
            expect(dialog.locator('h2')).to_have_text('Abgleich fehlgeschlagen')
            expect(dialog.locator('[data-retry]')).to_be_enabled()
            expect(dialog.locator('[data-close]')).to_be_disabled()
            page.reload()
            expect(dialog).to_contain_text('Speicherung ungewiss')
            assert len(attempts) == count and attempts[-1] == attempts[0]
        dialog.locator('[data-retry]').tap()
        expect(dialog).to_contain_text('Gebucht')
        expect(dialog).to_contain_text('Stand 3')
        expect(dialog.locator('[data-do=confirm]')).to_have_count(0)
        assert len(attempts) == 4 and all(cmd == attempts[0] for cmd in attempts)
        assert other('read')['order'] == booked
        assert other('history')['history'] == history
        for area in (dialog, page.locator('main')):
            assert 'noch nicht bestätigt' not in area.inner_text(), area.inner_text()[:250]
        assert not errors, errors
        ctx.close()


if __name__ == '__main__':
    engine = sys.argv[1] if len(sys.argv) > 1 else 'sqlite'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        with tempfile.TemporaryDirectory() as tmp, database(engine, Path(tmp)) as db:
            probe(browser, db)
        print(engine, 'S19-01 · dropped response, concurrent confirmation, reload and reconciliation OK')
        browser.close()
