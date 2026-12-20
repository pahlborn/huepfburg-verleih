#!/usr/bin/env python3
"""HB-QA-001 R01, MS2 2B R03. Local customer browser proof through booking.

Build the booking package first. From the repository root, use the local
Playwright/Chromium, esbuild and optional InnoDB settings of ablauf19_test.py.
Run sqlite smoke and innodb smoke before sqlite full. Each run creates a fresh
database and uses loopback only. The mandate provider is simulated in DEV.
"""

import argparse
from contextlib import ExitStack
from dataclasses import dataclass
from datetime import datetime
import os
from pathlib import Path
import re
import subprocess
import tempfile
import traceback
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright

from ablauf19_test import DUE, NODE, NOW, act, database, epoch, server
from ablauf21_test import new_context
from r02_test import post, response_to


ZONE = ZoneInfo('Europe/Berlin')
MODELS = {
    'M': ('mini-zirkus', 'Mini-Zirkus', 10000),
    'P': ('partyburg', 'Partyburg', 20000),
    'C': ('clown-standard', 'Clown Standard', 20000),
}
TOWNS = {'85778': 'Haimhausen', '85757': 'Karlsfeld', '85591': 'Vaterstetten'}
PICKUP = ('09:00-11:00', '18:00-20:00')
LATE_PICKUP = ('13:00-15:00', '19:00-21:00')
DELIVERY = ('08:00-10:00', '16:00-18:00')
LATE_DELIVERY = ('10:00-12:00', '17:00-19:00')
S1 = 'safety-set-1'


@dataclass(frozen=True)
class Case:
    number: int
    model: str
    start: str
    end: str
    amount: int
    postal: str = ''
    kit: bool = False
    business: bool = False
    windows: tuple[str, str] = PICKUP
    exact_start: str = ''
    party: str = ''

    @property
    def id(self):
        return f'E2E-{self.number:02d}'

    @property
    def delivery(self):
        return bool(self.postal)

    @property
    def mobile(self):
        return self.number in (2, 3)


# Vermietung-R01, sections 2–3, prices in cents. Departures and returns do
# not overlap, including the two-day weekend and the weekday delivery.
CASES = (
    Case(1, 'M', '2027-06-10', '2027-06-10', 16900),
    Case(2, 'P', '2027-06-12', '2027-06-12', 32600, '85778', True,
         windows=DELIVERY, party='11:30'),
    Case(3, 'C', '2027-06-15', '2027-06-15', 27700, kit=True, business=True, exact_start='09:30'),
    Case(4, 'M', '2027-06-17', '2027-06-18', 47490, '85757', True, windows=DELIVERY),
    Case(5, 'P', '2027-06-21', '2027-06-22', 33830),
    Case(6, 'C', '2027-06-24', '2027-06-24', 31800, '85591', business=True, windows=DELIVERY),
    Case(7, 'M', '2027-06-26', '2027-06-26', 22700, kit=True, windows=LATE_PICKUP),
    Case(8, 'P', '2027-06-28', '2027-06-29', 48700, '85757', business=True, windows=LATE_DELIVERY),
    Case(9, 'C', '2027-07-01', '2027-07-02', 35530),
    Case(10, 'M', '2027-07-05', '2027-07-05', 22800, '85778', windows=LATE_DELIVERY),
    Case(11, 'P', '2027-07-07', '2027-07-07', 26700, kit=True, business=True, windows=LATE_PICKUP),
    Case(12, 'C', '2027-07-10', '2027-07-11', 66300, '85591', True, True, windows=DELIVERY),
)


def date_label(day):
    return datetime.fromisoformat(day).strftime('%d.%m.%Y')


def date_epoch(day):
    return int(datetime.fromisoformat(day).replace(tzinfo=ZONE).timestamp() * 1000)


def money(cents, decimals=False):
    return (f'{cents // 100},{cents % 100:02d}' if decimals or cents % 100
            else str(cents // 100))


def calendar(context, url):
    return post(context, url, action='calendar', **{
        'from': date_epoch('2027-06-01'), 'to': date_epoch('2027-08-01'),
    })['orders']


def state(context, url, ref):
    [row] = [row for row in calendar(context, url) if row['ref'] == ref]
    mandate = post(context, url, action='devBooking', ref=ref)
    return row, mandate


def configure(context, url, *, late_delivery=False):
    page = context.new_page()
    try:
        page.goto(url)
        expect(page.locator('[data-jump]')).to_be_visible()
        page.get_by_role('button', name='Übergabezeiten').click()
        dialog = page.locator('dialog[open]')
        starts = LATE_DELIVERY if late_delivery else DELIVERY
        for key, value in {
            'pickup': '09:30', 'back': '18:30',
            'pickupWindows': '09:00-11:00, 13:00-15:00',
            'backWindows': '18:00-20:00, 19:00-21:00',
            'delivery': starts[0][:5], 'collection': starts[1][:5],
        }.items():
            dialog.locator(f'[name={key}]').fill(value)
        dialog.get_by_role('button', name='Zeiten speichern').click()
        expect(dialog.locator('[role=status]')).to_contain_text('Gespeichert')
    finally:
        page.close()


def request_reservation(context, shop, case, run_id):
    page = context.new_page()
    slug, name, deposit = MODELS[case.model]
    notes = f'HB-QA-001-{run_id}-{case.id}'
    last_name = f'Synthetisch {case.id}'
    address = f'Testweg {case.number}'
    postal = '85778' if case.number == 8 else case.postal or '85778'
    try:
        page.clock.set_fixed_time(datetime.fromisoformat(NOW))
        page.goto(f'{shop}/huepfburgen/{slug}/?datum={case.start}&bis={case.end}#buchung')
        expect(page.locator('[data-date-field=Von]')).to_contain_text(date_label(case.start))
        expect(page.locator('[data-date-field=Bis]')).to_contain_text(date_label(case.end))
        if case.business:
            page.locator('[name=customerType][value=business]').check()
            page.locator('#field-company').fill(f'Synthetischer Verein {case.id}')
        for field, value in {
            'firstName': 'Test', 'lastName': last_name, 'deliveryStreet': address,
            'deliveryCity': TOWNS[postal], 'addressPostal': postal,
            'email': f'e2e-{case.number}@example.invalid', 'phone': '000000000',
        }.items():
            page.locator('#field-' + field).fill(value)
        if case.delivery:
            page.locator('[name=fulfilment][value=delivery]').check()
        if case.number == 8:
            page.get_by_label('An eine andere Anschrift liefern').check()
            for field, value in {'venueStreet': 'Synthetischer Lieferweg 8',
                                 'venuePostal': case.postal, 'venueCity': TOWNS[case.postal]}.items():
                page.locator('#field-' + field).fill(value)
        page.locator('[name=timeSlot]').select_option('mittag' if case.windows == LATE_PICKUP else 'vormittag')
        page.locator('[name=surface]').select_option('rasen')
        page.locator('[name=notes]').fill(notes)
        extras = page.locator(f'[aria-labelledby=step-4] [name=extras][value={S1}]')
        extras.set_checked(case.kit)
        for key in ('termsAccepted', 'privacyAccepted'):
            page.locator('#field-' + key).check()
        cart = page.locator('aside').filter(has=page.locator('button[type=submit]'))
        for label, amount in (('Gesamtpreis', case.amount), ('Kaution (zusätzlich)', deposit)):
            price = cart.get_by_text(label, exact=True).locator('..').locator('dd')
            expect(price).to_have_text(f'{money(amount)} €')
        submit = cart.locator('button[type=submit]')
        expect(submit).to_have_text('Reservierung prüfen')
        act(submit, case.mobile)
        expect(submit).to_have_text('Reservierung anfragen')
        with page.expect_response(shop + '/api/bestellen') as event:
            act(submit, case.mobile)
        response = event.value
        assert response.ok, f'Website HTTP {response.status}'
        request = response.request.post_data_json
        assert request['paymentMethod'] == 'reserve' and 'slot' not in request
        assert request['totalCents'] == case.amount
        assert request['selection'] == {
            'slug': slug, 'date': case.start, 'endDate': case.end,
            'extras': [S1] if case.kit else [], 'fulfilment': 'delivery' if case.delivery else 'pickup',
            **({'postalCode': case.postal} if case.delivery else {}),
        }
        assert request['values']['business'] == case.business
        assert request['values']['surface'] == 'rasen' and request['values']['notes'] == notes
        data = response.json()
        assert 'checkout' not in data and not data.get('inquiry')
        ref = data['reference']
        receipt = page.locator('#bestaetigt').locator('..')
        for value in (ref, name, 'keine Buchungsbestätigung'):
            expect(receipt).to_contain_text(value)
        return ref, notes, last_name
    finally:
        page.close()


def open_reservation(page, url, case, ref):
    page.goto(f'{url}/#day={case.start}')
    card = page.locator(f'.open-dates [data-open="{ref}"]')
    expect(card).to_have_count(1)
    act(card, case.mobile)
    dialog = page.locator('dialog[open]')
    expect(dialog).to_contain_text(ref)
    expect(dialog.get_by_role('heading', name='Zeitplan')).to_be_visible()
    return dialog


def check_material(order, case):
    expected = {case.model: 1, 'bag': 1, 'fan': 1}
    if case.kit:
        expected.update(mat=5 if case.model == 'M' else 6, vest=2, wind=1)
    actual = {}
    for item in order['lines']:
        actual[item['id']] = actual.get(item['id'], 0) + item['held']
        assert not item['issued'] and not item['returned']
    assert expected == actual, f'Material Soll {expected}, Ist {actual}'


def check_invitation(page, shop, case, ref):
    _, name, deposit = MODELS[case.model]
    main = page.locator('main')
    expect(main.get_by_role('heading', name=f'Ihre Einladung für {name}')).to_be_visible()
    assert page.url == shop + '/einladung/'
    for value in (ref, date_label(case.start), date_label(case.end),
                  money(case.amount, True), money(deposit, True)):
        expect(main).to_contain_text(value)
    for window in case.windows:
        expect(main).to_contain_text(re.compile(r'\s*[-–]\s*'.join(window.split('-'))))
    for optional in (case.exact_start, case.party):
        if optional:
            expect(main).to_contain_text(optional)
    if case.delivery:
        expect(main).to_contain_text(re.compile(r'Lieferung.*Aufbau', re.I))
        expect(main).to_contain_text(re.compile(r'Rückholung.*Abbau', re.I))
        address = 'Synthetischer Lieferweg 8' if case.number == 8 else f'Testweg {case.number}'
        for value in (address, case.postal, TOWNS[case.postal]):
            expect(main).to_contain_text(value)
    else:
        expect(main).to_contain_text('Selbstabholung')
        expect(main).to_contain_text('Rückgabe am Lager')
    return main


def expected_mail(invitation_sent_at=None, *, booked=False):
    """Expected DEV acceptance records, with the frozen clock used by this run."""
    sent_at = epoch(NOW)
    records = [
        {'kind': 'MAIL-01', 'role': 'customer', 'sentAt': sent_at},
        {'kind': 'MAIL-02', 'role': 'operator', 'sentAt': sent_at},
    ]
    if invitation_sent_at is not None:
        records.append({'kind': 'MAIL-03', 'role': 'customer', 'sentAt': invitation_sent_at})
    if booked:
        records.extend([
            {'kind': 'MAIL-04', 'role': 'customer', 'sentAt': sent_at},
            {'kind': 'MAIL-05', 'role': 'operator', 'sentAt': sent_at},
        ])
    return records


def complete(context, url, shop, case, ref, notes, last_name, report):
    operator = context.new_page()
    _, name, deposit = MODELS[case.model]
    dialog = open_reservation(operator, url, case, ref)
    before, mandate = state(context, url, ref)
    assert before['status'] == 'held' and not mandate.get('invitation')
    assert mandate['mail'] == expected_mail(), f'Lokaler Eingang: {mandate["mail"]}'
    order = post(context, url, action='read', ref=ref)['order']
    assert order['source'] == 'online' and order['model'] == case.model
    assert order['status'] == 'held' and order['originalClock']['dueAt'] == DUE
    assert order['wish']['date'] == case.start and order['wish']['endDate'] == case.end
    assert order['wish']['delivery'] == case.delivery
    check_material(order, case)
    for value in (name, last_name, notes, money(case.amount, True), money(deposit, True)):
        expect(dialog).to_contain_text(value)
    if case.delivery:
        expect(dialog).to_contain_text(case.postal)
        expect(dialog).to_contain_text(TOWNS[case.postal])
        if case.number == 8:
            expect(dialog).to_contain_text('Synthetischer Lieferweg 8')
    for key, value in zip(('pickup', 'back'), case.windows, strict=True):
        dialog.locator(f'[data-r02] select[name={key}]').select_option(value)
    for key, value in {'packDate': case.start, 'readyDate': case.end,
                       'start': case.exact_start, 'party': case.party}.items():
        dialog.locator(f'[name={key}]').fill(value)
    expect(dialog.locator('[name=end]')).to_have_value('')
    preview = response_to(operator, url, dialog.locator('[data-r02-preview]'), case.mobile)
    assert preview.ok, f'Vorschau HTTP {preview.status}'
    content = dialog.locator('[data-r02-result]')
    expect(content).to_contain_text('Gesamtpreis')
    expect(content).to_contain_text(money(case.amount, True))
    if case.delivery:
        expect(content).to_contain_text(case.postal)
    assert state(context, url, ref) == (before, mandate)
    release = response_to(operator, url, dialog.locator('[data-r02-release]'), case.mobile)
    assert release.ok, f'Freigabe HTTP {release.status}'
    link = dialog.get_by_role('link', name='Einladung öffnen', exact=False)
    expect(link).to_be_visible()
    invited, mandate = state(context, url, ref)
    invitation = mandate['invitation']
    assert mandate['phase'] == 'invited' and invited['status'] == 'held'
    assert invitation['ref'] == ref and invitation['id']
    assert invitation['amountCents'] == case.amount and invitation['depositCents'] == deposit
    assert invitation['expiresAt'] == epoch(NOW) + 24 * 60 * 60 * 1000
    assert invitation['sentAt'] == epoch(NOW)
    assert mandate['mail'] == expected_mail(invitation['sentAt']), f'Lokale Einladung: {mandate["mail"]}'
    slot = invitation['slot']
    plan = slot['plan']
    for key, value in (('pickup', case.windows[0]), ('back', case.windows[1]),
                       ('packDate', case.start), ('readyDate', case.end),
                       ('start', case.exact_start), ('party', case.party), ('end', '')):
        assert plan[key] == value, f'Zeitplan {key}: Soll {value!r}, Ist {plan[key]!r}'
    for key, day, value in (('start', case.start, case.windows[0][:5]),
                            ('pickupTo', case.start, case.windows[0][6:]),
                            ('backFrom', case.end, case.windows[1][:5]),
                            ('end', case.end, case.windows[1][6:])):
        assert slot[key] == int(datetime.fromisoformat(f'{day}T{value}').replace(tzinfo=ZONE).timestamp() * 1000), key
    operator.reload()
    expect(link).to_be_visible()
    expect(dialog).to_contain_text(ref)
    for key, value in zip(('pickup', 'back'), case.windows, strict=True):
        expect(dialog.locator(f'[data-r02] select[name={key}]')).to_have_value(value)
    assert state(context, url, ref) == (invited, mandate)
    report('P2', f'held/invited, Fenster {case.windows[0]} | {case.windows[1]}, Frist 24 h, Vorschau ohne Statuswechsel')
    invite_url = link.get_attribute('href')
    assert invite_url and urlsplit(invite_url)._replace(fragment='').geturl() == shop + '/einladung/'
    with context.expect_page() as opened:
        act(link, case.mobile)
    customer = opened.value
    main = check_invitation(customer, shop, case, ref)
    expect(main.get_by_role('heading', name='Testmandat · 0,00 €')).to_be_visible()
    consent = main.locator('[name=consent]')
    setup = main.locator('[data-setup]')
    expect(consent).not_to_be_checked()
    expect(setup).to_be_disabled()
    assert state(context, url, ref) == (invited, mandate)
    act(consent, case.mobile)
    act(setup, case.mobile)
    expect(main.locator('[data-complete]')).to_be_visible()
    open_row, open_mandate = state(context, url, ref)
    assert open_mandate['phase'] == 'open', open_mandate.get('phase')
    assert open_mandate['mail'] == mandate['mail']
    for key in ('ref', 'version', 'status', 'slot'):
        assert open_row[key] == invited[key], f'Mandatsstart änderte Kalenderfeld {key}'
    customer.close()
    customer = context.new_page()
    customer.goto(invite_url)
    main = check_invitation(customer, shop, case, ref)
    expect(main).to_contain_text('Einrichtung offen')
    assert state(context, url, ref) == (open_row, open_mandate)
    act(main.locator('[data-complete]'), case.mobile)
    expect(main.get_by_role('heading', name='Buchung bestätigt · DEV')).to_be_visible()
    expect(main).to_contain_text('Die Miete ist offen')
    booked, final_mandate = state(context, url, ref)
    assert final_mandate['phase'] == 'booked' and booked['status'] == 'booked'
    assert booked['version'] == invited['version'] + 1
    assert final_mandate['mail'] == expected_mail(invitation['sentAt'], booked=True), (
        f'Lokaler Versand nach Buchung: {final_mandate["mail"]}'
    )
    confirmed = post(context, url, action='read', ref=ref)['order']
    assert confirmed['status'] == 'booked' and confirmed['ref'] == ref
    assert confirmed['originalClock']['dueAt'] == DUE
    check_material(confirmed, case)
    customer.close()
    customer = context.new_page()
    customer.goto(invite_url)
    main = check_invitation(customer, shop, case, ref)
    expect(main.get_by_role('heading', name='Buchung bestätigt · DEV')).to_be_visible()
    expect(main.locator('[data-complete]')).to_have_count(0)
    assert state(context, url, ref) == (booked, final_mandate)
    report('P3', 'open/held nach Wiederaufnahme, danach genau ein booked-Übergang, '
                 'Miete offen, fünf lokale Versandbelege')
    customer.close()
    operator.close()


def run(browser, engine, mode):
    planned = CASES[:2] if mode == 'smoke' else CASES
    run_id = datetime.now(ZONE).strftime('%Y%m%d-%H%M%S') + f'-{engine}-{mode}'
    print(f'{run_id} · Chromium {browser.version} · '
          f'{subprocess.check_output([NODE, "-v"], text=True).strip()} · Prüfuhr {NOW}', flush=True)
    with tempfile.TemporaryDirectory(prefix='hb-r03-') as folder, database(engine, Path(folder)) as db:
        file, settings = db
        local = file, dict(settings, HB_DEV_MANDATE_RESULT='valid', HB_DEV_CARD_UNTIL='2027-07-31')
        with server(local) as (url, shop), ExitStack() as stack:
            base = stack.enter_context(new_context(browser))
            configure(base, url)
            assert not calendar(base, url), 'Verunreinigter Ausgangsbestand'
            for model in {case.model for case in planned}:
                slug, _, _ = MODELS[model]
                availability = base.request.get(f'{shop}/api/termine?burg={slug}')
                assert availability.ok
                payload = availability.json()
                for case in (case for case in planned if case.model == model):
                    assert {case.start, case.end}.isdisjoint(payload['days'])
                    assert {case.start, case.end}.isdisjoint(payload.get('winter', []))
            assert not calendar(base, url), 'Lesende Kalenderabfrage hat eine Vormerkung angelegt'
            submitted, stages, failures = {}, {}, {}
            for case in planned:
                try:
                    context = stack.enter_context(new_context(browser, case.mobile))
                    ref, notes, last_name = request_reservation(context, shop, case, run_id)
                    submitted[case] = (context, ref, notes, last_name)
                    stages[case] = 'P1'
                    print(f'{case.id} {ref} · P1 · {case.start}/{case.end} '
                          f'· {money(case.amount, True)} € · Vormerkung', flush=True)
                except Exception as error:
                    failures[case] = ('P1', safe_error(error))
                    print(f'{case.id} · Befund · P1 · {failures[case][1]}', flush=True)
            refs = [row['ref'] for row in calendar(base, url)]
            assert set(refs) == {values[1] for values in submitted.values()} and len(refs) == len(submitted)
            configured_late = False
            for case, (context, ref, notes, last_name) in submitted.items():
                def report(stage, observation):
                    stages[case] = stage
                    print(f'{case.id} {ref} · {stage} · {observation}', flush=True)

                try:
                    if case.delivery and configured_late != (case.windows == LATE_DELIVERY):
                        configured_late = case.windows == LATE_DELIVERY
                        configure(base, url, late_delivery=configured_late)
                    complete(context, url, shop, case, ref, notes, last_name, report)
                except Exception as error:
                    phase = 'P3' if stages[case] == 'P2' else 'P2'
                    failures[case] = (phase, safe_error(error))
                    print(f'{case.id} · Befund · {phase} · {failures[case][1]}', flush=True)

            for case in planned:
                if case in failures:
                    phase, reason = failures[case]
                    print(f'{case.id} · FEHLGESCHLAGEN · {phase} · {reason}', flush=True)
                else:
                    print(f'{case.id} · BESTANDEN · P1–P3 lokal', flush=True)
            print(f'{engine} {mode} · {len(planned) - len(failures)}/{len(planned)} · P1–P3', flush=True)
            return not failures


def safe_error(error):
    # Browser exceptions may print the navigation URL. Remove bearer fragments.
    message = re.sub(r'(https?://[^\s"\']+)#(?:ref|token)=[^\s"\']+', r'\1#[entfernt]', str(error))
    source = traceback.extract_tb(error.__traceback__)[-1]
    return ' '.join(message.split())[:600] or f'{type(error).__name__} Zeile {source.lineno}: {source.line}'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', choices=('sqlite', 'innodb'))
    parser.add_argument('mode', choices=('smoke', 'full'))
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--lang=de'])
        try:
            passed = run(browser, args.engine, args.mode)
        finally:
            browser.close()
    raise SystemExit(0 if passed else 1)
