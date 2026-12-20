"""PI-HB-01 MS2 2B R02 · PK-08/09, TC-005/006 · local DEV only.

From the repository root, run after build:booking with ESBUILD and CHROMIUM
pointing at local binaries. Set HB_R02_SHOTS to save the real browser captures.
Use LC_ALL=de_DE.UTF-8 for the German rendering of Chromium native date inputs.
The browser may reach only loopback. Each viewport starts with fresh SQLite.
"""

import json
import os
from pathlib import Path
import re
import sqlite3
import tempfile
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from ablauf19_test import DUE, act, database, epoch, server
from ablauf21_test import customer, new_context


RENT_DAY = '2027-06-10'
NEXT_DAY = '2027-06-11'
WEEK_DAY = '2027-05-24'
INVITE_UNTIL = '2027-05-03T08:00:00.000Z'
NOTES = 'Synthetische R02-Anfrage für das Vereinsfest.'


def sqlite_view(path, sql, args=()):
    with sqlite3.connect(Path(path).as_uri() + '?mode=ro', uri=True) as db:
        return db.execute(sql, args).fetchall()


def snapshot(path):
    with sqlite3.connect(Path(path).as_uri() + '?mode=ro', uri=True) as db:
        return list(db.iterdump())


def projection(path, table, ref):
    assert table in ('dis_orders', 'business', 'local_calendar')
    [(body,)] = sqlite_view(path, f'SELECT body FROM {table} WHERE ref = ?', (ref,))
    return json.loads(body)


def post(context, url, **command):
    response = context.request.post(url + '/api/dispo', data=command)
    result = response.json()
    assert response.ok and result['ok'], (command['action'], response.status, result)
    return result


def configure(context, url, mobile):
    # Distinct point offers expose accidental reuse of the legacy exact times.
    page = context.new_page()
    page.goto(url)
    expect(page.locator('[data-jump]')).to_be_visible()
    act(page.get_by_role('button', name='Übergabezeiten'), mobile)
    dialog = page.locator('dialog[open]')
    for key, value in {'pickup': '09:30', 'back': '18:30',
                       'pickupWindows': '09:00-11:00', 'backWindows': '18:00-20:00'}.items():
        dialog.locator(f'[name={key}]').fill(value)
    act(dialog.get_by_role('button', name='Zeiten speichern'), mobile)
    expect(dialog.locator('[role=status]')).to_contain_text('Gespeichert')
    page.close()


def blocked_days(context, shop):
    response = context.request.get(shop + '/api/termine?burg=mini-zirkus')
    assert response.ok, response.text()
    return response.json()['days']


def request_reservation(context, shop, day, mobile, *, notes=''):
    page = context.new_page()
    try:
        return customer(page, shop, day, surface='rasen', mobile=mobile,
                        method='reserve', notes=notes)
    finally:
        page.close()


def show_reservation(page, url, ref, mobile):
    dialog = page.locator('dialog[open]')
    jump = page.locator('[data-jump]')
    if page.url.startswith(url + '/'):
        if dialog.count():
            page.keyboard.press('Escape')
            expect(dialog).to_have_count(0)
        if jump.input_value() != WEEK_DAY:
            jump.fill(WEEK_DAY)
    else:
        page.goto(url + '/#day=' + WEEK_DAY)
    expect(jump).to_have_value(WEEK_DAY)
    expect(page.locator("main")).not_to_have_attribute("inert", "")
    card = page.locator(f'.open-dates [data-open="{ref}"]')
    act(card, mobile)
    expect(dialog).to_contain_text(ref)
    expect(dialog.get_by_role('heading', name='Zeitplan')).to_be_visible()
    return dialog, card


def check_input(dialog):
    for value in ('Mini-Zirkus', 'Rasen', 'Selbstabholung', 'Test Beispiel',
                  'Testweg 1', '85778 Haimhausen', 'test@example.invalid', '000000000',
                  'Privat', NOTES, 'INV-M-1', 'INV-bag-M', 'INV-fan-2',
                  '169,00', '100,00', 'Miete', 'Kaution', 'Berliner Ortszeit'):
        expect(dialog).to_contain_text(value)
    for step in ('Packbeginn', 'Selbstabholung', 'Beginn der Feier',
                 'Rückgabe am Lager', 'Wieder einsatzbereit'):
        expect(dialog.get_by_text(step, exact=True).last).to_be_visible()
    fields = dialog.locator('input[type=time]')
    expect(fields).to_have_count(5)
    assert fields.evaluate_all('(inputs) => inputs.every(i => i.value === "" && !i.required)')
    assert dialog.evaluate('d => d.scrollWidth <= d.clientWidth')


def current(path, ref):
    return {table: projection(path, table, ref) for table in
            ('dis_orders', 'business', 'local_calendar')}


def check_hold(data):
    order = data['business']
    assert order['source'] == 'online' and order['model'] == 'M'
    assert order['status'] == 'held' and order['pendingPlan'] is True
    assert order['originalClock']['dueAt'] == DUE and order['slot'] is None
    assert {(item['id'], item['part'], item['held']) for item in order['items']} == {
        ('M', 'M-1', 1), ('bag', 'bag-M', 1), ('fan', 'fan-2', 1),
    }


def response_to(page, url, button, mobile, *, double=False):
    """Use actual browser input and wait for the corresponding local desk response."""
    def sent(response):
        if response.url != url + '/api/dispo' or response.request.method != 'POST':
            return False
        payload = response.request.post_data_json
        return payload['action'] not in ('read', 'calendar', 'devBooking')

    with page.expect_response(sent) as event:
        if double:
            button.dblclick()
        else:
            act(button, mobile)
    return event.value


def choose_windows(dialog):
    for key, window, text in (('pickup', '09:00-11:00', r'09:00.+11:00'),
                              ('back', '18:00-20:00', r'18:00.+20:00')):
        control = dialog.locator(f'[data-r02] select[name={key}]')
        expect(control.locator(f'option[value="{window}"]')).to_have_text(re.compile(text))
        control.select_option(window)


def capture_pair(browser, url, ref, shots):
    shots.mkdir(parents=True, exist_ok=True)
    for mobile, width, height in ((True, 360, 3400), (False, 1366, 1580)):
        with browser.new_context(viewport={'width': width, 'height': height}, has_touch=mobile,
                                 locale='de-DE', timezone_id='Europe/Berlin', service_workers='block') as context:
            context.route('**/*', lambda route: route.continue_()
                          if urlsplit(route.request.url).hostname == '127.0.0.1' else route.abort())
            page = context.new_page()
            dialog, _ = show_reservation(page, url, ref, mobile)
            check_input(dialog)
            choose_windows(dialog)
            dialog.evaluate('element => { element.scrollTop = 0 }')
            assert dialog.evaluate('element => element.scrollHeight <= element.clientHeight')
            page.screenshot(path=shots / f'r02-reservierung-{width}.png', animations='disabled')



def check_recovery(page, dialog, ref):
    page.reload()
    expect(dialog.locator('[data-r02]')).to_be_visible()
    expect(dialog).to_contain_text(ref)
    expect(page.locator('[data-jump]')).to_have_value(WEEK_DAY)
    assert parse_qs(urlsplit(page.url).fragment)['ref'] == [ref]


def check_conflict(context, page, url, dialog, path, ref, other, mobile):
    """The second online hold is forcefully observable even with every clock input blank."""
    dialog.locator('[name=readyDate]').fill(NEXT_DAY)
    expect(dialog.locator('input[name=ready]')).to_have_value('')
    unchanged = current(path, ref), current(path, other)
    response = response_to(page, url, dialog.locator('[data-r02-release]'), mobile)
    assert not response.ok and response.json()['code'] == 'CONFLICT', response.text()
    expect(dialog.locator('#feedback')).to_contain_text(re.compile(r'Konflikt|belegt|verfügbar', re.I))
    assert (current(path, ref), current(path, other)) == unchanged
    assert not post(context, url, action='devBooking', ref=ref).get('invitation')


def reject(page, url, dialog, path, ref, other, mobile):
    original = current(path, other)
    act(dialog.locator('[data-r02-reject]'), mobile)
    dialog.locator('input[name=reason]').fill('Synthetische R02-Absage')
    response = response_to(page, url, dialog.get_by_role('button', name='Ablehnen', exact=True), mobile)
    assert response.ok, response.text()
    expect(dialog).to_contain_text('Abgelehnt')
    declined = current(path, ref)
    assert all(state['status'] == 'cancelled' and state['rejected'] for state in declined.values())
    assert current(path, other) == original
    assert not post(page.context, url, action='devBooking', ref=ref).get('invitation')


def release(page, url, dialog, path, ref):
    response = response_to(page, url, dialog.locator('[data-r02-release]'), False, double=True)
    assert response.ok, response.text()
    expect(dialog).to_contain_text(re.compile('Einladung|eingeladen', re.I))
    state = post(page.context, url, action='devBooking', ref=ref)
    invitation = state['invitation']
    assert state['phase'] == 'invited' and not state['stale']
    assert invitation['ref'] == ref and invitation['id']
    assert invitation['amountCents'] == 16900 and invitation['depositCents'] == 10000
    assert invitation['expiresAt'] == epoch(INVITE_UNTIL)
    assert current(path, ref)['business']['status'] == 'held'
    entries = sqlite_view(path, "SELECT object_key, body FROM booking_objects WHERE "
                          "object_key = ? OR object_key LIKE 'dev/ms2-receipt/%'", ('dev/mandate/' + ref,))
    assert len(entries) == 2, [key for key, _ in entries]
    mandate = next(json.loads(body) for key, body in entries if key == 'dev/mandate/' + ref)
    assert mandate['invitation'] == invitation and not mandate.get('mandate') and not mandate.get('consent')
    assert not sqlite_view(path, "SELECT object_key FROM booking_objects WHERE "
                           "object_key LIKE 'dev/card/%' OR object_key LIKE 'dev/payment/%' "
                           "OR object_key LIKE ?", ('dev/mail/' + ref + '-ms2-%',))
    assert not sqlite_view(path, "SELECT seq FROM dis_log WHERE ref = ? "
                           "AND json_extract(request, '$.action') = 'confirm'", (ref,))
    assert invitation['slot']['party'] is None and invitation['slot']['partyDate'] == RENT_DAY
    check_recovery(page, dialog, ref)
    check_input(dialog)
    expect(dialog.locator('[name=pickup]')).to_have_value('09:00-11:00')
    expect(dialog.locator('[name=back]')).to_have_value('18:00-20:00')
    expect(dialog.locator('[name=packDate]')).to_have_value(RENT_DAY)
    expect(dialog.locator('[name=readyDate]')).to_have_value(RENT_DAY)
    assert post(page.context, url, action='devBooking', ref=ref)['invitation'] == invitation


def run(browser, mobile, shots):
    with tempfile.TemporaryDirectory(prefix='hb-r02-') as folder, \
            database('sqlite', Path(folder)) as db:
        path, env = db
        local = path, dict(env, HB_DEV_INVITE_UNTIL=INVITE_UNTIL)
        with server(local) as (url, shop), new_context(browser, mobile) as context:
            configure(context, url, mobile)
            ref = request_reservation(context, shop, RENT_DAY, mobile, notes=NOTES)
            other = request_reservation(context, shop, NEXT_DAY, mobile)
            check_hold(current(path, ref))
            check_hold(current(path, other))
            assert {RENT_DAY, NEXT_DAY}.issubset(blocked_days(context, shop))
            page = context.new_page()
            page_errors = []
            page.on('pageerror', lambda error: page_errors.append(str(error)))
            dialog, card = show_reservation(page, url, ref, mobile)
            check_input(dialog)
            check_recovery(page, dialog, ref)
            act(dialog.get_by_role('button', name='Zurück zu offenen Terminen'), mobile)
            expect(card).to_be_focused()
            expect(page.locator('[data-jump]')).to_have_value(WEEK_DAY)
            act(card, mobile)
            check_input(dialog)
            if shots is not None and not mobile:
                capture_pair(browser, url, ref, shots)

            choose_windows(dialog)
            expect(dialog.locator('[name=packDate]')).not_to_have_value('')
            expect(dialog.locator('[name=readyDate]')).not_to_have_value('')
            dialog.locator('[name=packDate]').fill(RENT_DAY)
            dialog.locator('[name=readyDate]').fill(RENT_DAY)
            before = snapshot(path)
            response = response_to(page, url, dialog.locator('[data-r02-preview]'), mobile)
            assert response.ok, response.text()
            expect(dialog.locator('[data-r02-result]')).to_contain_text(re.compile('Vorschau|nicht gespeichert', re.I))
            assert snapshot(path) == before
            assert not post(context, url, action='devBooking', ref=ref).get('invitation')

            check_conflict(context, page, url, dialog, path, ref, other, mobile)
            dialog, _ = show_reservation(page, url, other, mobile)
            reject(page, url, dialog, path, other, ref, mobile)
            days = blocked_days(context, shop)
            assert RENT_DAY in days and NEXT_DAY not in days

            dialog, _ = show_reservation(page, url, ref, mobile)
            choose_windows(dialog)
            dialog.locator('[name=packDate]').fill(RENT_DAY)
            dialog.locator('[name=readyDate]').fill(RENT_DAY)
            release(page, url, dialog, path, ref)
            before = snapshot(path)
            link = dialog.get_by_role('link', name='Einladung öffnen', exact=False)
            with context.expect_page() as opened:
                act(link, mobile)
            invite = opened.value
            expect(invite.locator('main')).to_contain_text(ref)
            expect(invite.locator('main')).to_contain_text('noch keine verbindliche Buchung')
            assert invite.url == shop + '/einladung/'
            assert snapshot(path) == before
            invite.close()
            assert not page_errors, page_errors
            print(f'R02 {360 if mobile else 1366}px · Onlineformular, Vorschau, Konflikt, Ablehnung, Einladung und Wiederaufnahme OK', flush=True)


if __name__ == '__main__':
    configured_shots = os.environ.get('HB_R02_SHOTS')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--lang=de'])
        for mobile in (False, True):
            run(browser, mobile, Path(configured_shots) if configured_shots else None)
        browser.close()
