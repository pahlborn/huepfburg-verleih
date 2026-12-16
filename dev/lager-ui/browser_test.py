"""Offline U01–U04. Optional argument 2 saves R6 full-page references."""
from io import BytesIO
from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright


def exercise(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), offline=True,
                            locale='de-DE', has_touch=True, timezone_id='Europe/Berlin')
    page.set_default_timeout(3000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append(r.url) if not r.url.startswith('file:') else None)
    page.goto(Path(sys.argv[1]).resolve().as_uri())
    loc = page.locator
    text = lambda: loc('main').inner_text()
    action = lambda key: loc('[data-action='+key+']').click()
    field = lambda key: loc('.lform [name='+key+']')
    send = loc('.lform button[type=submit]')

    def check_size():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate("""[...document.querySelectorAll('button,dialog[open]')]
          .every(e=>e.scrollWidth<=e.clientWidth+1)""")

    def confirm(expected):
        send.click()
        assert expected in loc('[data-preview]').inner_text()
        check_size()
        send.click()
        loc('.success').wait_for()

    check_size()
    if len(sys.argv) > 2:
        from PIL import Image
        out = Path(sys.argv[2])
        out.mkdir(parents=True, exist_ok=True)
        Image.open(BytesIO(page.screenshot(full_page=True))).save(out/f'r6-{width}.webp', lossless=True)
    for status in ['Unbekannt','Kein Bestand','Defekt','Am Stichtag fällig','Überfällig']:
        assert status in text()
    loc('[data-case=R1]').tap()
    assert '0 frei · keine Fehlmenge' in text()
    loc('[data-case=R6]').tap()
    assert '1 Stück fehlt' in text()
    loc('#query').fill('matte')
    loc('#criterion').select_option('short')
    row = loc('.stock-row')
    assert row.count() == 1
    row.focus()
    y = page.evaluate('scrollY')
    page.keyboard.press('Enter')
    check_size()
    for part in ['11:00–14:00','Mini-Zirkus (5)','Partyburg (6)','Ausfall 1','Defekt','Fehlmenge 1']:
        assert part in loc('.gap').inner_text()
    loc('[data-action=back]').press('Enter')
    assert loc('#query').input_value() == 'matte' and loc('#criterion').input_value() == 'short'
    assert page.evaluate('scrollY') == y and row.evaluate('e=>e===document.activeElement')
    assert row.evaluate("e=>getComputedStyle(e).outlineStyle!='none'")
    row.tap()
    action('location')
    places = loc('[data-place] input[type=number]')
    places.first.fill('7')
    send.click()
    assert '11' in loc('#lf-error').inner_text()
    places.last.fill('4')
    confirm('7 Stück')
    assert '4 × Anhänger' in text()
    action('move')
    field('movement').select_option('out')
    field('qty').fill('2')
    send.click()
    assert 'Grund' in loc('#lf-error').inner_text()
    field('reason').fill('Aussonderung')
    confirm('Aussonderung')
    assert 'Aussonderung' in text() and 'Bestand 11 Stück' in text()
    action('inspection')
    field('due').fill('2027-06-09')
    send.click()
    assert 'Prüfdatum' in loc('#lf-error').inner_text()
    field('due').fill('2028-06-01')
    confirm('01.06.2028')
    assert '01.06.2028' in text()
    action('state')
    field('state').select_option('repair')
    confirm('In Reparatur')
    assert 'In Reparatur' in text()
    action('back')
    for mode in ['single','bulk']:
        action('new')
        check_size()
        field('mode').select_option(mode)
        field('name').fill('Test <A>')
        field('number').fill('z-01')
        send.click()
        assert 'vergeben' in loc('#lf-error').inner_text()
        field('number').fill('Neu-'+mode)
        field('initial').check()
        field('site').fill('Halle')
        field('place').fill('Regal A')
        if mode == 'single':
            field('inventory').fill('Test-42')
        else:
            field('qty').fill('7')
        field('bought').fill('0189-01-15')
        send.click()
        assert 'Jahreszahl' in loc('#lf-error').inner_text()
        field('bought').fill('2027-06-01')
        field('assign0').check()
        field('purpose0').fill('Reserve')
        confirm('Reserve')
        assert 'Regal A' in text() and 'Reserve' in text()
        action('edit')
        field('name').fill('Abbruch')
        send.click()
        loc('[data-close]').click()
        assert 'Abbruch' not in text()
        action('edit')
        field('name').fill('Gerät '+mode)
        confirm('Gerät '+mode)
        action('back')
        loc('#criterion').select_option(mode)
        loc('#query').fill('Test-42' if mode=='single' else 'Neu-bulk')
        assert row.count()==1 and 'Gerät '+mode in row.inner_text()
    action('reset')
    page.keyboard.press('Escape')
    assert 'Gerät bulk' in text()
    action('reset')
    loc('.reset [value=reset]').click()
    loc('[data-id=wind]').wait_for()
    assert 'Gerät' not in text() and '1 Stück fehlt' in text()
    if not loc('.dates').evaluate('e=>e.open'):
        loc('.dates summary').click()
    loc('[name=from]').fill('2027-12-02T08:00')
    loc('#period button').click()
    assert 'Ende' in loc('#period-error').inner_text()
    loc('[name=to]').fill('2027-12-03T08:00')
    loc('#period button').click()
    assert 'Voll belegt' not in loc('.stock-row[data-id=mat]').inner_text()
    loc('.overview').tap()
    assert 'Überfällig' in text() and '03.12.2027' in text()
    page.reload()
    assert '1 Stück fehlt' in text()
    assert not errors, errors
    page.close()
    print(width, 'U01–U04 OK')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 env={**os.environ,'LANG':'de_DE.UTF-8','LC_ALL':'de_DE.UTF-8'},
                                 args=['--lang=de-DE'])
    print(browser.version)
    for dims in [(360,740),(768,1024),(1024,768),(1366,850)]:
        exercise(browser,*dims)
    browser.close()
