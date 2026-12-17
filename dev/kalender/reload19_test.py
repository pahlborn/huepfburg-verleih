"""R1 #63. Hold the refresh after a real commit, then drop only its reply."""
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


        calls, held = [], []

        def observe(route):
            cmd = route.request.post_data_json
            calls.append(cmd)
            if cmd['action'] == 'calendar' and not held:
                held.append(route)
                return
            route.continue_()

        page.route(api, observe)
        with page.expect_request(lambda r: r.url == api and r.post_data_json['action'] == 'calendar'):
            dialog.locator('[type=submit]').evaluate('(b) => {b.click(); b.click()}')
        expect(dialog.locator('h2')).to_be_focused()
        expect(dialog.locator('h2')).to_have_text('Zeitplan gespeichert.')
        expect(dialog.locator('[role=status]')).to_contain_text('aktualisiert')
        expect(dialog).to_contain_text(ref)
        expect(dialog.locator('input, form, button:enabled')).to_have_count(0)
        page.keyboard.press('Escape')
        expect(dialog).to_be_visible()
        saved = other('read')['order']
        assert saved['version'] == 2 and not saved.get('pendingPlan')
        history = other('history')
        held[0].abort()
        expect(dialog.locator('[role=alert]').filter(has_text='gespeichert')).to_be_visible()
        expect(dialog.locator('h2')).to_have_text('Zeitplan gespeichert.')
        page.keyboard.press('Escape')
        page.keyboard.press('Escape')
        expect(dialog.locator('[data-load-saved]')).to_be_focused()
        assert [c['action'] for c in calls] == ['plan', 'calendar']
        page.keyboard.press('Enter')
        expect(dialog).to_contain_text('Stand 2')
        expect(dialog).to_contain_text(ref)
        expect(dialog.locator('h2')).to_be_focused()
        assert [c['action'] for c in calls] == ['plan', 'calendar', 'calendar']
        assert other('read')['order'] == saved and other('history') == history
        assert not errors, errors
        ctx.close()


if __name__ == '__main__':
    engine = sys.argv[1] if len(sys.argv) > 1 else 'innodb'
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp, database(engine, Path(tmp)) as db:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        probe(browser, db)
        print(engine, 'R1 saved, busy, focus, read failure and read-only recovery OK')
        browser.close()
