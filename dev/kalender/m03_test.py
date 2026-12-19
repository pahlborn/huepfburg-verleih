"""MS1-1B · Run after build:booking with ESBUILD and CHROMIUM (local SQLite)."""
import os
from pathlib import Path
import sqlite3
import tempfile

from playwright.sync_api import expect, sync_playwright
from ablauf19_test import NOW, act, database, process, server
from ablauf21_test import customer, new_context


def snapshot(path):
    with sqlite3.connect(f'file:{path}?mode=ro', uri=True) as db:
        return list(db.iterdump())


def verify(browser, url, ref, mobile):
    ctx = new_context(browser, mobile)
    page = ctx.new_page()
    page.goto(url)
    jump = page.locator('[data-jump]')
    expect(jump).to_have_value('2027-05-01')
    card = page.locator(f'.open-dates [data-open="{ref}"]')
    dialog = page.locator('dialog[open]')
    act(card, mobile)
    expect(dialog.locator('.m03')).to_contain_text(ref)
    expect(dialog.locator('#heading')).to_be_focused()
    expect(dialog.locator('.m03-steps button:disabled')).to_have_count(4)
    expect(dialog.locator('.m03-steps [aria-current=step]')).to_have_text('Reservierung')
    expect(dialog.locator('.m03-item')).to_have_count(3)
    for value in ('INV-bag-M', 'INV-fan-2', 'INV-M-1', 'Testweg 1', 'test@example.invalid',
                  '10.06.2027', '169,00', '100,00', 'Nicht angegeben', 'Rückgabe am Lager', 'Uhrzeit offen'):
        expect(dialog).to_contain_text(value)
    assert dialog.evaluate('d => d.scrollWidth <= d.clientWidth')
    assert 'test@example.invalid' not in page.url
    page.reload()
    expect(dialog.locator('.m03')).to_contain_text(ref)
    expect(dialog.locator('.m03-item')).to_have_count(3)
    act(dialog.locator('[data-edit-reservation]'), mobile)
    expect(dialog.locator('#heading')).to_contain_text(ref)
    expect(dialog.locator('[data-do=plan]')).to_be_visible()
    expect(dialog).not_to_contain_text('test@example.invalid')
    page.keyboard.press('Escape')
    expect(jump).to_have_value('2027-05-01')
    expect(card).to_be_focused()
    jump.fill('2027-06-10')
    tile = page.locator(f'.calendar [data-open="{ref}"]:visible').first
    act(tile, mobile)
    expect(dialog.locator('.m03')).to_contain_text(ref)
    act(dialog.locator('.m03-actions [data-close]'), mobile)
    expect(tile).to_be_focused()
    expect(jump).to_have_value('2027-06-10')
    expect(page.locator('dialog')).not_to_contain_text('test@example.invalid')
    listing = page.locator('details').filter(has_text='Alle Vorgänge dieser Woche')
    act(listing.locator('summary'), mobile)
    act(listing.locator('[data-open]'), mobile)
    expect(dialog.locator('#heading')).to_contain_text(ref)
    ctx.close()


def run():
    with tempfile.TemporaryDirectory() as folder, database('sqlite', Path(folder)) as db, \
            sync_playwright() as pw, server(db) as (url, shop):
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        ctx = new_context(browser)
        ref = customer(ctx.new_page(), shop, '2027-06-10', surface='rasen', method='reserve')
        ctx.close()
        before = snapshot(db[0])
        for mobile in (False, True):
            verify(browser, url, ref, mobile)
            print('M03 OK', 360 if mobile else 1366)
        with process(['dev/kalender/server.mjs', db[0], '0'],
                     dict(db[1], HB_DEV_NOW=NOW, LAGER_ROLE='read')) as stream:
            page = new_context(browser).new_page()
            page.goto(stream.readline().strip())
            page.locator('.open-dates [data-open]').click()
            expect(page.locator('dialog #heading')).to_contain_text(ref)
            expect(page.locator('dialog')).not_to_contain_text('test@example.invalid')
            expect(page.locator('[data-edit-reservation]')).to_have_count(0)
        assert snapshot(db[0]) == before
        print('Leser und Datenbestand OK')

        # Only the second operator changes this synthetic fixture, after the read proof.
        stale = new_context(browser).new_page()
        stale.goto(url)
        link = stale.locator('.open-dates [data-open]')
        expect(link).to_be_visible()
        other = new_context(browser)
        result = other.request.post(url + '/api/dispo', data=dict(
            action='reject', ref=ref, version=1, key='m03-change', reason='DEV-Gegenprobe'))
        assert result.ok and result.json()['ok']
        link.click()
        expect(stale.locator('dialog #heading')).to_have_text('Stand geändert')
        expect(stale.locator('dialog')).not_to_contain_text('test@example.invalid')
        stale.locator('[data-refresh-reservation]').click()
        expect(stale.locator('dialog')).to_contain_text('Abgelehnt')
        expect(stale.locator('[data-jump]')).to_have_value('2027-05-01')
        browser.close()
        print('Zwischenzeitliche Ablehnung OK')


if __name__ == '__main__':
    run()
