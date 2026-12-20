"""Q01-KAL-01 · actual customer and operator calendars on local DEV servers."""
import os
import tempfile
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from ablauf19_test import NOW, database, server, epoch
from r02_test import post

DAY = '2027-06-10'


def check(context, url, shop, bound):
    page = context.new_page()
    page.clock.set_fixed_time(datetime.fromisoformat(NOW))
    page.goto(f'{url}/#day={DAY}')
    expect(page.locator('.calendar')).to_be_visible()
    for model in ('M', 'C'):
        plus = page.locator(f'.calendar [data-new="{model}"][data-date="{DAY}"]')
        expect(plus).to_have_count(0 if bound and model == 'C' else 1)
    if bound:
        expect(page.locator('.calendar tr').filter(has_text='Clown Standard')).to_contain_text('Gebläse gebunden')
    page.close()
    for slug in ('clown-standard', 'mini-zirkus'):
        # The detail panel can fetch other models in the background.
        page = context.new_page()
        page.clock.set_fixed_time(datetime.fromisoformat(NOW))
        blocked = bound and slug == 'clown-standard'
        with page.expect_response(f'{shop}/api/termine?burg={slug}') as response:
            page.goto(f'{shop}/huepfburgen/{slug}/?datum={DAY}&bis={DAY}#buchung')
        assert response.value.ok
        assert (DAY in response.value.json()['days']) == blocked
        page.locator('[data-date-field=Von]').click()
        status = 'nicht buchbar, Details anzeigen' if blocked else 'als Wunschtermin auswählen'
        button = page.get_by_role('button', name='Donnerstag, 10. Juni 2027, ' + status, exact=True)
        expect(button).to_be_visible()
        button.click()
        if blocked:
            expect(page.get_by_text('Clown Standard ist für diesen Termin nicht verfügbar.')).to_be_visible()
        else:
            expect(page.locator('[data-date-field=Von]')).to_contain_text('10.06.2027')
        page.close()


def run(browser, engine):
    with tempfile.TemporaryDirectory(prefix='q01-calendar-') as folder, database(engine, Path(folder)) as db:
        with server(db) as (url, shop), browser.new_context(locale='de-DE', timezone_id='Europe/Berlin',
                                                          service_workers='block') as context:
            context.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).hostname == '127.0.0.1' else r.abort())
            check(context, url, shop, False)
            slot = {key: epoch(f'{DAY}T{hour:02}:00:00+02:00') for key, hour in
                    dict(pack=8, start=9, party=10, end=19, ready=21).items()}
            held = post(context, url, action='reserve', key='hold', ref='P', model='P', kit=True,
                        slot=dict(slot, delivery=False), surface='rasen')['order']
            booked = post(context, url, action='confirm', key='confirm', ref='P', version=held['version'])['order']
            assert booked['fan'] == 'fan-1'
            check(context, url, shop, True)
            post(context, url, action='cancel', key='cancel', ref='P', version=booked['version'], reason='DEV Prüfung')
            check(context, url, shop, False)
            print(engine, 'Q01-KAL-01 · Clown und Mini vor, während und nach Bindung OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        try:
            for engine in ('sqlite', 'innodb'):
                run(browser, engine)
        finally:
            browser.close()
