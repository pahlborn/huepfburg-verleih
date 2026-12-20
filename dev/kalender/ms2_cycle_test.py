"""M03 in Chromium against a real local #72 server. No stub data or service mutations outside its temporary DB.

HB_MS2_SERVICE_ROOT optionally selects a separate checkout for the server and M04.
The M03 page is always served by this checkout. Prerequisites as in ablauf19_test.py.
"""
from contextlib import chdir
from pathlib import Path
import os
import sys
import tempfile
from playwright.sync_api import expect, sync_playwright
from ablauf19_test import database, server, epoch
from ablauf21_test import new_context, customer


def exercise(ctx, base, ref, html):
    page = ctx.new_page()
    page.route(base+'/', lambda route: route.fulfill(response=html))
    page.on('pageerror', lambda e: print('Page error', e))
    page.goto(base+'/#day=2027-06-10')
    page.locator(f'.calendar [data-open="{ref}"]:visible').first.click()
    dialog = page.locator('dialog[open]')
    cycle = dialog.locator('.cycle')
    items = cycle.locator('.cycle-item')
    expect(items).to_have_count(3)

    def read():
        return ctx.request.post(base+'/api/dispo', data=dict(action='read', ref=ref)).json()['order']

    def step(name):
        cycle.locator(f'[data-cycle-step-button={name}]').click()
        expect(cycle).to_have_attribute('data-cycle-step', name)

    def change(action, index=None, correction=None):
        target = cycle if index is None else items.nth(index)
        current = cycle.get_attribute('data-cycle-step')
        if correction:
            expect(target.locator('[data-cycle-correction]')).to_have_attribute('data-cycle-correction', correction)
            target.locator('[data-cycle-correction-reason]').fill('DEV Korrektur')
            target.locator('[data-cycle-confirm]').check()
        with page.expect_response(lambda r: r.url.endswith('/api/dispo') and
                                  r.request.post_data_json['action'] == action) as result:
            target.locator(f'[data-cycle-action={action}]').click()
        assert result.value.ok, (action, result.value.text()[:200])
        order = result.value.json()['order']
        expect(cycle).to_contain_text('Stand '+str(order['version']))
        expect(cycle).to_have_attribute('data-cycle-step', current)
        assert read()['version'] == order['version']
        assert dialog.evaluate('d => d.scrollWidth <= d.clientWidth')

    numbers = [line['inventory'] for line in read()['lines']]
    assert sorted(numbers) == ['INV-M-1', 'INV-bag-M', 'INV-fan-2']

    def compare(stage, expected_step, states):
        order = read()
        page.reload()
        expect(items).to_have_count(3)
        expect(cycle).to_have_attribute('data-cycle-step', expected_step)
        expect(cycle.locator(f'[data-cycle-step-button={expected_step}]')).to_have_attribute('aria-current', 'step')
        if expected_step != 'pack':
            expect(cycle.get_by_text('Früherer Packstand:', exact=False)).to_have_count(0)
            expect(cycle.locator('[data-cycle-action=pack], [data-cycle-action=finishPack], [data-cycle-print=pickup]')).to_have_count(0)
        warehouse = ctx.new_page()
        warehouse.goto(base+'/lager?from='+str(epoch('2027-06-10T08:00:00+02:00'))+'&to='+str(epoch('2027-06-10T21:00:00+02:00')))
        for idx, (number, (location, state)) in enumerate(zip(numbers, states, strict=True)):
            item = items.nth(idx)
            expect(item.get_by_text(f'Inventarnummer: {number}', exact=True)).to_be_visible()
            expect(item.get_by_text(f'Aufenthalt: {location} · Zustand: {state}', exact=True)).to_be_visible()
            warehouse.reload()
            warehouse.get_by_role('button', name='Artikel anlegen', exact=True).click()
            search = warehouse.get_by_role('combobox', name='Artikel suchen')
            search.fill(number)
            if expected_step == 'pack' and idx == 0:
                results = warehouse.get_by_role('listbox', name='Artikelauswahl')
                expect(search).to_be_focused()
                expect(results.get_by_role('option')).to_have_count(1)
                search.press('ArrowDown')
                expect(results.get_by_role('option')).to_be_focused()
                warehouse.keyboard.press('Tab')
                expect(warehouse.get_by_role('button', name='Neuer Artikel', exact=True)).to_be_focused()
                expect(results).to_be_hidden()
                expect(search).to_have_attribute('aria-expanded', 'false')
                warehouse.keyboard.press('Shift+Tab')
                expect(search).to_be_focused()
                print('M04 Tastatur: Tab schließt die Artikelauswahl', flush=True)
            search.press('ArrowDown')
            warehouse.keyboard.press('Enter')
            expect(warehouse.locator('.m04 [data-part][aria-pressed=true]')).to_contain_text(number)
            material = warehouse.locator('.m04 .material')
            for label, value in [('Aufenthaltsort', location), ('Materialstatus', state)]:
                field = material.locator('dl div').filter(has=warehouse.get_by_text(label, exact=True))
                expect(field.locator('dd')).to_have_text(value)
        warehouse.close()
        assert read() == order, f'{stage}: Reload verändert den gespeicherten Stand'
        print(f'{stage} V{order["version"]}: {expected_step}, M03 + M04 {states}', flush=True)

    for idx in range(3):
        expect(cycle.locator('[data-cycle-action=finishPack]')).to_have_count(0)
        change('pack', idx)
    change('correct', 0, 'pack')
    change('pack', 0)
    expect(cycle.locator('.cycle-preview')).to_have_count(0)
    compare('Stücke gepackt, Packabschluss offen', 'pack', [('Lager', 'Gepackt')]*3)
    change('finishPack')
    for n in numbers:
        expect(cycle.locator('.cycle-preview')).to_contain_text(n)
    compare('Packabschluss', 'handover', [('Lager', 'Packliste abgeschlossen')]*3)
    change('issue')
    change('correct', 0, 'issue')
    expect(cycle.locator('[data-cycle-action=issue]')).to_contain_text('Offenes Stück')
    change('issue')
    step('pack')
    expect(cycle.get_by_text('Früherer Packstand: gepackt', exact=True)).to_have_count(3)
    compare('Ausgabe, zuletzt manuell Packliste geöffnet', 'return', [('Beim Kunden', 'Ausgegeben')]*3)
    change('return', 0)
    expect(cycle.locator('.cycle-preview')).to_contain_text('noch beim Kunden')
    expect(cycle.locator('.cycle-preview')).to_contain_text('10.06.2027')
    pending = ('Rücknahme', 'Zurückgegeben – Kontrolle offen')
    with_customer = ('Beim Kunden', 'Ausgegeben')
    compare('Teilrücknahme', 'return', [pending, with_customer, with_customer])
    expect(cycle.locator('[data-cycle-action=return]')).to_have_count(2)
    step('storage')
    expect(cycle.locator('[data-cycle-action=check]')).to_have_count(1)
    step('return')
    for idx in (1, 2):
        change('return', idx)
    compare('Vollständige Rücknahme, Kontrolle offen', 'storage', [pending]*3)

    def inspect(idx, passed):
        item = items.nth(idx)
        for key in ('clean', 'dry', 'passed'):
            item.locator(f'[data-cycle-check={key}]').select_option('false' if key == 'passed' and not passed else 'true')
        item.locator('[data-cycle-check=reason]').fill('DEV Sichtprüfung')
        change('check', idx)

    inspect(0, False)
    compare('Beanstandung', 'storage', [('Rücknahme', 'Beanstandet – gesperrt'), pending, pending])
    expect(items.nth(0).locator('[data-cycle-action=release]')).to_have_count(0)
    change('correct', 0, 'check')
    for idx in range(3):
        inspect(idx, True)
    compare('Vollständige Kontrolle, Freigabe offen', 'storage', [('Rücknahme', 'Geprüft')]*3)
    for idx in range(3):
        change('release', idx)
    compare('Vollständige Freigabe', 'storage', [('Lager', 'Freigegeben')]*3)
    assert all(l['cleared'] == 1 for l in read()['lines'])


def run(engine):
    root = Path(os.environ.get('HB_MS2_SERVICE_ROOT', '.')).resolve()
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        ctx = new_context(browser, True)
        with database('sqlite', Path(folder)) as ui, server(ui) as (app, _):
            html = ctx.request.get(app+'/')
        with chdir(root), tempfile.TemporaryDirectory() as store, database(engine, Path(store)) as db:
            with server(db) as (base, shop):
                ref = customer(new_context(browser).new_page(), shop, '2027-06-10', surface='rasen', method='reserve')
                slot = {key: epoch('2027-06-10T'+hour+':00+02:00') for key, hour in
                        dict(pack='08:00', start='09:00', party='10:00', end='19:00', ready='21:00').items()}
                for version, (action, fields) in enumerate([
                    ('plan', dict(slot=dict(slot, delivery=False), reason='DEV abgestimmt')), ('confirm', {})
                ], 1):
                    response = ctx.request.post(base+'/api/dispo', data=dict(ref=ref, version=version, action=action,
                                                                             key='fixture-'+action, **fields))
                    assert response.ok and response.json()['order']['version'] == version+1, response.text()[:200]
            with server(db, '2027-06-10T09:00:00+02:00') as (base,):
                exercise(ctx, base, ref, html)
        browser.close()


if __name__ == '__main__':
    run(sys.argv[1])
