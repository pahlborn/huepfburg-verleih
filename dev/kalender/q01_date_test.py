#!/usr/bin/env python3
"""Q01-DAT-01: isolated local SQLite and synthetic online reservation only.

Run from the repository root with the customer build, ESBUILD and CHROMIUM.
Set HB_Q01_SHOTS to an existing directory to save screenshots. Use the normal
system locale: Chromium's native rendering is deliberately not the oracle.
"""
import os
from pathlib import Path
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from ablauf19_test import database, server
from r02_test import configure, request_reservation, show_reservation, response_to, post

DAY = '2027-06-10'
LATER = '2027-06-12'


def screen(page, shots, name):
    if shots:
        page.screenshot(path=str(shots / name), full_page=True, animations='disabled')


def run(browser, width, shots):
    mobile = width == 360
    with tempfile.TemporaryDirectory(prefix='hb-q01-') as folder, database('sqlite', Path(folder)) as db:
        file, env = db
        local = file, dict(env, HB_DEV_MANDATE_RESULT='valid', HB_DEV_INVITE_HOURS='24',
                           HB_DEV_CARD_UNTIL='2027-06-30')
        with server(local) as (url, shop):
            with browser.new_context(viewport={'width': width, 'height': 3400 if mobile else 1580},
                                     has_touch=mobile, locale='de-DE', timezone_id='Europe/Berlin',
                                     service_workers='block') as context:
                context.route('**/*', lambda route: route.continue_()
                              if urlsplit(route.request.url).hostname == '127.0.0.1' else route.abort())
                configure(context, url, mobile)
                ref = request_reservation(context, shop, DAY, mobile)
                page = context.new_page()
                page.goto(url + '/#day=' + DAY)
                jump = page.locator('input[type=date][data-jump]')
                shown = page.locator('input[data-german-date][aria-label="Datum wählen"]')
                expect(shown).to_be_visible()
                expect(shown).to_have_value('10.06.2027')
                expect(jump).to_have_value(DAY)
                screen(page, shots, f'kalender-10-{width}.png')
                page.locator('button[data-picker][aria-label="Kalender öffnen · Datum wählen"]').click()
                page.keyboard.press('ArrowRight')
                page.keyboard.press('ArrowRight')
                page.keyboard.press('Enter')
                expect(jump).to_have_value(LATER)
                expect(shown).to_have_value('12.06.2027')
                expect(page.get_by_text('Tagesablauf · Sa, 12.06.2027')).to_be_visible()
                shown.fill('10.06.2027')
                shown.press('Tab')
                expect(jump).to_have_value(DAY)
                expect(page.get_by_text('Tagesablauf · Do, 10.06.2027')).to_be_visible()
                shown.fill('12.06.2027')
                shown.press('Tab')
                expect(jump).to_have_value(LATER)
                expect(shown).to_have_value('12.06.2027')
                expect(page.get_by_text('Tagesablauf · Sa, 12.06.2027')).to_be_visible()
                screen(page, shots, f'kalender-12-{width}.png')
                page.reload()
                expect(jump).to_have_value(LATER)
                expect(shown).to_have_value('12.06.2027')
                dialog, _ = show_reservation(page, url, ref, mobile)
                for label in ('Packbeginn', 'Selbstabholung', 'Beginn der Feier',
                              'Rückgabe am Lager', 'Wieder einsatzbereit'):
                    expect(dialog.locator(f'input[data-german-date][aria-label="{label} Datum"]')).to_have_value('10.06.2027')
                screen(page, shots, f'reservierung-10-{width}.png')
                ready = dialog.locator('input[data-german-date][aria-label="Wieder einsatzbereit Datum"]')
                dialog.locator('button[data-picker][aria-label="Kalender öffnen · Wieder einsatzbereit Datum"]').click()
                page.keyboard.press('ArrowRight')
                page.keyboard.press('ArrowRight')
                page.keyboard.press('Enter')
                expect(dialog.locator('input[type=date][name=readyDate]')).to_have_value(LATER)
                expect(ready).to_have_value('12.06.2027')
                ready.fill('31.06.2027')
                expect(dialog.locator('input[type=date][name=readyDate]')).to_have_value('')
                assert not ready.evaluate('el => el.checkValidity()')
                ready.fill('10.06.2027')
                ready.press('Tab')
                expect(dialog.locator('input[type=date][name=readyDate]')).to_have_value(DAY)
                ready.fill('12.06.2027')
                ready.press('Tab')
                expect(dialog.locator('input[type=date][name=readyDate]')).to_have_value(LATER)
                expect(ready).to_have_value('12.06.2027')
                screen(page, shots, f'reservierung-12-{width}.png')
                response = response_to(page, url, dialog.locator('[data-r02-release]'), mobile)
                assert response.ok, response.text()
                assert post(context, url, action='devBooking', ref=ref)['invitation']['slot']['plan']['readyDate'] == LATER
                page.reload()
                expect(dialog.locator('input[type=date][name=readyDate]')).to_have_value(LATER)
                expect(ready).to_have_value('12.06.2027')
                screen(page, shots, f'reservierung-gespeichert-{width}.png')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                print(f'Q01-DAT-01 {width}px: Eingabe, ISO, Freigabe und Neuladen OK', flush=True)


if __name__ == '__main__':
    shots = Path(os.environ['HB_Q01_SHOTS']) if os.getenv('HB_Q01_SHOTS') else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--lang=de'])
        try:
            for width in (1366, 360):
                run(browser, width, shots)
        finally:
            browser.close()
