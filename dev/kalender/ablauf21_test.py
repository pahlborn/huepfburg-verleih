"""HB-DEV-021 R01, #67. EP-02 Kundenformular -> EP-03 Disposition.

Run python dev/kalender/ablauf21_test.py after the joint build, in the same
local environment as ablauf19_test.py. Checkout starts are simulated locally.
Only synthetic data and loopback HTTP. No intercepted responses or preset plan.
"""
from datetime import datetime
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from ablauf19_test import DUE, NODE, NOW, act, database, epoch, server

S1, S2, NOISE = 'safety-set-1', 'safety-set-2', 'schallschutz'
# Independent one-day fixtures in euros, delivery zone 1 (85778), deposit excluded.
MODELS = {
    'mini-zirkus': ('M', 'Mini-Zirkus', 169, 58, 132),
    'partyburg': ('P', 'Partyburg', 199, 68, 179),
    'clown-standard': ('C', 'Clown Standard', 209, 68, 179),
}


def euros(slug, delivery, extras):
    _, _, daily, s1, s2 = MODELS[slug]
    prices = {S1: s1, S2: s2, NOISE: 15}
    return daily + (59 if delivery else 0) + sum(prices[e] for e in extras)


def new_context(browser, mobile=False):
    ctx = browser.new_context(viewport={'width': 360 if mobile else 1366, 'height': 850},
                              has_touch=mobile, timezone_id='Europe/Berlin', service_workers='block')
    ctx.set_default_timeout(10000)
    ctx.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).hostname == '127.0.0.1'
              else r.abort())
    return ctx


def check_notice(text):
    assert re.search(r'unverbindlich', text, re.I), text
    assert re.search(r'keine Zahlung', text, re.I), text
    assert re.search(r'Termin bleibt für andere (?:frei )?buchbar', text, re.I), text
    assert not re.search(r'Gesamtpreis|Zahlungslink|Reservierungsnummer|zahlungspflichtig', text, re.I), text


def customer(page, origin, day, slug='mini-zirkus', surface='hartflaeche', extras=(), *,
             mobile=False, delivery=False, wish=None, notes='', method='inquiry', legacy=False,
             unclear=False):
    """Submit on the customer origin and return the actual reference for the operator."""
    assert method in ('reserve', 'inquiry', 'direct')
    ask = method == 'inquiry'
    direct = method == 'direct'
    page.clock.set_fixed_time(datetime.fromisoformat(NOW))
    old = '&zubehoer=safety-set-2' if legacy else ''
    page.goto(f'{origin}/huepfburgen/{slug}/?datum={day}{old}#buchung')
    fields = dict(firstName='Test', lastName='Beispiel', deliveryStreet='Testweg 1',
                  deliveryCity='Haimhausen', addressPostal='85778',
                  email='test@example.invalid', phone='000000000')
    for key, value in fields.items():
        page.locator('#field-' + key).fill(value)
    if delivery:
        page.locator('[name=fulfilment][value=delivery]').check()
    page.locator('[name=timeSlot]').select_option('vormittag')
    for key, value in (wish or {}).items():
        page.locator(f'input[name=wish-{key}]').fill(value)
    expect(page.locator('[name=surface]')).to_have_count(1)
    page.locator('[aria-labelledby=step-3] [name=surface]').select_option(surface)
    if notes:
        page.locator('[name=notes]').fill(notes)
    if unclear:
        page.locator('[name=anchoringUnclear]').check()
    if legacy:
        expect(page.locator('[name=anchoringUnclear]')).to_be_checked()
    for extra in (S1, S2, NOISE):
        field = page.locator(f'[aria-labelledby=step-4] [name=extras][value="{extra}"]')
        if extra == S2:
            expect(field).not_to_be_checked()
        if field.is_checked() != (extra in extras):
            act(field, mobile)
    for key in ('termsAccepted', 'privacyAccepted'):
        act(page.locator('#field-' + key), mobile)

    cart = page.locator('aside').filter(has=page.locator('button[type=submit]'))
    total = euros(slug, delivery, extras)
    label = 'Richtpreis' if ask else 'Gesamtpreis'
    amount = cart.get_by_text(label, exact=True).locator('..').locator('dd')
    expect(amount).to_have_text(f'{total} €')
    if direct:
        page.locator('[name=payment]').last.check()
    submit = cart.locator('button[type=submit]')
    expect(submit).to_have_text('Anfrage prüfen' if ask else 'Buchung prüfen' if direct else 'Reservierung prüfen')
    if ask:
        check_notice(cart.inner_text())
        expect(page.locator('[name=payment]')).to_have_count(0)
    act(submit, mobile)
    expect(submit).to_have_text('Unverbindlich anfragen' if ask else
                                'Verbindlich buchen und Testzahlung starten' if direct else 'Reservierung anfragen')
    if ask:
        check_notice(cart.inner_text())
    endpoint = origin + '/api/bestellen'
    captured = []
    if direct:
        # Chromium discards the original response body after checkout navigation.
        # Capture the actual local response once before forwarding it unchanged.
        def capture(route):
            response = route.fetch(max_redirects=0)
            captured.append(response.json())
            route.fulfill(response=response)
        page.route(endpoint, capture, times=1)
    with page.expect_response(endpoint) as event:
        act(submit, mobile)
    response = event.value
    assert response.ok, (response.status, response.text()[:300])
    req = response.request.post_data_json
    assert 'slot' not in req and req['paymentMethod'] == method and req['totalCents'] == 100 * total
    assert req['selection'] == dict(slug=slug, date=day, endDate=day, extras=list(extras),
                                    fulfilment='delivery' if delivery else 'pickup',
                                    **({'postalCode': '85778'} if delivery else {}))
    assert req['values']['surface'] == surface and req['values']['notes'] == notes
    if legacy or unclear:
        assert req['values']['anchoringUnclear'] is True
    assert req.get('wish', {}) == (wish or {})
    body = captured[0] if direct else response.json()
    assert body.get('inquiry', False) is ask
    if direct:
        assert body['checkout'] == origin + '/zahlung/?vorgang=' + req['key']
        expect(page).to_have_url(body['checkout'])
    else:
        assert not body.get('checkout')
    ref = body['reference']
    heading = page.locator('#bestaetigt')
    expect(heading).to_be_focused()
    expect(heading).to_have_text('Sofortzahlung simuliert' if direct else
                                 'Vielen Dank für Ihre ' + ('Anfrage' if ask else 'Reservierung'))
    receipt = heading.locator('..')
    expect(receipt).to_contain_text(ref)
    expect(receipt).to_contain_text(MODELS[slug][1])
    for value in (wish or {}).values():
        expect(receipt).to_contain_text(value)
    if ask:
        check_notice(receipt.inner_text())
    elif direct:
        expect(receipt).to_contain_text('Kein Geld wurde eingezogen')
        expect(receipt).to_contain_text('keine Buchungsbestätigung')
    else:
        expect(receipt).to_contain_text('keine Buchungsbestätigung')
    return ref


def snapshot(db):
    """Read each projection and the Worker's actual local transport records after commit."""
    engine, env = db
    assert engine == 'innodb'
    query = """
    import {connection} from './dev/innodb/local.mjs'
    const db = await connection()
    try {
      const data = {}
      for(const table of ['business','dis_orders','local_calendar','local_reminders','local_mail',
                          'web_receipts','events','dis_blocks']) {
        const [rows]=await db.query('SELECT body FROM '+table+' ORDER BY body')
        data[table]=rows.map(r=>JSON.parse(r.body))
      }
      const [rows]=await db.query('SELECT object_key,body FROM booking_objects')
      data.objects=Object.fromEntries(rows.filter(r=>/^(test|dev)\\//.test(String(r.object_key)))
        .map(r=>[String(r.object_key),JSON.parse(r.body)]))
      console.log(JSON.stringify(data))
    } finally {await db.end()}
    """
    return json.loads(subprocess.check_output([NODE, '--input-type=module', '-e', query], env=env))


def desk(page, url, ref, ask, mobile, day):
    """Inspect the same reference on the private origin, including its material state."""
    page.goto(f'{url}/#day={day}')
    expect(page.locator('.calendar')).to_be_visible()
    if ask:
        expect(page.locator(f'[data-open="{ref}"]')).to_have_count(0)
        act(page.locator('[data-inquiries]'), mobile)
        act(page.locator(f'[data-inquiry="{ref}"]'), mobile)
        detail = page.locator(f'[data-inquiry-detail="{ref}"]')
        expect(page.locator('dialog[open] h2')).to_have_text('Unverbindliche Anfrage')
        for label in ('Keine Vormerkung', 'Keine Zahlung'):
            expect(detail).to_contain_text(label)
    else:
        act(page.locator(f'.calendar [data-open="{ref}"]:visible').first, mobile)
        detail = page.locator('dialog[open]')
        expect(detail).to_contain_text('Termin offen')
        expect(detail.locator('[data-do=confirm]:enabled')).to_have_count(0)
    expect(detail).to_contain_text(ref)
    assert page.locator('dialog[open]').evaluate('d => d.scrollWidth <= d.clientWidth')

    action = 'inquiry' if ask else 'read'
    response = page.context.request.post(url + '/api/dispo', data=dict(action=action, ref=ref))
    assert response.ok and response.json()['ok'], (action, response.text()[:300])
    return response.json()['inquiry' if ask else 'order']


def verify(db, item, slug, surface, extras, method, wish, notes, unclear):
    """Assert positive effects and absence of forbidden effects for this reference."""
    ask, direct = method == 'inquiry', method == 'direct'
    model, name, *_ = MODELS[slug]
    ref = item['ref']
    assert item['model'] == model and item['version'] == 1 and item['wish'] == wish
    assert item['surface'] == surface
    objects = db['objects']
    prefix = 'test/inquiries/' if ask else 'test/orders/'
    key, = [k for k, v in objects.items() if k.startswith(prefix) and v['reference'] == ref]
    order = objects[key]
    assert order['castle'] == name and order['s']['slug'] == slug
    assert order['s']['date'] == order['s']['endDate'] == wish['date']
    assert order['s']['extras'] == list(extras) and order['v']['surface'] == surface
    assert order['v']['notes'] == notes and bool(order['v'].get('anchoringUnclear')) == unclear
    total = euros(slug, wish['delivery'], extras)
    assert order['price']['totalCents'] == 100 * total

    messages = {k: v for k, v in objects.items() if k.startswith('dev/mail/') and ref in k}
    payment = objects.get('dev/payment/' + ref)
    reminders = [k for k in objects if k.startswith('dev/reminder/' + ref + '/')]
    if ask:
        assert item['status'] == order['status'] == 'open' and item['receivedAt'] == epoch(NOW)
        assert not item.get('orderRef') and item['extras'] == list(extras) and item['notes'] == notes
        assert not any(field in order for field in ('review', 'disposition', 'paymentMethod', 'checkoutStartedAt'))
        assert not reminders and payment is None and 'dev/calendar/' + ref not in objects
        assert len(messages) == 2
        for role in ('customer', 'operator'):
            mail = messages['dev/mail/' + ref + '/' + role]
            assert ref in mail['subject']
            for text in (mail['text'], mail['html']):
                assert all(s in text for s in (name, ref, wish['date']))
                if role == 'customer':
                    check_notice(text)
        return

    assert item['status'] == 'held' and item['slot'] is None and item['pendingPlan']
    assert item['originalClock']['dueAt'] == DUE
    held = {model: 1, 'bag': 1, 'fan': 1}
    if S1 in extras:
        held.update(mat=5 if model == 'M' else 6, vest=2, wind=1)
    assert {line['id']: line['held'] for line in item['lines']} == held
    assert order['status'] == 'reserviert'
    for table in ('dis_orders', 'business', 'local_calendar'):
        row, = [r for r in db[table] if r['ref'] == ref]
        assert row['model'] == model and row['status'] == 'held'
        assert row['wish'] == wish and row['slot'] is None and row['pendingPlan']
        if table == 'business':
            assert row == order['disposition']
    claims = objects['test/holds/' + slug]['entries']
    assert sum(c['reference'] == ref for c in claims) == 1
    assert objects['dev/calendar/' + ref]['start']['date'] == wish['date']
    receipt, = [r for r in db['web_receipts'] if r['reference'] == ref]
    assert receipt.get('checkout', False) is direct
    if direct:
        assert order['paymentMethod'] == 'direct' and not order.get('paymentDone')
        assert payment['mode'] == 'test' and payment['status'] == 'open'
        assert payment['metadata']['reference'] == ref
        assert payment['amount'] == dict(currency='EUR', value=f'{total}.00')
        assert not messages and not reminders
    else:
        assert payment is None and len(reminders) == 1 and len(messages) == 2
        assert order['review']['clock']['dueAt'] == DUE
        assert 'Reservierung' in messages['dev/mail/' + ref + '-eingang']['subject']


def matrix():
    # Inquiries share the same day. No inquiry may prevent the next one.
    for i, slug in enumerate(MODELS):
        for j, extras in enumerate([(), (S1,), (S2,)]):
            yield slug, 'hartflaeche', extras, 'inquiry', '2027-06-03', bool((i+j) % 2), {}
    other = [
        ('halle', (S1,), {}),
        ('unklar', (), {}),
        ('sonstiges', (), {'notes': 'DEV Mischfläche'}),
        ('rasen', (NOISE,), {}),
        ('rasen', (S1, NOISE), {}),
        ('rasen', (S2,), {}),
        ('rasen', (), {'legacy': True}),
        ('rasen', (S1,), {'unclear': True}),
    ]
    for i, (surface, extras, options) in enumerate(other):
        yield list(MODELS)[i % 3], surface, extras, 'inquiry', '2027-06-03', bool(i % 2), options
    # Distinct dates for all holds. Keep the 12 direct starts separate from 12 reviews.
    for method, month in [('reserve', '07'), ('direct', '08')]:
        for i, slug in enumerate(MODELS):
            for delivery in (False, True):
                for j, extras in enumerate([(), (S1,)]):
                    day = f'2027-{month}-{1 + i*8 + 4*delivery + 2*j:02}'
                    yield slug, 'rasen', extras, method, day, delivery, {}


def run():
    with tempfile.TemporaryDirectory() as tmp, database('innodb', Path(tmp)) as db, \
            server(db) as (url, shop), sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        print('InnoDB', browser.version, subprocess.check_output([NODE, '-v'], text=True).strip())
        errors = []
        refs = set()
        totals = dict(inquiry=0, reserve=0, direct=0)
        baseline = snapshot(db)
        for i, (slug, surface, extras, method, day, delivery, options) in enumerate(matrix(), 1):
            mobile = bool((i // 2) % 2) if method == 'inquiry' else delivery
            mode = 'delivery' if delivery else 'pickup'
            print(f'B21-{i:02} {method} {slug} {day} {mode} {surface} {extras} {options}', flush=True)
            ctx = new_context(browser, mobile)
            ctx.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
            page = ctx.new_page()
            ask = method == 'inquiry'
            wish = dict(start='09:07', party='11:30', end='17:00' if delivery else '19:00')
            opts = dict(options)
            if surface == 'hartflaeche' and not extras:
                opts['notes'] = 'Eigene Absicherung bitte prüfen.'
            ref = customer(page, shop, day, slug, surface, extras, mobile=mobile, delivery=delivery,
                           wish=wish, method=method, **opts)
            assert ref not in refs
            refs.add(ref)
            available = ctx.request.get(shop + '/api/termine?burg=' + slug)
            assert available.ok and (day not in available.json()['days']) is ask
            item = desk(page, url, ref, ask, mobile, day)
            saved = snapshot(db)
            times = dict(date=day, endDate=day, delivery=delivery, timeSlot='vormittag', **wish)
            verify(saved, item, slug, surface, extras, method, times, opts.get('notes', ''),
                   bool(options.get('unclear') or options.get('legacy') or S2 in extras))
            totals[method] += 1
            if ask:
                # Any stock/event, calendar, hold, workflow, payment or reminder change fails.
                for table in baseline.keys() - {'objects', 'web_receipts'}:
                    assert baseline[table] == saved[table], table
                keys = saved['objects'].keys() - baseline['objects'].keys()
                assert all(k.startswith(('test/inquiries/', 'test/routes/', 'dev/mail/')) for k in keys)
                assert len(keys) == 4 * totals[method]
            assert not errors, errors
            ctx.close()
            print(ref, f'{euros(slug, delivery, extras)} EUR', item['status'],
                  'receipt, price, desk, availability, SQL and effects OK', flush=True)
        assert totals == dict(inquiry=17, reserve=12, direct=12)
        assert len(saved['dis_orders']) == len(saved['business']) == len(saved['local_calendar']) == 24
        assert len(saved['objects']['test/payment-queue']) == 12
        browser.close()
        print('B21 41/41 OK', totals)


if __name__ == '__main__':
    run()
