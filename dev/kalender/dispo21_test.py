"""HB-DEV-021 R01 · EP-03 after the EP-02 customer handoff.

Run like ablauf21_test.py on a fresh local InnoDB instance. Only the return
path of the first successful conversion is interrupted, after the commit.
"""
import os
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright
from ablauf19_test import act, database, server
from ablauf21_test import customer, new_context, snapshot, S2
from plan19_test import host


def probe(browser, db):
    ctx = new_context(browser, mobile=True)
    keyboard = new_context(browser)
    errors = []
    for context in (ctx, keyboard):
        context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
    day = '2027-06-10'
    wish = dict(start='09:00', party='11:30', end='19:00')
    page = ctx.new_page()
    dialog = page.locator('dialog[open]')
    second = keyboard.new_page()
    other = second.locator('dialog[open]')

    def tap(selector):
        act(dialog.locator(selector), True)

    def press(selector):
        act(other.locator(selector), False)

    def size(panel):
        assert panel.evaluate('d => d.scrollWidth <= d.clientWidth')

    def enduser(**options):
        with ctx.new_page() as shopper:
            return customer(shopper, shop, day, mobile=True, wish=wish, **options)

    with server(db) as (origin, shop):
        api = origin + '/api/dispo'

        def submit(action, ref, **fields):
            response = ctx.request.post(api, data=dict(action=action, ref=ref, **fields))
            assert response.ok and response.json()['ok'], (action, response.text()[:300])
            return response.json()

        first = enduser(extras=(S2,), notes='DEV <b>Hinweis</b>')
        refused = enduser(surface='halle')
        original = submit('inquiry', first)['inquiry']
        page.goto(origin + '/#day=' + day)
        act(page.locator('[data-inquiries]'), True)
        row = f'[data-inquiry="{first}"]'
        tap(row)
        expect(dialog).to_contain_text('DEV <b>Hinweis</b>')
        expect(dialog.locator('h2')).to_be_focused()
        size(dialog)
        tap('[data-inquiry-back]')
        expect(dialog.locator(row)).to_be_focused()
        tap(row)
        page.reload()
        expect(dialog.locator('[data-assess]')).to_be_visible()
        tap('[data-assess]')
        tap('[data-cancel]')
        expect(dialog.locator('[data-assess]')).to_be_focused()
        tap('[data-assess]')
        size(dialog)
        dialog.locator('[name=site]').fill('DEV-Fläche')
        dialog.locator('[name=alternative]').select_option('fixed')
        for field, t in dict(pack='08:00', ready='21:00', **wish).items():
            dialog.locator(f'[name={field}]').fill(day + 'T' + t)
        dialog.locator('[name=reason]').fill('DEV-Nachweis und Zeiten abgestimmt')
        tap('[data-convert]')
        expect(dialog.locator('[name=agreed]')).to_be_focused()
        tap('[name=agreed]')
        dialog.locator('[name=alternative]').select_option('other')
        expect(dialog.locator('[name=agreed]')).not_to_be_checked()
        dialog.locator('[name=alternative]').select_option('fixed')
        tap('[name=agreed]')
        dialog.locator('[name=site]').fill('DEV-Fläche 2')
        expect(dialog.locator('[name=agreed]')).not_to_be_checked()
        tap('[name=agreed]')
        tap('[data-convert]')
        expect(dialog.locator('[name=verified]')).to_be_focused()
        tap('[name=verified]')
        tap('[data-preview]')
        expect(dialog.locator('[data-result]')).to_contain_text('Noch nicht gespeichert')
        assert submit('inquiry', first)['inquiry'] == original
        # The preview holds no inventory. The other customer can still reserve.
        competitor = enduser(surface='rasen', method='reserve')
        before = snapshot(db)
        tap('[data-convert]')
        expect(dialog.locator('#feedback')).to_contain_text('Anfrage bleibt offen')
        expect(dialog.locator('#feedback')).to_be_focused()
        assert submit('inquiry', first)['inquiry'] == original
        assert snapshot(db) == before
        print('D21-01 · S2 consent, proof, preview, competing hold, conflict and rollback OK')

        with host(db, 'read') as readonly:
            second.goto(readonly + '/#inquiry=' + first)
            expect(other).to_contain_text('Keine Vormerkung')
            expect(other.locator('[data-assess],[data-decline]')).to_have_count(0)
            assert all(v not in other.inner_text() for v in ('Beispiel', 'example.invalid', 'Hinweis', 'Testweg'))
            read = keyboard.request.post(readonly + '/api/dispo', data=dict(
                action='declineInquiry', ref=first, version=1, key='denied', reason='DEV', reasonCode='other'))
            assert read.json()['code'] == 'DENIED'
            assert snapshot(db) == before
        second.goto(origin + '/#inquiry=' + first)
        press('[data-decline]')
        other.locator('[name=reasonCode]').select_option('other')
        other.locator('[name=reason]').fill('Veralteter Versuch')
        submit('reject', competitor, version=1, key='release-B', reason='DEV Freigabe')
        attempts = []

        def interrupt(route):
            cmd = route.request.post_data_json
            if cmd.get('action') == 'convertInquiry' and not cmd.get('preview'):
                attempts.append(cmd)
                if len(attempts) == 1:
                    committed = route.fetch()
                    assert committed.ok and committed.json()['inquiry']['status'] == 'converted'
                    return route.abort()
            return route.continue_()

        page.route(api, interrupt)
        tap('[data-convert]')
        expect(dialog.locator('[data-retry]')).to_be_visible()
        saved = snapshot(db)
        converted = submit('inquiry', first)['inquiry']
        assert converted['status'] == 'converted' and converted['version'] == 2
        order_ref = converted['orderRef']
        order = submit('read', order_ref)['order']
        assert order['inquiryRef'] == first and order['source'] == 'inquiry'
        assert order['status'] == 'held' and order['safety']['verified'] and order['dueAt']
        assert {line['id']: line['held'] for line in order['lines']} == dict(
            M=1, bag=1, fan=1, mat=5, vest=2, wind=1)
        assert not any(key.startswith('dev/payment/') for key in saved['objects'])
        page.reload()
        tap('[data-retry]')
        expect(dialog).to_contain_text('Vorgemerkt')
        expect(dialog).to_contain_text(order_ref)
        expect(dialog).to_contain_text('Entscheiden bis')
        assert len(attempts) == 2 and attempts[0] == attempts[1]
        press('[data-decline-save]')
        expect(other).to_contain_text('Stand prüfen')
        press('[data-refresh]')
        expect(other).to_contain_text(order_ref)
        expect(other.locator('[data-assess],[data-decline]')).to_have_count(0)
        assert snapshot(db) == saved
        tap('[data-original]')
        expect(dialog).to_contain_text('In Vormerkung übernommen')
        tap('[data-order]')
        expect(dialog.locator('[data-do=confirm]')).to_be_visible()
        print('D21-02 · read-only, S2 alternative, release, single hold, lost reply and stale decision OK')

    with host(db, 'owner') as restarted:
        second.goto(restarted + '/#inquiry=' + refused)
        press('[data-decline]')
        press('[data-cancel]')
        expect(other.locator('[data-decline]')).to_be_focused()
        press('[data-decline]')
        press('[data-decline-save]')
        expect(other.locator('[name=reasonCode]')).to_be_focused()
        other.locator('[name=reasonCode]').select_option('equipment')
        other.locator('[name=reason]').fill('DEV-interne Begründung')
        press('[data-decline-save]')
        expect(other).to_contain_text('Anfrage abgelehnt')
        expect(other).to_contain_text('Ausrüstung fehlt')
        size(other)
        press('[data-inquiry-back]')
        press('[data-inquiry-stats]')
        stats = other.locator('.inquiry-stats')
        for value in ('Mini-Zirkus', 'Halle', 'Hartfläche', 'Ausrüstung fehlt', 'Geprüfte Festpunkte'):
            expect(stats).to_contain_text(value)
        assert all(v not in stats.inner_text() for v in (refused, first, 'DEV', 'Beispiel'))
        press('[data-inquiry-back]')
        expect(other.locator('[data-inquiry-stats]')).to_be_focused()
        second.keyboard.press('Escape')
        expect(second.locator('[data-inquiries]')).to_be_focused()
        final = snapshot(db)
        for table in saved.keys() - {'objects'}:
            assert final[table] == saved[table], table
        print('D21-03 · restart, decline, keyboard focus and aggregate without contacts OK')
    assert not errors, errors
    ctx.close()
    keyboard.close()


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder, database('innodb', Path(folder)) as db:
        chromium = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        probe(chromium, db)
        chromium.close()
