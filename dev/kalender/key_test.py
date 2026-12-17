"""HB-DEV-021 R1 · S21-01. Run after the joint build like ablauf21_test.py.

Only the customer browser's UUID generator is pinned to force a key collision.
All HTTP responses come from the two local services backed by isolated InnoDB.
"""
from datetime import datetime
import os
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright

from ablauf19_test import NOW, act, database, server
from ablauf21_test import customer, new_context, snapshot


DAY = '2027-06-03'
KEY_HINT = 'Zu diesem Vorgang liegen bereits andere Angaben vor.'


def prepare(page, shop, inquiry):
    """Reach the review screen before the competing request, without submitting."""
    page.clock.set_fixed_time(datetime.fromisoformat(NOW))
    page.goto(f'{shop}/huepfburgen/mini-zirkus/?datum={DAY}#buchung')
    for field, value in dict(firstName='Test', lastName='Beispiel', deliveryStreet='Testweg 1',
                             deliveryCity='Haimhausen', addressPostal='85778',
                             email='test@example.invalid', phone='000000000').items():
        page.locator('#field-' + field).fill(value)
    page.locator('[name=timeSlot]').select_option('vormittag')
    page.locator('[name=surface]').select_option('halle' if inquiry else 'rasen')
    if inquiry:
        page.locator('[name=notes]').fill('Geänderte Angabe')
    else:
        page.locator('[value=safety-set-1]').uncheck()
    for field in ('termsAccepted', 'privacyAccepted'):
        act(page.locator('#field-' + field), inquiry)
    button = page.locator('aside button[type=submit]')
    act(button, inquiry)
    expect(button).to_have_text('Unverbindlich anfragen' if inquiry else 'Reservierung anfragen')
    return button


def check_conflict(response, code):
    body = response.json()
    assert response.status == 409 and body.get('code') == code, (response.status, body)
    assert 'checkout' not in body and 'reference' not in body
    assert (KEY_HINT in body['message']) == (code == 'KEY'), body
    return body['message']


def probe(browser, db):
    errors = []
    mobile = new_context(browser, mobile=True)
    desktop = new_context(browser)
    for context in (mobile, desktop):
        context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))

    with server(db) as (_, shop):
        endpoint = shop + '/api/bestellen'
        original = mobile.new_page()
        with original.expect_response(endpoint) as response:
            ref = customer(original, shop, DAY, surface='halle', mobile=True)
        first = response.value.request.post_data_json
        receipt = response.value.json()
        assert receipt['reference'] == ref
        saved = snapshot(db)

        # Unchanged browser replay must show the original receipt without further effects.
        repeat = mobile.new_page()
        repeat.add_init_script(f'crypto.randomUUID = () => "{first["key"]}"')
        assert customer(repeat, shop, DAY, surface='halle', mobile=True) == ref
        assert snapshot(db) == saved

        edited = mobile.new_page()
        submit = prepare(edited, shop, True)
        edited.evaluate('key => { crypto.randomUUID = () => key }', first['key'])
        requests = []
        edited.on('request', lambda r: requests.append(r.url) if '/api/' in r.url else None)
        with edited.expect_response(endpoint) as conflict:
            submit.tap()
        changed = conflict.value.request.post_data_json
        assert changed == dict(first, values=dict(first['values'], notes='Geänderte Angabe'))
        message = check_conflict(conflict.value, 'KEY')
        alert = edited.get_by_role('alert').filter(has_text=KEY_HINT)
        expect(alert).to_be_visible()
        expect(edited.locator('aside')).to_contain_text(message)
        expect(submit).to_be_disabled()
        expect(edited.locator('[name=notes]')).to_be_disabled()
        expect(edited.locator('#bestaetigt')).to_have_count(0)
        expect(edited.get_by_text('Denselben Vorgang erneut aufrufen')).to_have_count(0)
        assert snapshot(db) == saved

        # A second customer can take this day. The pending browser must now see
        # a real availability conflict and reload the calendar, not a key warning.
        stale = desktop.new_page()
        reserve = prepare(stale, shop, False)
        winner = desktop.new_page()
        with winner.expect_response(endpoint) as payment:
            booked = customer(winner, shop, DAY, surface='rasen', method='direct')
        direct = payment.value.request.post_data_json
        held = snapshot(db)
        assert booked != ref and 'dev/payment/' + booked in held['objects']
        with stale.expect_response('**/api/termine?*') as calendar, stale.expect_response(endpoint) as failure:
            reserve.press('Enter')
        pending = failure.value.request.post_data_json
        assert len({first['key'], direct['key'], pending['key']}) == 3
        occupied = check_conflict(failure.value, 'availability')
        assert DAY in calendar.value.json()['days']
        expect(stale.get_by_role('alert').filter(has_text=occupied)).to_be_visible()
        expect(stale.get_by_text(KEY_HINT, exact=False)).to_have_count(0)
        expect(stale.locator('[name=notes]')).to_be_enabled()
        assert requests == [endpoint], requests
        assert snapshot(db) == held
        print('S21-01 · same receipt, changed notes → KEY, intervening checkout → availability OK')

    # Repeat at the customer adapter after restarting the service.
    with server(db) as (_, shop):
        def post(data):
            return desktop.request.post(shop + '/api/bestellen', data=data)

        for data, reference in [(first, ref), (direct, booked)]:
            replay = post(data)
            assert replay.status == 200 and replay.json()['reference'] == reference
            check_conflict(post(dict(data, values=dict(data['values'], notes='Andere Angabe'))), 'KEY')
        check_conflict(post(dict(direct, key=first['key'])), 'KEY')
        check_conflict(post(dict(first, key=direct['key'])), 'KEY')
        check_conflict(post(pending), 'availability')
        assert snapshot(db) == held
        assert not errors, errors
        print('S21-01 · restart, adapter, route changes and unchanged SQL OK')
    desktop.close()
    mobile.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp, database('innodb', Path(tmp)) as db, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        probe(browser, db)
        browser.close()
