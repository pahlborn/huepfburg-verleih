"""PI-HB-01 MS2 2B R02 · PK-11/13/25/26 · local customer booking path.

From the repository root, run after build:booking with ESBUILD and CHROMIUM
as for r02_test.py and HB_DEV_PACKAGE / HB_MARIADB_BASE (or HB_MYSQL_BASE)
for InnoDB. Arguments select one engine and one local simulator case.
Without arguments, test valid mandates on both engines and cancellation on SQLite.
"""

import argparse
import os
import re
from pathlib import Path
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import Error as BrowserError, expect, sync_playwright

from ablauf19_test import act, database, epoch, server
from ablauf21_test import new_context
from r02_test import RENT_DAY, choose_windows, configure, post, request_reservation
from r02_test import response_to, show_reservation


CASES = (('sqlite', 'valid'), ('innodb', 'valid'), ('sqlite', 'cancelled'))


def operator_state(context, url, ref):
    phase = post(context, url, action='devBooking', ref=ref)['phase']
    week = post(context, url, action='calendar', **{
        'from': epoch('2027-06-07T00:00:00+02:00'),
        'to': epoch('2027-06-14T00:00:00+02:00'),
    })
    assert len(week['orders']) == 1, 'Expected exactly one calendar entry for the isolated case'
    [order] = week['orders']
    assert order['ref'] == ref
    return phase, order['status'], order['version']


def check_invitation(customer_page, shop, ref):
    main = customer_page.locator('main')
    expect(main.get_by_role('heading', name='Ihre Einladung für Mini-Zirkus')).to_be_visible()
    expect(main).to_contain_text(ref)
    expect(main).to_contain_text('10.06.2027')
    expect(main).to_contain_text('169,00')
    expect(main).to_contain_text('100,00')
    assert customer_page.url == shop + '/einladung/'


def check_result(page, result):
    main = page.locator('main')
    confirmation = main.get_by_role('heading', name=re.compile(r'^Buchung bestätigt(?: · DEV)?$'))
    if result == 'valid':
        expect(confirmation).to_be_visible()
        expect(main).to_contain_text('Die Miete ist offen')
        return
    message = {'open': 'Einrichtung offen', 'cancelled': 'Einrichtung abgebrochen',
               'invalid': 'Testmandat ungültig'}[result]
    expect(main).to_contain_text(message)
    expect(main).to_contain_text('Keine verbindliche Buchung')
    expect(confirmation).to_have_count(0)
    if result == 'open':
        expect(main.locator('[data-complete]')).to_be_enabled()


def run(browser, engine, result):
    mobile = engine == 'sqlite'
    follow_up = result == 'm01'
    if follow_up:
        result = 'valid'
    with tempfile.TemporaryDirectory(prefix='hb-r02-customer-') as folder, \
            database(engine, Path(folder)) as db:
        local = db[0], dict(db[1],
                            HB_DEV_MANDATE_RESULT=result,
                            HB_DEV_CARD_UNTIL='2027-05-31' if follow_up else '2027-06-30',
                            HB_DEV_REPLACEMENT_UNTIL='2027-07-31')
        with server(local) as (url, shop), new_context(browser, mobile) as context:
            configure(context, url, mobile)
            ref = request_reservation(context, shop, RENT_DAY, mobile)
            operator = context.new_page()
            dialog, _ = show_reservation(operator, url, ref, mobile)
            choose_windows(dialog)
            dialog.locator('[name=packDate]').fill(RENT_DAY)
            dialog.locator('[name=readyDate]').fill(RENT_DAY)
            response = response_to(operator, url, dialog.locator('[data-r02-release]'), mobile)
            assert response.ok, (response.status, response.text())
            link = dialog.get_by_role('link', name='Einladung öffnen', exact=False)
            expect(link).to_be_visible()
            invited_phase, invited_status, invited_version = operator_state(context, url, ref)
            assert (invited_phase, invited_status) == ('invited', 'held')

            invite_url = link.get_attribute('href')
            assert invite_url and urlsplit(invite_url)._replace(fragment='').geturl() == shop + '/einladung/'
            with context.expect_page() as opened:
                act(link, mobile)
            customer_page = opened.value
            check_invitation(customer_page, shop, ref)
            expect(customer_page.get_by_role('heading', name='Testmandat · 0,00 €')).to_be_visible()
            consent = customer_page.locator('[name=consent]')
            setup = customer_page.locator('[data-setup]')
            expect(consent).not_to_be_checked()
            expect(setup).to_be_disabled()
            assert operator_state(context, url, ref) == ('invited', 'held', invited_version)
            act(consent, mobile)
            act(setup, mobile)
            expect(customer_page.locator('[data-complete]')).to_be_visible()
            assert operator_state(context, url, ref) == ('open', 'held', invited_version)
            step = 'cancel' if result == 'cancelled' else 'complete'

            def completed(reply):
                return (reply.url == shop + '/api/einladung' and reply.request.method == 'POST'
                        and reply.request.post_data_json.get('step') == step)

            with customer_page.expect_response(completed) as finished:
                act(customer_page.locator(f'[data-{step}]'), mobile)
            assert finished.value.ok, ('simulator response', finished.value.status)
            check_result(customer_page, result)

            persisted = operator_state(context, url, ref)
            if result == 'valid':
                assert persisted == ('booked', 'booked', invited_version + 1), persisted
            else:
                assert persisted == (result, 'held', invited_version), persisted
            customer_page.close()
            customer_page = context.new_page()
            try:
                customer_page.goto(invite_url)
            except BrowserError:
                raise AssertionError('The same invitation could not be reopened') from None
            check_invitation(customer_page, shop, ref)
            check_result(customer_page, result)
            assert operator_state(context, url, ref) == persisted
            if follow_up:
                expect(customer_page.locator('main')).to_contain_text('vor der Übergabe ab')
                act(customer_page.locator('[data-replace]'), mobile)
                expect(customer_page.locator('[data-replace]')).to_have_count(0)
                check_result(customer_page, 'valid')
                assert operator_state(context, url, ref) == persisted
            print(f'R02 customer · {engine} · {result} · {persisted[0]} / {persisted[1]} · OK', flush=True)


        if follow_up:
            for outcome, status in [('error', 'error'), ('open', 'pending'), ('invalid', 'invalid'), ('valid', 'invalid')]:
                restart = db[0], dict(local[1], HB_DEV_REVIEW_RESULT=outcome)
                with server(restart, '2027-05-11T09:00:00+02:00') as (url,), new_context(browser, mobile) as ctx:
                    assert operator_state(ctx, url, ref) == persisted
                    info = post(ctx, url, action='devBooking', ref=ref)
                    assert len(info['mail']) == 5 and info['review30']['status'] == status
                    order = post(ctx, url, action='read', ref=ref)['order']
                    assert bool(order.get('reviewTask')) == (status == 'invalid')
            assert info['review30']['attempts'] == 3
            print(f'{engine} · M01/M02 · Karte gewechselt, drei Prüfversuche, eine Aufgabe, fünf Belege · OK')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', choices=('sqlite', 'innodb'), nargs='?')
    parser.add_argument('result', choices=('valid', 'open', 'invalid', 'cancelled', 'm01'), nargs='?', default='valid')
    args = parser.parse_args()
    cases = ((args.engine, args.result),) if args.engine else CASES
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--lang=de'])
        for engine, result in cases:
            run(browser, engine, result)
        browser.close()
