#!/usr/bin/env python3
"""HB-QA-001 R01 · MS2 I01 browser smoke, E2E-01 and E2E-02, DEV only.

From the repository root, build the customer site and use the local dependencies
and optional MariaDB settings of ablauf19_test.py. Run with sqlite or innodb.
Each invocation uses one fresh local database, synthetic records, two loopback
origins and a simulated mandate. Browser requests outside loopback are blocked.
"""

import argparse
from contextlib import contextmanager, ExitStack
from datetime import datetime, timedelta
import os
from pathlib import Path
import subprocess
import tempfile
import traceback

from playwright.sync_api import expect, sync_playwright

from ablauf19_test import NODE, NOW, act, database, process, server
from ablauf21_test import new_context
from r02_test import post
from r03_test import (CASES, MODELS, ZONE, calendar, complete, configure, date_label,
                      request_reservation, safe_error, state)


CASES = CASES[:2]
COUNTERS = ('issued', 'returned', 'checked', 'cleared')
OWNED = {'M': 1, 'P': 1, 'bag': 3, 'fan': 2, 'mat': 12, 'vest': 6, 'wind': 3}


def timestamp(ms):
    return datetime.fromtimestamp(ms / 1000, tz=ZONE).isoformat()


@contextmanager
def followup_site(db, now):
    file, env = db
    options = dict(env, HB_DEV_CUSTOMER='1', LAGER_ROLE='owner', HB_DEV_NOW=now)
    with process(['dev/kalender/server.mjs', file, '0'], options) as stream:
        urls = tuple(stream.readline().strip() for _ in range(2))
        assert len(set(urls)) == 2 and all(u.startswith('http://127.0.0.1:') for u in urls), urls
        yield urls


def availability(context, shop, case):
    slug = MODELS[case.model][0]
    result = context.request.get(f'{shop}/api/termine?burg={slug}')
    assert result.ok, result.status
    data = result.json()
    assert data['mode'] == 'test'
    return data


def read_order(context, base, ref):
    return post(context, base, action='read', ref=ref)['order']


def mandate_record(result):
    return {key: result[key] for key in ('phase', 'invitation', 'mail', 'stale', 'conditions')}


def warehouse(context, base, scenario=None):
    result = context.request.post(base + '/api/lager', data={'action': 'read', 'scenario': scenario or {}})
    assert result.ok, result.text()[:250]
    return result.json()


def verify_stock(context, base, order, initial, quantities, movements, locations, scenario=None):
    assert order['ref'] == initial['ref'] and order['status'] == 'booked'
    assert order['slot'] == initial['slot']
    assert [(l['positionId'], l['held']) for l in order['lines']] == [
        (l['positionId'], l['held']) for l in initial['lines']]
    snapshot = warehouse(context, base, scenario)
    for article in {l['id'] for l in initial['lines']}:
        assert snapshot['summary'][article]['total'] == OWNED[article], article
    for line in order['lines']:
        issued, returned, checked, cleared = quantities(line)
        assert tuple(line[k] for k in COUNTERS) == (issued, returned, checked, cleared), line['part']
        [actual] = [row for row in snapshot['material'] if row['part'] == line['part']]
        assert [row for row in snapshot['locations'] if row['part'] == line['part']] == [
            row for row in locations if row['part'] == line['part']], line['part']
        if line['mode'] == 'bulk':
            [balance] = [row for row in actual['balances'] if row['ref'] == order['ref']]
            assert (balance['outside'], balance['inspection'], balance['release'], balance['cleared']) == (
                issued - returned, returned - checked, checked - cleared, cleared)
        else:
            expected = 'Beim Kunden' if issued > returned else 'Rücknahme' if returned > cleared else 'Lager'
            assert actual['location'] == expected, (line['part'], actual['location'], expected)
        history = [event for event in actual['history'] if event['ref'] == order['ref']]
        assert all(event['positionId'] == line['positionId'] for event in history)
        assert [(e['action'], e['at'], e['qty']) for e in history] == movements[line['part']], line['part']
    return snapshot


def open_cycle(context, base, case, ref, initial, overdue_day=None):
    page = context.new_page()
    page.goto(f'{base}/#day={overdue_day or case.start}')
    card = page.locator(f'.calendar [data-open="{ref}"]:visible').first
    if overdue_day:
        card = page.locator(f'.calendar [data-open="{ref}"][aria-label*="{date_label(overdue_day)}"]')
        # P and C share the required fan. Exactly one tile per affected row.
        rows = ['Partyburg', 'Clown Standard'] if case.model == 'P' else ['Mini-Zirkus']
        expect(card).to_have_count(len(rows))
        for name in rows:
            tile = card.locator('xpath=ancestor::tr').filter(has_text=name).locator('button.late[aria-label*="' + date_label(overdue_day) + '"]')
            expect(tile).to_have_count(1)
            expect(tile).to_contain_text('Gesperrt')
            expect(tile).to_contain_text('Gebläse gebunden' if name == 'Clown Standard' else 'Prüfung offen')
        card = card.first
        expect(page.locator(f'.day-list [data-open="{ref}"]')).to_have_count(1)
        if os.getenv('HB_I01_CAPTURE'):
            page.screenshot(path=str(Path(os.environ['HB_I01_CAPTURE']) / (case.id + '.png')), full_page=True)
    act(card, case.mobile)
    cycle = page.locator('dialog[open] .cycle')
    route = 'Lieferung mit Aufbau' if case.delivery else 'Selbstabholung'
    expect(cycle.locator('.m03-title')).to_contain_text(f'{MODELS[case.model][1]} · {route}')
    expect(cycle.locator('.m03-ref')).to_contain_text(ref)
    expect(cycle.locator('.cycle-item')).to_have_count(len(initial['lines']))
    expect(cycle.locator('.cycle-finance')).to_contain_text('Miete offen')
    for line in initial['lines']:
        expect(cycle).to_contain_text(line['inventory'])
    assert cycle.evaluate('e => e.scrollWidth <= e.clientWidth')
    return page, cycle


def check_preview(page, cycle, case, ref, lines, quantities, kind, *, print_view=False):
    preview = cycle.locator('.cycle-preview')
    label = ('Liefervorschau' if case.delivery else 'Abholvorschau') if kind == 'pickup' else 'Rücknahmevorschau'
    expect(preview.get_by_role('heading', name=label)).to_be_visible()
    expect(preview).to_contain_text(ref)
    expect(preview).to_contain_text('kein Versand')
    expected = preview.locator('p').first.inner_text()
    events = ('Lieferung mit Aufbau', 'Rückholung mit Abbau') if case.delivery else ('Übergabe', 'Rücknahme')
    index = 0 if kind == 'pickup' else 1
    appointment = f'{events[index]} {date_label((case.start, case.end)[index])} · {case.windows[index]}'
    assert expected.splitlines()[1] == appointment, expected.splitlines()[1]
    for line in lines:
        rows = [row for row in expected.splitlines() if row.startswith(f'{quantities(line)} × ')]
        assert any(line['inventory'] in row for row in rows), line['part']
    if print_view:
        with page.expect_popup() as popup:
            act(preview.locator(f'[data-cycle-print={kind}]'), case.mobile)
        printed = popup.value
        expect(printed.get_by_role('heading', name=label)).to_be_visible()
        assert printed.locator('pre').text_content() == expected
        printed.close()


def verify_followup(context, shop, case, now):
    day = (datetime.fromisoformat(now).date() + timedelta(days=1)).isoformat()
    slug = MODELS[case.model][0]
    page = context.new_page()
    try:
        page.clock.set_fixed_time(datetime.fromisoformat(now))
        with page.expect_response(f'{shop}/api/termine?burg={slug}') as event:
            page.goto(f'{shop}/huepfburgen/{slug}/?datum={day}&bis={day}#buchung')
        response = event.value
        assert response.ok
        data = response.json()
        assert data['mode'] == 'test' and day not in data['days'] and day not in data['winter']
        start = page.locator('[data-date-field=Von]')
        act(start, case.mobile)
        date = page.evaluate(
            'day => new Intl.DateTimeFormat("de-DE", {dateStyle: "full", timeZone: "UTC"}).format(new Date(day))',
            day,
        )
        target = page.get_by_role('button', name=f'{date}, als Wunschtermin auswählen', exact=True)
        expect(target).to_be_enabled()
        act(target, case.mobile)
        for field in ('Von', 'Bis'):
            expect(page.locator(f'[data-date-field={field}]')).to_contain_text(date_label(day))
    finally:
        page.close()
    return day


def material_cycle(context, db, case, initial, initial_mandate, report):
    ref, slot = initial['ref'], initial['slot']
    lines = initial['lines']
    movements = {line['part']: [] for line in lines}
    order = initial

    def stock(quantities, scenario=None):
        return verify_stock(context, base, order, initial, quantities, movements, locations, scenario)

    def change(action, *, index=None, quantity=None, replay=False):
        nonlocal order
        target = cycle if index is None else cycle.locator('.cycle-item').nth(index)
        with page.expect_response(lambda r: r.url == base + '/api/dispo' and
                                  r.request.post_data_json['action'] == action) as event:
            act(target.locator(f'[data-cycle-action={action}]'), case.mobile)
        response = event.value
        assert response.ok, (action, response.text()[:250])
        request = response.request.post_data_json
        assert request['ref'] == ref and request['version'] == order['version']
        selected = lines if index is None else [lines[index]]
        if action != 'finishPack':
            assert request['positionIds'] == [l['positionId'] for l in selected]
        if quantity is not None:
            assert request['qty'] == quantity
        updated = response.json()['order']
        assert updated['ref'] == ref and updated['version'] == order['version'] + 1
        expect(cycle.locator('.m03-ref')).to_contain_text('Stand ' + str(updated['version']))
        assert read_order(context, base, ref) == updated
        for line in selected:
            movements[line['part']].append((action, at, quantity if quantity is not None else line['held']))
        order = updated
        if replay:
            assert post(context, base, **request)['order'] == order
            assert read_order(context, base, ref) == order

    at = slot['pack']
    with server(db, timestamp(at)) as (base,):
        locations = warehouse(context, base)['locations']
        page, cycle = open_cycle(context, base, case, ref, initial)
        expect(cycle).to_have_attribute('data-cycle-step', 'pack')
        expect(cycle.locator('[data-cycle-action=finishPack]')).to_have_count(0)
        for index in range(len(lines)):
            change('pack', index=index)
        expect(cycle.locator('.cycle-preview')).to_have_count(0)
        change('finishPack')
        check_preview(page, cycle, case, ref, lines, lambda l: l['held'], 'pickup', print_view=True)
        assert order['packComplete'] and all(l['packedAt'] == at for l in order['lines'])
        page.reload()
        expect(cycle).to_contain_text('Packen abgeschlossen')
        expect(cycle.locator('[data-cycle-action=issue]')).to_have_count(0)
        stock(lambda l: (0, 0, 0, 0))
        assert mandate_record(post(context, base, action='devBooking', ref=ref)) == initial_mandate
        page.close()
        report('P4', f'{timestamp(at)} · {len(lines)} Positionen gepackt · Druckvorschau · kein Mengenabgang')

    at = slot['start']
    with server(db, timestamp(at)) as (base,):
        page, cycle = open_cycle(context, base, case, ref, initial)
        expect(cycle).to_have_attribute('data-cycle-step', 'handover')
        action = 'Lieferung und Aufbau bestätigen' if case.delivery else 'Alle offenen Positionen ausgeben'
        expect(cycle.locator('[data-cycle-action=issue]')).to_have_text(action)
        change('issue', replay=True)
        assert all(l['issuedAt'] == at for l in order['lines'])
        stock(lambda l: (l['held'], 0, 0, 0))
        page.reload()
        expect(cycle).to_contain_text('Ausgegeben')
        expect(cycle.locator('[data-cycle-action=issue]')).to_have_count(0)
        page.close()
        report('P5', f'{timestamp(at)} · {action} · Wiederholung ohne zweite Ausgabe')

    at = slot['end']
    with server(db, timestamp(at)) as (base,):
        page, cycle = open_cycle(context, base, case, ref, initial)
        expect(cycle).to_have_attribute('data-cycle-step', 'return')
        items = cycle.locator('.cycle-item')
        if case.delivery:
            expect(items.first.locator('[data-cycle-action=return]')).to_have_text('Abbau und Rückholung bestätigen')
            index, mat = next((i, l) for i, l in enumerate(lines) if l['id'] == 'mat')
            item = items.nth(index)
            qty = item.locator('[data-cycle-qty=return]')
            qty.fill(str(mat['held'] + 1))
            act(item.locator('[data-cycle-action=return]'), case.mobile)
            expect(qty).to_be_focused()
            assert read_order(context, base, ref) == order
            qty.fill('2')
            change('return', index=index, quantity=2)
            page.reload()
            expect(item).to_contain_text('2 zurück · 4 beim Kunden')
            expect(qty).to_have_value('4')
            check_preview(page, cycle, case, ref, [mat], lambda l: 2, 'return')
            expect(cycle.locator('.cycle-preview')).not_to_contain_text('Gebläse')
            stock(lambda l: (l['held'], 2 if l['part'] == mat['part'] else 0, 0, 0))
            wh = context.new_page()
            wh.goto(base + '/lager')
            act(wh.locator('[data-id="mat"]:visible').first, case.mobile)
            expect(wh.locator('.material')).to_contain_text('4 beim Kunden · 2 zur Prüfung')
            wh.close()
        for index, line in enumerate(lines):
            remaining = line['held'] - order['lines'][index]['returned']
            change('return', index=index, quantity=remaining if line['mode'] == 'bulk' else None)
        assert all(l['returnedAt'] == at for l in order['lines'])
        check_preview(page, cycle, case, ref, lines, lambda l: l['held'], 'return')
        expect(cycle.locator('.cycle-preview')).to_contain_text('Keine Kautionsfreigabe')
        stock(lambda l: (l['held'], l['held'], 0, 0))
        assert mandate_record(post(context, base, action='devBooking', ref=ref)) == initial_mandate
        page.reload()
        expect(cycle).to_have_attribute('data-cycle-step', 'storage')
        page.close()
        report('P6', f'{timestamp(at)} · {sum(l["held"] for l in lines)} Stück im Prüfbestand · Rücknahmevorschau')

    at = slot['ready']
    now = timestamp(at)
    scenario = {'asOf': now[:10], 'from': at, 'to': at + 3600000}
    with followup_site(db, now) as (base, shop):
        before = availability(context, shop, case)
        assert now[:10] in before['days'], 'Kundenkalender muss ungeprüftes Material sperren'
        assert warehouse(context, base, scenario)['summary'][case.model]['free'] == 0
        page, cycle = open_cycle(context, base, case, ref, initial, now[:10])
        expect(cycle).to_have_attribute('data-cycle-step', 'storage')
        expect(cycle.locator('[data-cycle-action=release]')).to_have_count(0)
        for index, line in enumerate(lines):
            item = cycle.locator('.cycle-item').nth(index)
            for field in ('clean', 'dry', 'passed'):
                item.locator(f'[data-cycle-check={field}]').select_option('true')
            item.locator('[data-cycle-check=reason]').fill('DEV sauber, trocken und geprüft')
            change('check', index=index, quantity=line['held'] if line['mode'] == 'bulk' else None)
        stock(lambda l: (l['held'], l['held'], l['held'], 0))
        assert warehouse(context, base, scenario)['summary'][case.model]['free'] == 0
        for index, line in enumerate(lines):
            change('release', index=index, quantity=line['held'] if line['mode'] == 'bulk' else None)
        final = stock(lambda l: (l['held'],) * 4, scenario)
        for article in {l['id'] for l in lines}:
            assert final['summary'][article]['free'] == OWNED[article], article
        page.reload()
        expect(cycle).to_contain_text('Wieder eingelagert')
        assert read_order(context, base, ref) == order
        page.close()
        after = context.new_page()
        after.goto(f'{base}/#day={now[:10]}')
        expect(after.locator(f'.calendar [data-new="{case.model}"][data-date="{now[:10]}"]')).to_be_visible()
        expect(after.locator(f'.day-list [data-open="{ref}"]')).to_have_count(0)
        after.close()
        assert now[:10] not in availability(context, shop, case)['days']
        followup = verify_followup(context, shop, case, now)
        assert mandate_record(post(context, base, action='devBooking', ref=ref)) == initial_mandate
        assert read_order(context, base, ref) == order
        report('P7', f'{now} · geprüft und eingelagert · Bestands-/Bewegungsabgleich · '
                     f'Folgetermin {followup} auf Website buchbar · fünf DEV-Versandbelege unverändert')


def run(browser, engine):
    run_id = datetime.now(ZONE).strftime('%Y%m%d-%H%M%S') + f'-{engine}-i01'
    print(f'{run_id} · Chromium {browser.version} · '
          f'{subprocess.check_output([NODE, "-v"], text=True).strip()} · DEV-Simulation · Prüfuhr {NOW}', flush=True)
    with tempfile.TemporaryDirectory(prefix='hb-i01-') as folder, database(engine, Path(folder)) as db, ExitStack() as stack:
        file, settings = db
        local = file, dict(settings, HB_DEV_MANDATE_RESULT='valid', HB_DEV_CARD_UNTIL='2027-07-31')
        baseline = stack.enter_context(new_context(browser))
        submitted, booked, results = {}, {}, {}
        with server(local) as (base, shop):
            configure(baseline, base)
            assert not calendar(baseline, base)
            for case in CASES:
                data = availability(baseline, shop, case)
                assert case.start not in data['days'] and case.start not in data['winter']
            assert not calendar(baseline, base), 'Lesende Verfügbarkeitsabfrage hat eine Vormerkung angelegt'
            for case in CASES:
                context = stack.enter_context(new_context(browser, case.mobile))
                try:
                    ref, notes, name = request_reservation(context, shop, case, run_id)
                    submitted[case] = context, ref, notes, name
                    print(f'{case.id} {ref} · P1 · {case.start} · Website-Vormerkung', flush=True)
                except Exception as error:
                    results[case] = 'P1 · ' + safe_error(error)
            refs = [row['ref'] for row in calendar(baseline, base)]
            assert sorted(refs) == sorted(data[1] for data in submitted.values())
            for case, (context, ref, notes, name) in submitted.items():
                def report(stage, observation):
                    print(f'{case.id} {ref} · {stage} · {observation}', flush=True)

                try:
                    complete(context, base, shop, case, ref, notes, name, report)
                    row, mandate = state(context, base, ref)
                    assert row['ref'] == ref and row['status'] == 'booked' and mandate['phase'] == 'booked'
                    assert case.start in availability(context, shop, case)['days']
                    booked[case] = read_order(context, base, ref), mandate_record(mandate)
                except Exception as error:
                    results[case] = 'P2/P3 · ' + safe_error(error)
        for case, (initial, mandate) in booked.items():
            context, ref, _, _ = submitted[case]
            stage = 'P3'

            def report(done, observation):
                nonlocal stage
                stage = done
                print(f'{case.id} {ref} · {done} · {observation}', flush=True)

            try:
                material_cycle(context, local, case, initial, mandate, report)
                results[case] = None
            except Exception as error:
                location = traceback.extract_tb(error.__traceback__)[-1]
                results[case] = f'P{int(stage[1]) + 1} · Zeile {location.lineno} · ' + safe_error(error)

        with server(local) as (base, _):
            orders = post(baseline, base, action='list')['orders']
            assert sorted(o['ref'] for o in orders) == sorted(refs), 'Unerwartete zusätzliche Referenz'
        for case in CASES:
            failure = results[case]
            print(f'{case.id} · FEHLGESCHLAGEN · {failure}' if failure else
                  f'{case.id} {submitted[case][1]} · BESTANDEN · P1–P7 lokal', flush=True)
        passed = sum(result is None for result in results.values())
        print(f'{engine} smoke · {passed}/{len(CASES)} · P1–P7', flush=True)
        return passed == len(CASES)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', choices=('sqlite', 'innodb'))
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--lang=de'])
        try:
            passed = run(browser, args.engine)
        finally:
            browser.close()
    raise SystemExit(0 if passed else 1)
