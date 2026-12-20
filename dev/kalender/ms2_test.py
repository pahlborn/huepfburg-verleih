"""Local DEV only. Same prerequisites as ablauf19_test.py."""
from pathlib import Path
import os
import sys
import tempfile
from playwright.sync_api import expect, sync_playwright
from ablauf19_test import database, server, configure
from ablauf21_test import new_context, customer


def run(engine):
    with tempfile.TemporaryDirectory() as folder, database(engine, Path(folder)) as db, \
            sync_playwright() as pw, server(db) as (url, shop):
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        ctx = new_context(browser)
        ref = customer(ctx.new_page(), shop, '2027-06-10', surface='rasen', method='reserve')
        configure(browser, url)
        page = new_context(browser, True).new_page()
        page.set_default_timeout(7000)
        page.goto(url)
        page.locator(f'.open-dates [data-open="{ref}"]').click()
        d = page.locator('dialog[open]')
        d.locator('[data-edit-reservation]').click()
        d.locator('[data-do=plan]').click()
        controls = d.locator('[data-offers] select')
        for index in range(2):
            controls.nth(index).select_option(index=1)
        for key, time in dict(pack='08:00', ready='21:00').items():
            d.locator(f'[name={key}]').fill('2027-06-10T'+time)
        expect(d.locator('[name=party]')).to_have_value('')
        d.locator('[name=reason]').fill('DEV abgestimmt')
        d.locator('[type=submit]').click()
        expect(d).to_contain_text('Zeitplan gespeichert')
        d.locator('[data-do=devBooking]').click()
        d.locator('[name=expires]').fill('2027-05-02T10:00')
        d.locator('form .primary').click()
        expect(d.locator('[name=consent]')).not_to_be_checked()
        d.locator('details summary').click()
        expect(d).to_contain_text('Kann ich auch bar bezahlen?')
        d.locator('details summary').click()
        d.locator('[name=consent]').check()
        d.locator('form .primary').click()
        expect(d).to_contain_text('Testkarte für 0,00 € eingerichtet')
        page.reload()
        expect(d.locator('[data-do=devBooking]')).to_be_visible()
        expect(d.locator('[data-do=confirm]')).to_have_count(0)
        d.locator('[data-do=devBooking]').click()
        d.locator('form .primary').click()
        expect(d).to_contain_text('Im DEV gebucht')
        page.reload()
        expect(d).to_contain_text('Gebucht')
        expect(d).to_contain_text('Uhrzeit offen')
        assert 'example.invalid' not in page.url
        print(engine, 'MS2-2B mobile OK')
        browser.close()


if __name__ == '__main__':
    run(sys.argv[1])
