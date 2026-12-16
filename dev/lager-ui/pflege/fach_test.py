"""Browser acceptance with the combined journal and built HTML, isolated per case."""
from contextlib import contextmanager
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

DAY = '2027-06-10'
START = Path(__file__).with_name('start.mjs').resolve()


@contextmanager
def session(browser, mode='beispiel', width=360):
    with TemporaryDirectory() as work:
        service = subprocess.Popen(['node', str(START), mode, '0', str(Path(sys.argv[1]).resolve())],
                                   cwd=work, stdout=subprocess.PIPE, text=True,
                                   env={**os.environ, 'LAGER_ROLE': 'owner'})
        try:
            service.stdout.readline()
            url = service.stdout.readline().strip()
            assert url.startswith('http://127.0.0.1:')
            page = browser.new_page(viewport=dict(width=width, height=780), has_touch=True,
                                    locale='de-DE', timezone_id='Europe/Berlin')
            page.set_default_timeout(4000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('request', lambda r: None if r.url.startswith(url+'/') else errors.append(r.url))
            page.goto(url)
            page.wait_for_selector('[data-action=new]')
            yield UI(page)
            assert not errors, errors
            page.close()
        finally:
            service.terminate()
            service.wait()


class UI:
    def __init__(self, page):
        self.page = page
        self.loc = page.locator
        self.send = self.loc('dialog [type=submit]')
        self.card = self.loc('.overview')

    def check(self):
        assert self.page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert self.page.evaluate("""[...document.querySelectorAll('button,dialog[open]')]
          .every(e=>e.scrollWidth<=e.clientWidth+1)""")

    def text(self):
        return self.loc('main').inner_text()

    def row(self, key):
        return self.loc('.stock-row[data-id="'+key+'"]')

    def action(self, key):
        self.loc('[data-action='+key+']').tap()

    def form(self, key, **values):
        self.action(key)
        for k, v in values.items():
            f = self.loc('dialog [name='+k+']')
            if f.evaluate('e=>e.tagName') == 'SELECT':
                f.select_option(v)
            else:
                f.fill(str(v))
        self.check()

    def save(self, key, **values):
        self.form(key, **values)
        self.send.click()
        self.loc('[data-preview], #lf-error:not(:empty)').filter(visible=True).first.wait_for()
        assert not self.loc('#lf-error').inner_text(), self.loc('#lf-error').inner_text()
        self.check()
        self.send.click()
        self.loc('dialog').wait_for(state='detached')
        self.loc('.success:not(:empty)').wait_for()

    def scenario(self, case, article=None, qty=1):
        self.loc('[name=example]').select_option(case)
        if article:
            self.loc('[name=article]').select_option(article)
            self.loc('#simulation [name=qty]').fill(str(qty))
        return self.submit('#simulation')

    def submit(self, form):
        with self.page.expect_response('**/api/lager') as reply:
            self.loc(form+' button').tap()
        data = reply.value.json()
        assert data['ok'], data
        self.loc('#app:not([inert])').wait_for()
        self.check()
        return data

    def journal(self, events=None, **extra):
        data = self.page.evaluate("""async ([events,scenario])=>{
            const res=await fetch('/api/lager',{method:'POST',headers:{'Content-Type':'application/json'},
              body:JSON.stringify({action:events?'write':'read',scenario,events})})
            return res.json()
        }""", [events, dict(asOf=DAY, **extra)])
        assert data['ok'], data
        return data


def overview(ui, width):
    ui.check()
    for item in ['Unbekannt', 'Kein Bestand', 'Defekt', 'Am Stichtag fällig', 'Überfällig']:
        assert item in ui.text(), item
    ui.scenario('R1')
    assert '0 frei · keine Fehlmenge' in ui.card.inner_text()
    ui.scenario('R6')
    assert '1 Stück fehlt' in ui.card.inner_text()
    ui.loc('#query').fill('matte')
    ui.loc('#criterion').select_option('short')
    row = ui.loc('.stock-row')
    assert row.count() == 1
    row.focus()
    y = ui.page.evaluate('scrollY')
    ui.page.keyboard.press('Enter')
    ui.check()
    for part in ['11:00–14:00', 'Mini-Zirkus (5)', 'Partyburg (6)', 'Ausfall 1', 'Defekt', 'Fehlmenge 1']:
        assert part in ui.loc('.gap').inner_text(), part
    ui.loc('[data-action=back]').press('Enter')
    assert ui.loc('#query').input_value() == 'matte' and ui.loc('#criterion').input_value() == 'short'
    assert ui.page.evaluate('scrollY') == y and row.evaluate('e=>e===document.activeElement')
    assert row.evaluate("e=>getComputedStyle(e).outlineStyle!='none'")
    row.tap()
    ui.form('edit', name='Abbruch')
    ui.send.tap()
    ui.loc('[data-preview]').wait_for()
    ui.loc('[data-close]').tap()
    assert 'Abbruch' not in ui.text()
    ui.save('location', qty0=7, qty1=4)
    assert '4 × Anhänger' in ui.text()
    ui.action('back')
    ui.loc('#criterion').select_option('all')
    ui.loc('#query').fill('')
    print('U01–04 R1/R6 Detail, Fokus, Abbruch, Lagerplatz', width)


def sets(ui):
    for model, mats in zip('MPC', (5, 6, 6)):
        for extra in ('', 'S1', 'S2'):
            data = ui.scenario(model+'-'+extra)
            need = {r['id']: r['need'] for r in data['preview']['rows']}
            assert need['mat'] == (mats if extra else 0) and need['vest'] == (2 if extra else 0), need
            assert ('Fallschutzmatte · '+str(mats) in ui.text()) == bool(extra)
            assert ('Warnweste · 2' in ui.text()) == bool(extra)
            if extra == 'S2':
                assert need['water'] is None and 'ungeklärt' in ui.text(), need
    # Replay the old LAG-07-S selection and the equivalent case without an offer.
    for offers in ([], ['S2']):
        old = ui.journal(request=dict(ref='LAG-07-S', selection=dict(model='M', version=1,
                         offers=offers, surface='hartflaeche' if offers else 'rasen')))
        assert next(r for r in old['preview']['rows'] if r['id'] == 'vest')['need'] == 2
    # The UI selects one set. Carry its actual vest demand over as an existing
    # commitment and request a second set in the same window via the service.
    start, end = data['scenario']['from'], data['scenario']['to']
    first = {'from': start, 'to': end, 'ref': 'C-S2', 'items': [dict(id='vest', qty=need['vest'])]}
    second = dict(ref='M-S1', selection=dict(model='M', version=3, offers=['S1'], surface='rasen'))
    both = ui.journal(bindings=[first], request=second, **{'from': start, 'to': end})
    segment = next(r for r in both['preview']['rows'] if r['id'] == 'vest')['segments'][0]
    assert segment['bound'] == segment['need'] == 2 and segment['missing'] == 0
    print('K01 GA-03 9 Kombinationen, historisch, 2 + 2 zeitgleich')


def minimum(ui):
    data = ui.scenario('MIN')
    assert data['summary']['reserve']['free'] == 7
    ui.row('reserve').tap()
    assert not ui.loc('.minimum-note').count(), ui.text()
    ui.save('state', part='one', state='defect', reason='Schaden')
    assert '11' in ui.loc('.minimum-note').inner_text()
    ui.page.reload()
    ui.scenario('MIN')
    ui.loc('#criterion').select_option('warning')
    assert '11' in ui.row('reserve').locator('.minimum-note').inner_text()
    assert ui.row('reserve').count() and 'Engpass' not in ui.row('reserve').inner_text()
    ui.row('reserve').tap()
    ui.save('edit', minimum='')
    assert not ui.loc('.minimum-note').count(), ui.text()
    ui.save('edit', minimum=12)
    ui.save('state', part='one', state='ready', reason='Repariert')
    assert '11' in ui.loc('.minimum-note').inner_text()
    assert ui.journal()['summary']['reserve']['ready']==11
    ui.save('inspection')
    assert not ui.loc('.minimum-note').count(), ui.text()
    assert ui.journal()['summary']['reserve']['ready'] == 12
    print('MIN-01 12/11/12')


def search(ui, rule):
    fields = dict(name='Gerät', number='A1', unit='Stück', mode='single', kind='Messgerät', inspection=rule)

    def event(key, kind, **values):
        return dict(id=key, kind=kind, articleId='dev1', date=DAY, **values)

    ui.journal([event('a', 'article', fields=fields),
                event('b', 'in', part='p', inventory='INV-777', qty=1, reason='Eingang'),
                event('c', 'inspect', part='p', result='pass')])
    for n in range(3):
        if n:
            ui.journal([event('use'+str(n), 'use', part='p', issued=True, start=DAY, end=DAY)])
        ui.page.reload()
        data = ui.scenario('extra', 'dev1')
        ui.loc('#query').fill('INV-777')
        assert ui.loc('.stock-row').count() == 1
        part = data['scenario']['stock']['dev1'][0]
        assert part['id'] == 'p' and part['inventory'] == 'INV-777'
        if rule and rule.get('uses'):
            assert part['uses'] == n
            assert data['summary']['dev1']['free'] == int(n < 2)
            assert ui.row('dev1').locator('.metric').nth(1).inner_text().endswith(str(int(n < 2)))
        ui.row('dev1').tap()
        ui.save('edit', name='Gerät '+str(n))
        actual = ui.journal()
        assert actual['catalog']['articles'][0]['inspection'] == rule
        assert actual['scenario']['stock']['dev1'][0] == part
    print('K02/K03 Suche, Namensänderung, erneutes Lesen 0/1/2', rule)


def empty(ui):
    assert not ui.loc('.stock-row').count()
    for name, qty in [('Windmesser', 1), ('Warnweste', 2), ('Matte', 6)]:
        ui.save('new', name=name, number='A'+str(qty), target=qty,
                mode='single' if qty == 1 else 'bulk', policy='free' if qty == 1 else 'unknown')
        data = ui.journal()
        key = data['catalog']['articles'][-1]['id']
        s = data['summary'][key]
        assert s['target'] == qty and s['total'] is None and s['minimum'] is None
        assert s['free'] is None and not [m for m in data['movements'] if m['articleId'] == key]
        if qty == 1:
            assert 'Prüffrei' in ui.text()
            ui.save('zero')
            assert ui.journal()['summary'][key]['total'] == 0
            ui.save('move', inventory='ABC', reason='Einkauf')
            ui.action('back')
            ui.scenario('extra', key, 2)
            assert 'Windmesser' in ui.card.inner_text() and '1 Stück fehlt' in ui.card.inner_text()
            ui.card.tap()
            ui.form('move', movement='correction', qty=1, reason='Inventur')
            ui.send.tap()
            assert 'Zugang' in ui.loc('#lf-error').inner_text() and not ui.loc('[data-preview]').is_visible()
            ui.loc('dialog [name=movement]').select_option('in')
            ui.loc('dialog [name=inventory]').fill('ABC')
            ui.send.tap()
            ui.loc('#lf-error:not(:empty)').wait_for()
            assert 'vergeben' in ui.loc('#lf-error').inner_text()
            ui.loc('[data-close]').tap()
            ui.save('move', inventory='DEF', reason='Einkauf')
            assert ui.journal()['summary'][key]['total'] == 2
        else:
            assert 'Ungeklärt' in ui.text()
        ui.action('back')
    print('K04 GA-04 R1b Leerstart, Engpass, Planwerte, Nummern')


def future(ui):
    ui.scenario('R1')
    ui.card.tap()
    ui.save('inspection', date='2027-06-11')
    assert '11.12.2027' not in ui.text()
    ui.action('back')
    for day in ['10', '11', '10']:
        if not ui.loc('.dates').evaluate('e=>e.open'):
            ui.loc('.dates summary').tap()
        for key, suffix in [('from', 'T08:00'), ('to', 'T20:00'), ('asOf', '')]:
            ui.loc('#period [name='+key+']').fill('2027-06-'+day+suffix)
        ui.submit('#period')
        if day == '10':
            assert '0 frei · keine Fehlmenge' in ui.card.inner_text()
            assert ui.row('mat').locator('.metric').last.inner_text().endswith('0')
        ui.row('mat').tap()
        assert ('11.12.2027' in ui.text()) == (day == '11')
        ui.action('back')
    print('R1a Datum 10/11/10')


def states(ui):
    for key, status, date in [('cable', 'Überfällig', '09.12.2026'), ('wind', 'Am Stichtag fällig', '10.12.2026')]:
        ui.row(key).tap()
        assert status in ui.text() and 'Frei 0' in ui.text()
        assert 'Technischer Zustand · Funktionsfähig' in ui.text() and date in ui.text()
        if key == 'wind':
            ui.save('state', state='retired', reason='Ersatz')
            assert 'Bestanden' in ui.text() and 'Ausgemustert' in ui.text()
        ui.action('back')
    ui.loc('#criterion').select_option('check')
    assert not ui.row('wind').count() and ui.row('cable').count() == 1
    ui.loc('#criterion').select_option('all')
    ui.card.tap()
    ui.save('state', state='repair', reason='Schaden')
    ui.action('back')
    assert '5 Stück fehlen' in ui.card.inner_text()
    assert ui.row('mat').locator('.metric').last.inner_text().endswith('11')
    assert 'Erster Engpass' in ui.card.inner_text() and 'Größte Fehlmenge' in ui.row('mat').inner_text()
    print('R1c/d Ausmusterung, Prüffilter, erster und größter Engpass')


def buttons(ui):
    ui.card.tap()
    ui.form('move', qty=1, reason='Einkauf')
    ui.send.tap()
    ui.loc('[data-preview]').wait_for()
    lines = ui.send.evaluate("""el=>{const r=document.createRange(); r.selectNodeContents(el);
                                return r.getClientRects().length}""")
    box = ui.send.bounding_box()
    assert lines == 1 and box['width'] >= 300 and box['y']+box['height'] <= 780, box
    for _ in range(3):
        ui.page.keyboard.press('Tab')
    assert ui.send.evaluate("el=>el===document.activeElement && el.matches(':focus-visible')")
    ui.page.keyboard.press('Enter')
    ui.loc('dialog').wait_for(state='detached')
    assert 'Einkauf' in ui.text()
    print('R1e Touch, Fokus, Enter', round(box['width']), 'px', lines, 'Zeile')


def main(browser):
    for test in (sets, minimum, future, states, buttons):
        with session(browser) as ui:
            test(ui)
    with session(browser, 'leer') as ui:
        empty(ui)
    for rule in [dict(days=30), dict(months=6), dict(uses=2, count='rental'), None,
                 dict(days=20, uses=2, count='day', fixedAllowed=True, fixed=True, reminders=[14, 7])]:
        with session(browser, 'leer') as ui:
            search(ui, rule)
    for width in (360, 768, 1024, 1366):
        with session(browser, width=width) as ui:
            overview(ui, width)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        main(browser)
        browser.close()
