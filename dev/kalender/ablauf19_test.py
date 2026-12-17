"""HB-DEV-019 F01. Run after building the combined customer package, from repository root.

HB_DEV_PACKAGE and HB_MARIADB_BASE must point to the local package with npm ci
and local MariaDB installation. CHROMIUM and ESBUILD select local binaries.
python dev/kalender/ablauf19_test.py [innodb|sqlite]
Creates a fresh private instance. No injected time plan and no mocked HTTP replies.
"""
from contextlib import contextmanager
from datetime import datetime
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


NOW = '2027-05-01T10:00:00+02:00'
NODE = os.getenv('NODE', 'node')


def epoch(t):
    return int(datetime.fromisoformat(t).timestamp() * 1000)


DUE = epoch('2027-05-04T10:00:00+02:00')


@contextmanager
def process(args, env):
    proc = subprocess.Popen([NODE, *args], env=env, stdout=subprocess.PIPE, text=True)
    try:
        yield proc.stdout
    finally:
        proc.terminate()
        proc.wait(timeout=15)


@contextmanager
def database(engine, folder):
    env = dict(os.environ, HB_MATS='12', HB_DEV_OFFERS=str(folder / 'offers.json'))
    env.pop('HB_DEV_SOCKET', None)
    if engine == 'innodb':
        with process(['dev/innodb/local.mjs'], env) as stream:
            socket = Path(stream.readline().strip())
            assert socket.is_socket() or (socket.name == 'loopback' and socket.is_file()), socket
            yield engine, dict(env, HB_DEV_SOCKET=str(socket))
    elif engine == 'sqlite':
        file = str(folder / 'demo.db')
        seed = "import {seed} from './dev/disposition/examples.mjs'; seed(process.argv[1],{mats:12})"
        subprocess.run([NODE, '--input-type=module', '-e', seed, file], check=True)
        yield file, env
    else:
        raise ValueError('Specify innodb or sqlite')


@contextmanager
def server(db, now=NOW):
    file, env = db
    customer = now == NOW
    opts = dict(env, HB_DEV_CUSTOMER=str(int(customer)), LAGER_ROLE='owner', HB_DEV_NOW=now)
    with process(['dev/kalender/server.mjs', file, '0'], opts) as stream:
        urls = [stream.readline().strip() for _ in range(2 if customer else 1)]
        assert all(u.startswith('http://127.0.0.1:') for u in urls), urls
        assert len(set(urls)) == len(urls)
        yield urls


def act(locator, mobile):
    if mobile:
        locator.tap()
    else:
        locator.focus()
        locator.press('Space' if locator.get_attribute('type') == 'checkbox' else 'Enter')


def configure(browser, url):
    page = browser.new_page(timezone_id='Europe/Berlin')
    page.goto(url)
    expect(page.locator('.calendar')).to_be_visible()
    act(page.locator('[data-times]'), False)
    dialog = page.locator('dialog[open]')
    for key, value in dict(pickup='09:00', back='19:00', delivery='09:00', collection='17:00').items():
        dialog.locator(f'[name={key}]').fill(value)
    act(dialog.locator('form button.primary'), False)
    expect(dialog.locator('[role=status]')).to_contain_text('Gespeichert')
    page.close()


def customer(page, origin, day, slug, mobile, wish):
    page.clock.set_fixed_time(datetime.fromisoformat(NOW))
    page.goto(f'{origin}/huepfburgen/{slug}/?datum={day}#buchung')
    fields = dict(firstName='Test', lastName='Beispiel', deliveryStreet='Testweg 1',
                  deliveryCity='Haimhausen', addressPostal='85778',
                  email='test@example.invalid', phone='000000000')
    for key, value in fields.items():
        page.locator('#field-' + key).fill(value)
    if mobile:
        page.locator('[name=fulfilment][value=delivery]').check()
    page.locator('[name=timeSlot]').select_option('vormittag')
    page.locator('[name=surface]').select_option('rasen')
    for key, value in wish.items():
        field = page.locator(f'input[name=wish-{key}]')
        if slug == 'partyburg' and key != 'party':
            offered = field.locator('..').get_by_role('button', name=value)
            act(offered, mobile)
            expect(offered).to_have_attribute('aria-pressed', 'true')
        else:
            field.fill(value)
        expect(field).to_have_value(value)
    for field in ['termsAccepted', 'privacyAccepted']:
        page.locator('#field-' + field).check()
    submit = page.locator('aside button[type=submit]')
    act(submit, mobile)
    with page.expect_response(origin + '/api/bestellen') as response:
        act(submit, mobile)
    result = response.value
    assert result.ok, (result.status, result.text())
    req = result.request.post_data_json
    assert 'slot' not in req and req['paymentMethod'] == 'reserve'
    assert req['selection']['date'] == day and req['selection']['extras'] == ['safety-set-1']
    assert all(req['wish'][k] == v for k, v in wish.items())
    ref = result.json()['reference']
    receipt = page.locator('#bestaetigt').locator('..')
    expect(receipt).to_contain_text(ref)
    expect(receipt).to_contain_text('keine Buchungsbestätigung')
    for key, value in wish.items():
        expect(receipt).to_contain_text(value)
        if mobile and key != 'party':
            expect(receipt).to_contain_text(value+'–'+str(int(value[:2])+2)+value[2:])
    return ref


class Rental:
    def __init__(self, browser, model, slug, delivery, day):
        self.model, self.slug, self.delivery, self.day = model, slug, delivery, day
        self.context = browser.new_context(viewport={'width': 360 if delivery else 1366, 'height': 850},
                                           has_touch=delivery, timezone_id='Europe/Berlin',
                                           service_workers='block')
        self.context.set_default_timeout(10000)
        self.errors = []
        self.context.on('page', lambda p: p.on('pageerror', lambda e: self.errors.append(str(e))))
        # Let both DEV origins handle requests, including the real form POST.
        self.context.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).hostname == '127.0.0.1'
                           else r.abort())
        self.page = self.context.new_page()
        self.dialog = self.page.locator('dialog[open]')
        self.times = dict(pack='08:00', start='09:00', party='11:30',
                          end='17:00' if delivery else '19:00', ready='21:00')
        self.slot = {k: epoch(day+'T'+v+':00+02:00') for k, v in self.times.items()}
        self.slot.update(delivery=delivery, collection=delivery)
        self.wish = {} if model == 'M' else {k: self.times[k] for k in ('start', 'end', 'party')}
        if model == 'C':
            self.wish['end'] = '16:30' if delivery else '18:30'
        self.items = {model: 1, 'mat': 5 if model == 'M' else 6, 'vest': 2, 'wind': 1, 'bag': 1, 'fan': 1}

    def press(self, css):
        act(self.dialog.locator(css), self.delivery)

    def call(self, endpoint, **cmd):
        response = self.context.request.post(self.url + '/api/' + endpoint, data=cmd)
        assert response.ok and response.json()['ok'], (cmd.get('action'), response.text()[:300])
        return response.json()

    def read(self):
        order = self.call('dispo', action='read', ref=self.ref)['order']
        assert order['ref'] == self.ref and order['source'] == 'online' and order['model'] == self.model
        assert order['originalClock']['receivedAt'] == epoch(NOW)
        assert order['originalClock']['dueAt'] == DUE
        assert {line['id']: line['held'] for line in order['lines']} == self.items
        return order

    def open(self, url):
        self.url = url
        self.page.goto(url + '/#day=' + self.day)
        act(self.page.locator(f'.calendar [data-open="{self.ref}"]:visible').first, self.delivery)
        expect(self.dialog).to_contain_text(self.ref)
        assert self.dialog.evaluate('d => d.scrollWidth <= d.clientWidth')

    def save(self, css, action):
        def match(response):
            return response.url == self.url + '/api/dispo' and response.request.post_data_json['action'] == action
        with self.page.expect_response(match) as result:
            self.press(css)
        assert result.value.ok, (action, result.value.text()[:300])
        order = result.value.json()['order']
        message = 'Zeitplan gespeichert' if action == 'plan' else 'Gespeichert.'
        expect(self.dialog.locator('[role=status]')).to_contain_text(message)
        expect(self.dialog).to_contain_text('Stand ' + str(order['version']))
        assert self.read() == order
        return order

    def warehouse(self):
        self.press('[data-lager]')
        expect(self.page.locator('#period [name=from]')).to_have_value(self.day + 'T08:00')
        expect(self.page.locator('#period [name=to]')).to_have_value(self.day + 'T21:00')
        for article, total in [(self.model, 1), ('mat', 12), ('vest', 6), ('wind', 3), ('fan', 2)]:
            expect(self.page.locator(f'.stock-row[data-id="{article}"] .metric')).to_have_text(
                [f'Gesamtbestand{total}', f'Mindestens frei{total-self.items[article]}', 'Größte Fehlmenge0'])
        act(self.page.locator('.stock-row[data-id="mat"]'), self.delivery)
        expect(self.page.locator('.slot').filter(has_text=self.ref).first).to_be_visible()
        act(self.page.get_by_role('link', name='Zurück zum Vorgang'), self.delivery)
        expect(self.dialog).to_contain_text(self.ref)

    def book(self, url, customer_url):
        page = self.context.new_page()
        self.ref = customer(page, customer_url, self.day, self.slug, self.delivery, self.wish)
        page.close()
        self.open(url)
        pending = self.read()
        assert pending['status'] == 'held' and pending['pendingPlan'] and pending['slot'] is None
        assert pending['version'] == 1 and pending['dueAt'] == DUE
        assert pending['wish']['date'] == self.day and pending['wish']['delivery'] == self.delivery
        assert all(pending['wish'][k] == v for k, v in self.wish.items())
        expect(self.dialog.locator('[data-do=confirm]:enabled')).to_have_count(0)
        expect(self.dialog).to_contain_text('04.05.2027 · 10:00')
        expect(self.dialog).to_contain_text('Termin offen')
        expect(self.dialog).to_contain_text('Kundenwunsch')
        self.page.reload()
        expect(self.dialog).to_contain_text(self.ref)
        self.press('[data-do=plan]')
        for field in self.times:
            expect(self.dialog.locator(f'[name={field}]')).to_have_value('')
        self.press('[data-cancel]')
        expect(self.dialog.locator('[data-do=plan]')).to_be_focused()
        assert self.read() == pending
        self.press('[data-do=plan]')
        for field, time in self.times.items():
            self.dialog.locator(f'[name={field}]').fill(self.day + 'T' + time)
        self.dialog.locator('[name=reason]').fill('Telefonisch abgestimmt mit DEV-Beispiel')
        submit = 'form button[type=submit]'
        if self.model == 'C':
            self.press(submit)
            expect(self.dialog.locator('[name=agreed]:invalid')).to_have_count(1)
            expect(self.dialog.locator('[data-changed]')).to_contain_text('Abweichung')
            assert self.read() == pending
            self.press('[name=agreed]')
        self.press('[data-preview]')
        expect(self.dialog.locator('[data-result]')).to_contain_text('Noch nicht gespeichert')
        assert self.read() == pending
        planned = self.save(submit, 'plan')
        assert not planned.get('pendingPlan') and planned['status'] == 'held' and planned['dueAt'] == DUE
        assert planned['slot'] == self.slot and planned['wish'] == pending['wish']
        for time in set(self.times.values()) | ({'11:00', '19:00'} if self.delivery else set()):
            expect(self.dialog).to_contain_text(time)
        booked = self.save('[data-do=confirm]', 'confirm')
        assert booked['status'] == 'booked' and booked['slot'] == self.slot
        expect(self.dialog).to_contain_text('Bestätigter Termin')
        self.warehouse()
        assert self.read() == booked

    def transfer(self, action):
        self.press(f'[data-do={action}]')
        self.press('#pickAll')
        expect(self.dialog.locator('div.check input[type=checkbox]:checked')).to_have_count(len(self.items))
        if action == 'check':
            self.dialog.locator('#inspection').fill('DEV sauber, trocken und geprüft')
        order = self.save('#saveSelection', action)
        field = {'issue': 'issued', 'return': 'returned', 'check': 'checked', 'release': 'cleared'}[action]
        assert all(line[field] == line['held'] for line in order['lines'])
        return order

    def handover(self, db):
        with server(db, self.day + 'T09:00:00+02:00') as (url,):
            self.open(url)
            assert self.read()['slot'] == self.slot
            issued = self.transfer('issue')
            assert all(l['outside'] == l['held'] for l in issued['lines'])
        with server(db, self.day + 'T19:00:00+02:00') as (url,):
            self.open(url)
            assert self.read()['version'] == issued['version']
            returned = self.transfer('return')
            assert all(not l['outside'] and l['toCheck'] == l['held'] for l in returned['lines'])
            scenario = {'asOf': self.day}
            stock = self.call('lager', action='read', scenario=scenario)
            # DEV seed requires a new inspection after two rentals per device.
            events = []
            for line in returned['lines']:
                article = line['id']
                part = next(p for p in stock['scenario']['stock'][article] if p['id'] == line['part'])
                if part['checkStatus'] == 'Nutzungsgrenze erreicht':
                    events.append(dict(id=self.ref+'-'+part['id'], articleId=article, part=part['id'],
                                       date=self.day, kind='inspect', result='pass'))
            if events:
                self.press('[data-do=check]')
                self.press('#pickAll')
                self.dialog.locator('#inspection').fill('DEV fällige Prüfung')
                self.press('#saveSelection')
                expect(self.dialog.locator('#feedback')).not_to_be_empty()
                assert self.read() == returned
                self.press('#cancelSelection')
                self.call('lager', action='write', events=events, scenario=scenario)
            self.transfer('check')
            self.transfer('release')
            stock = self.call('lager', action='read', scenario=scenario)
            assert stock['summary']['mat']['total'] == 12 and stock['summary'][self.model]['total'] == 1
            assert not self.errors, self.errors
            self.context.close()


def audit(db, cases, final=False):
    """Read back authoritative rows, including local transport records and journal."""
    file, env = db
    query = """
    import {DatabaseSync} from 'node:sqlite'
    const file = process.argv[1]
    const sql = file === 'innodb'
    const db = sql ? await (await import('./dev/innodb/local.mjs')).connection()
                   : new DatabaseSync(file,{readOnly:true})
    const data = {}
    try {
      for (const [table,fields] of Object.entries({
        business:'body',local_calendar:'body',dis_orders:'body',local_mail:'body',
        booking_objects:'object_key,body',events:'body',dis_log:'ref,request'
      })) {
        const query = 'SELECT '+fields+' FROM '+table
        const rows = sql ? (await db.query(query))[0] : db.prepare(query).all()
        data[table] = rows.map(row=>Object.fromEntries(
          Object.entries(row).map(([k,v])=>[k,String(v)])))
      }
      console.log(JSON.stringify(data))
    } finally { if(sql) await db.end(); else db.close() }
    """
    raw = json.loads(subprocess.check_output([NODE, '--input-type=module', '-e', query, file], env=env))
    records = {r['object_key']: json.loads(r['body']) for r in raw.pop('booking_objects')
               if r['object_key'].startswith(('test/orders/', 'test/holds/', 'dev/'))}
    log = raw.pop('dis_log')
    tables = {name: [json.loads(row['body']) for row in rows] for name, rows in raw.items()}
    for name in ('business', 'dis_orders', 'local_calendar'):
        assert len(tables[name]) == 6
    for case in cases:
        ref = case.ref
        def single(name):
            row, = [r for r in tables[name] if r['ref'] == ref]
            return row
        business = single('business')
        for record in [business, single('dis_orders'), single('local_calendar')]:
            assert record['model'] == case.model and record['status'] == 'booked'
            assert record['slot'] == case.slot and record['version'] == (7 if final else 3)
        assert business['originalClock']['dueAt'] == DUE
        order, = [r for k, r in records.items() if k.startswith('test/orders/') and r['reference'] == ref]
        assert order['status'] == 'gebucht' and order['disposition'] == business
        assert order['review']['clock']['receivedAt'] == epoch(NOW)
        assert order['review']['clock']['dueAt'] == DUE
        assert sum(r['reference'] == ref for r in records['test/holds/'+case.slug]['entries']) == 1
        event = records['dev/calendar/'+ref]
        assert event['slot'] == case.slot and event['start']['date'] == case.day
        assert sum(k.startswith('dev/mail/') and ref in k for k in records) == 2
        assert sum(k.startswith('dev/reminder/'+ref+'/') for k in records) == 1
        assert sorted(m['action'] for m in tables['local_mail'] if m['ref'] == ref) == ['confirm', 'plan']
        expected = ['reserve', 'plan', 'confirm']
        if final:
            expected.extend(['issue', 'return', 'check', 'release'])
        assert sorted(json.loads(r['request'])['action'] for r in log if r['ref'] == ref) == sorted(expected)
        assert {line['id']: line['held'] for line in business['items']} == case.items
        for line in business['items']:
            for key in ('issued', 'returned', 'checked', 'cleared'):
                assert line[key] == (line['held'] if final else 0)
    assert not any(k.startswith('dev/payment/') for k in records)
    uses = [r for r in tables['events'] if r['kind'] == 'hireUse']
    assert len(uses) == (12 if final else 0)
    print('SQL', 'returned' if final else 'booked', '6/6 references and local effects OK', flush=True)


def run(engine):
    with tempfile.TemporaryDirectory() as tmp, database(engine, Path(tmp)) as db, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        print(engine, browser.version, subprocess.check_output([NODE, '-v'], text=True).strip(), flush=True)
        cases = []
        with server(db) as (url, shop):
            configure(browser, url)
            for i, (model, slug) in enumerate(zip('MPC', ['mini-zirkus', 'partyburg', 'clown-standard'])):
                for delivery in (False, True):
                    day = '2027-06-' + str(10 + 7*i + int(delivery))
                    case = Rental(browser, model, slug, delivery, day)
                    case.book(url, shop)
                    print(day, model, 'delivery' if delivery else 'pickup', 'booked, warehouse OK', flush=True)
                    cases.append(case)
        assert len({c.ref for c in cases}) == 6
        audit(db, cases)
        for case in cases:
            case.handover(db)
            print(case.day, 'issue, restart, return, check, release OK', flush=True)
        audit(db, cases, final=True)
        browser.close()


if __name__ == '__main__':
    run(sys.argv[1] if len(sys.argv) > 1 else 'innodb')
