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

    def compare(states):
        page.reload()
        expect(items).to_have_count(3)
        warehouse = ctx.new_page()
        for idx, (number, state) in enumerate(zip(numbers, states)):
            expect(items.nth(idx)).to_contain_text(number)
            expect(items.nth(idx)).to_contain_text(state)
            warehouse.goto(base+'/lager?from='+str(epoch('2027-06-10T08:00:00+02:00'))+'&to='+str(epoch('2027-06-10T21:00:00+02:00')))
            warehouse.reload()
            warehouse.get_by_role('button', name='Artikel anlegen', exact=True).click()
            search = warehouse.get_by_role('combobox', name='Artikel suchen')
            search.fill(number)
            search.press('ArrowDown')
            warehouse.keyboard.press('Enter')
            expect(warehouse.locator('.m04 [data-part][aria-pressed=true]')).to_contain_text(number)
            expect(warehouse.locator('.m04 .material')).to_contain_text(state)
        warehouse.close()
        print('M03 + M04', states, flush=True)

    for idx in range(3):
        expect(cycle.locator('[data-cycle-action=finishPack]')).to_have_count(0)
        change('pack', idx)
    change('correct', 0, 'pack')
    change('pack', 0)
    for n in numbers:
        expect(cycle.locator('.cycle-preview')).to_contain_text(n)
    compare(['Gepackt']*3)
    change('finishPack')
    step('handover')
    change('issue')
    change('correct', 0, 'issue')
    expect(cycle.locator('[data-cycle-action=issue]')).to_contain_text('Offenes Stück')
    change('issue')
    compare(['Beim Kunden']*3)
    step('return')
    change('return', 0)
    expect(cycle.locator('.cycle-preview')).to_contain_text('noch beim Kunden')
    expect(cycle.locator('.cycle-preview')).to_contain_text('10.06.2027')
    compare(['Rücknahme', 'Beim Kunden', 'Beim Kunden'])
    step('storage')
    expect(cycle.locator('[data-cycle-action=check]')).to_have_count(1)
    step('return')
    for idx in (1, 2):
        change('return', idx)
    step('storage')

    def inspect(idx, passed):
        item = items.nth(idx)
        for key in ('clean', 'dry', 'passed'):
            item.locator(f'[data-cycle-check={key}]').select_option('false' if key == 'passed' and not passed else 'true')
        item.locator('[data-cycle-check=reason]').fill('DEV Sichtprüfung')
        change('check', idx)

    inspect(0, False)
    expect(items.nth(0)).to_contain_text('Beanstandet')
    expect(items.nth(0).locator('[data-cycle-action=release]')).to_have_count(0)
    change('correct', 0, 'check')
    for idx in range(3):
        inspect(idx, True)
        change('release', idx)
    compare(['Freigegeben']*3)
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
