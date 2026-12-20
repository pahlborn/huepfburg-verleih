"""E2E-02: browser, real local customer and material APIs. DEV mandate only."""
from pathlib import Path
import os
import sys
import tempfile
from playwright.sync_api import expect, sync_playwright
from ablauf19_test import database, server, epoch
from ablauf21_test import new_context, customer, S1

DAY = '2027-06-10'


def instant(hm):
    return epoch(f'{DAY}T{hm}:00+02:00')


def reserve(ctx, db):
    with server(db) as (base, shop):
        ref = customer(ctx.new_page(), shop, DAY, slug='partyburg', surface='rasen',
                       extras=(S1,), delivery=True, method='reserve')

        def send(action, version, **fields):
            response = ctx.request.post(base+'/api/dispo', data=dict(
                ref=ref, action=action, version=version, key='ui-'+action, **fields))
            assert response.ok, (action, response.text()[:220])
            return response.json()

        # The R02 customer invitation editor supports only the base pickup.
        slot = {key: instant(hm) for key, hm in dict(
            pack='08:00', start='09:00', party='14:30', end='17:00', ready='21:00').items()}
        send('plan', 1, slot=dict(slot, delivery=True, collection=True), reason='DEV abgestimmt')
        invite = send('devInvite', 2, expiresAt=epoch('2027-05-03T08:00:00+00:00'))['invitation']
        assert invite['amountCents'] == 32600
        send('devConsent', 2, invitationId=invite['id'], accepted=True,
             **{k: invite[k] for k in ('text', 'amountCents', 'depositCents')})
        send('devAccept', 2, invitationId=invite['id'])
        return ref


def exercise(ctx, db, ref):
    def open_cycle(hm):
        page = ctx.new_page()
        page.goto(base+'/#day='+DAY)
        page.locator(f'.calendar [data-open="{ref}"]:visible').first.click()
        cycle = page.locator('dialog[open] .cycle')
        expect(cycle).to_contain_text('Partyburg · Lieferung mit Aufbau')
        expect(cycle.locator('.cycle-item')).to_have_count(6)
        assert cycle.evaluate('e=>e.scrollWidth<=e.clientWidth')
        print(hm, cycle.locator('.m03-title').inner_text(), flush=True)
        return page, cycle

    def change(action, item=None):
        target = cycle if item is None else item
        with page.expect_response(lambda r: r.url.endswith('/api/dispo') and
                                  r.request.post_data_json['action'] == action) as event:
            target.locator(f'[data-cycle-action={action}]').click()
        assert event.value.ok, event.value.text()[:230]
        order = event.value.json()['order']
        assert order['ref'] == ref
        expect(cycle).to_contain_text('Stand '+str(order['version']))
        return order

    with server(db, DAY+'T08:00:00+02:00') as (base,):
        page, cycle = open_cycle('08:00')
        for item in cycle.locator('.cycle-item').all():
            change('pack', item)
        expect(cycle.locator('.cycle-preview')).to_have_count(0)
        change('finishPack')
        expect(cycle.locator('.cycle-preview')).to_contain_text('6 × Fallschutzmatte')
        page.reload()
        expect(cycle.locator('[data-cycle-action=issue]')).to_have_count(0)
        page.close()
    with server(db, DAY+'T09:00:00+02:00') as (base,):
        page, cycle = open_cycle('09:00')
        expect(cycle.locator('[data-cycle-action=issue]')).to_have_text('Lieferung und Aufbau bestätigen')
        assert sum(l['issued'] for l in change('issue')['lines']) == 12
        page.close()
    with server(db, DAY+'T17:00:00+02:00') as (base,):
        page, cycle = open_cycle('17:00')
        items = cycle.locator('.cycle-item')
        mat = items.filter(has_text='Fallschutzmatte')
        qty = mat.locator('[data-cycle-qty=return]')
        qty.fill('7')
        mat.locator('[data-cycle-action=return]').click()
        expect(qty).to_be_focused()
        qty.fill('2')
        change('return', mat)
        page.reload()
        expect(mat).to_contain_text('2 zurück · 4 beim Kunden')
        expect(qty).to_have_value('4')
        preview = cycle.locator('.cycle-preview')
        expect(preview).to_contain_text('2 × Fallschutzmatte')
        expect(preview).not_to_contain_text('Gebläse')
        wh = ctx.new_page()
        wh.goto(base+'/lager')
        wh.locator('[data-id="mat"]:visible').first.click()
        expect(wh.locator('.material')).to_contain_text('4 beim Kunden · 2 zur Prüfung')
        wh.close()
        for item in items.all():
            change('return', item)
        page.reload()
        expect(cycle).to_have_attribute('data-cycle-step', 'storage')
        for item in items.all():
            for field in ('clean', 'dry', 'passed'):
                item.locator(f'[data-cycle-check={field}]').select_option('true')
            item.locator('[data-cycle-check=reason]').fill('DEV sauber, trocken und geprüft')
            change('check', item)
            order = change('release', item)
        assert all(l['held'] == l['cleared'] for l in order['lines'])
        page.reload()
        expect(cycle).to_contain_text('Wieder eingelagert')
        print('P7 OK: 12 Stück, 6 Positionen, gleicher Auftrag', flush=True)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as td, database(sys.argv[1], Path(td)) as db, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        ctx = new_context(browser, mobile=sys.argv[1] == 'sqlite')
        exercise(ctx, db, reserve(ctx, db))
        browser.close()
