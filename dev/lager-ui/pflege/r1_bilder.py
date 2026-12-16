"""R1 visual probes. Run on each paired tree with built HTML, output directory and before|after."""
from io import BytesIO
import os
from pathlib import Path
import sys
from PIL import Image
from playwright.sync_api import sync_playwright
from fach_test import DAY, session

out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
variant = sys.argv[3]
assert variant in ('before', 'after')
before = variant == 'before'


def picture(ui, name):
    ui.check()
    ui.page.wait_for_timeout(300)
    image = Image.open(BytesIO(ui.page.screenshot()))
    image.save(out / (name + '-' + variant + '.webp'), lossless=True)


def article(index=1):
    return dict(id='a'+str(index), articleId='item'+str(index), date=DAY, kind='article',
                fields=dict(name='Windmesser '+str(index), number='Z-'+str(index),
                            kind='Zubehör', unit='Stück', mode='bulk', inspection=None))


def inventory(ui):
    ui.journal([article(),
                dict(id='in1', articleId='item1', date=DAY, kind='in', part='p', qty=1, reason='Zugang'),
                dict(id='out1', articleId='item1', date='2027-06-11', kind='out', part='p', qty=-1, reason='Verkauf')])
    ui.page.reload()
    ui.loc('.dates summary').tap()
    for field, hour in [('from', '08'), ('to', '20')]:
        ui.loc('#period [name='+field+']').fill('2027-06-11T'+hour+':00')
    ui.submit('#period')
    ui.loc('.dates summary').tap()
    ui.page.evaluate('scrollTo(0,0)')
    status = ui.row('item1').locator('.condition').inner_text()
    print('B1', status)
    assert status == ('Voll belegt' if before else 'Kein Bestand im Mietzeitraum')
    picture(ui, 'b1')


def lost(ui):
    ui.journal([article()])
    ui.page.reload()
    ui.row('item1').tap()
    ui.form('move', reason='Einkauf', qty=1)
    ui.send.tap()
    ui.loc('[data-preview]').wait_for()

    def intercept(route):
        if route.request.post_data_json['action'] == 'write':
            assert route.fetch().json()['status'] == 'saved'
            route.abort()
        else:
            route.continue_()
    ui.page.route('**/api/lager', intercept)
    ui.send.tap()
    ui.loc('#lf-error:not(:empty)').wait_for()
    ui.send.tap()
    ui.loc('dialog [data-close]').tap()
    note = ui.loc('.pflege-note:visible').first
    role = note.get_attribute('role')
    bg = note.evaluate('e=>getComputedStyle(e).backgroundColor')
    print('B2', role, bg, note.inner_text())
    assert (role == 'status' and bg == 'rgb(215, 240, 229)') if before else (
        role == 'alert' and bg != 'rgb(215, 240, 229)' and not ui.loc('.success:visible').count())
    assert 'unbestätigt' in note.inner_text()
    if not before:
        assert note.get_attribute('aria-atomic')=='true' and 'alert' in note.aria_snapshot()
    assert len(ui.journal()['movements'])==1
    picture(ui, 'b2')


def focus(ui):
    ui.journal([article(i) for i in range(1, 21)])
    ui.page.reload()
    ui.loc('#criterion').select_option('unknown')
    row = ui.loc('.stock-row').last
    ui.page.evaluate('scrollTo(0,document.documentElement.scrollHeight)')
    original = ui.page.evaluate('scrollY')
    row.press('Enter')
    ui.loc('[data-action=back]').press('Enter')
    assert row.evaluate('e=>e===document.activeElement')
    assert abs(ui.page.evaluate('scrollY') - original) < 1
    row.press('Enter')
    ui.save('zero')
    ui.loc('[data-action=back]').press('Enter')
    pos = ui.page.evaluate("""()=>{
        const e=document.activeElement, r=e.getBoundingClientRect()
        return [e.id,r.top,r.bottom,document.querySelector('.mast').getBoundingClientRect().bottom,innerHeight]
    }""")
    print('Focus', pos)
    key, top, bottom, head, height = pos
    assert key == 'query' and (head <= top and bottom <= height) != before
    picture(ui, 'focus')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 env={**os.environ,'LANG':'de_DE.UTF-8','LC_ALL':'de_DE.UTF-8'},
                                 args=['--lang=de-DE'])
    print(browser.version)
    for probe in (inventory, lost, focus):
        with session(browser, mode='leer') as ui:
            probe(ui)
    browser.close()
