"""Reproduce the five #43 R1 reports on R01 and verify R02 with identical input."""
import os
import sys
from io import BytesIO
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image


def exercise(browser, path, old, target):
    page = browser.new_page(viewport=dict(width=360, height=780), has_touch=True, offline=True,
                            locale='de-DE', timezone_id='Europe/Berlin')
    page.set_default_timeout(3500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append(r.url) if not r.url.startswith('file:') else None)
    loc = page.locator
    act = lambda name: loc('[data-action='+name+']').tap()
    field = lambda name: loc('.lform [name='+name+']')
    send = loc('.lform [type=submit]')
    mat = loc('.stock-row[data-id=mat]')
    card = loc('.overview')
    text = lambda: loc('main').inner_text()

    def start():
        page.goto(Path(path).resolve().as_uri())
        loc('[data-case=R6]').wait_for()

    def save(case, full=False):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.wait_for_timeout(300)  # let Chromium clear the tap highlight
        img = Image.open(BytesIO(page.screenshot(full_page=full)))
        img.save(target / (case+('-r01' if old else '-r02')+'.webp'), lossless=True)

    def apply():
        send.tap()
        loc('[data-preview]').wait_for()
        send.tap()
        loc('.success').wait_for()

    def period(day):
        if not loc('.dates').evaluate('e=>e.open'):
            loc('.dates summary').tap()
        for key, suffix in [('from','T08:00'),('to','T20:00'),('asOf','')]:
            loc('[name='+key+']').fill('2027-06-'+day+suffix)
        loc('#period button').tap()

    start()
    loc('[data-case=R1]').tap()
    card.tap()
    act('inspection')
    field('date').fill('2027-06-11')
    field('due').fill('2027-12-11')
    apply()
    act('back')
    loc('#query').fill('Z-01')
    page.evaluate('scrollTo(0,0)')
    save('a', True)
    for day in ['10','11','10']:
        period(day)
        if day=='10':
            assert ('5 Stück fehlen' if old else '0 frei · keine Fehlmenge') in card.inner_text()
            assert mat.locator('.metric').last.inner_text().endswith('11' if old else '0')
        else:
            assert 'Kein Engpass' in card.inner_text()
            card.tap()
            assert '11.12.2027' in text()
            act('back')
    print('a', 'OK')

    start()
    act('new')
    field('mode').select_option('single')
    field('initial').check()
    for k,v in dict(name='Messgerät', number='A-100', inventory='ABC', site='Halle', place='A').items():
        field(k).fill(v)
    apply()
    act('move')
    field('movement').select_option('correction')
    field('qty').fill('1')
    field('reason').fill('Inventur')
    send.tap()
    save('b')
    if old:
        send.tap()
        assert 'Inventur' in text()
    else:
        assert 'Zugang' in loc('#lf-error').inner_text() and not loc('[data-preview]').is_visible()
        field('movement').select_option('in')
        field('inventory').fill('ABC')
        send.tap()
        assert 'vergeben' in loc('#lf-error').inner_text()
        field('inventory').fill('DEF')
        apply()
        assert 'DEF' in text() and 'Bestand 1 Stück' in text()
    print('b', 'OK')

    start()
    loc('[data-id=wind]').tap()
    act('state')
    field('state').select_option('retired')
    apply()
    assert 'Bestanden' in text() and 'Ausgemustert' in text()
    act('back')
    loc('#criterion').select_option('check')
    assert loc('[data-id=wind]').count()==int(old) and loc('[data-id=cable]').count()==1
    page.evaluate('scrollTo(0,0)')
    save('c', True)
    print('c', 'OK')

    start()
    for key, status, date in [('cable','Überfällig','09.12.2026'),('wind','Am Stichtag fällig','10.12.2026')]:
        loc('[data-id='+key+']').tap()
        assert status in text() and 'Frei 0' in text()
        assert ('Einsatzbereit' in text())==old
        if not old:
            assert 'Technischer Zustand · Funktionsfähig' in text() and date in text()
        if key=='cable':
            save('d', True)
        act('back')
    card.tap()
    act('state')
    field('state').select_option('repair')
    apply()
    act('back')
    assert '5 Stück fehlen' in card.inner_text()
    assert mat.locator('.metric').last.inner_text().endswith('11')
    if not old:
        assert 'Erster Engpass' in card.inner_text() and 'Größte Fehlmenge' in mat.inner_text()
    print('d', 'OK')

    start()
    card.tap()
    act('move')
    field('reason').fill('Einkauf')
    send.tap()
    save('e')
    lines = send.evaluate("""el=>{const r=document.createRange(); r.selectNodeContents(el);
                                return r.getClientRects().length}""")
    box = send.bounding_box()
    print('e', round(box['width']), 'px', lines, 'lines')
    assert lines==(4 if old else 1)
    if not old:
        assert box['width']>=300 and box['y']+box['height']<=780
        for _ in range(3):
            page.keyboard.press('Tab')
        assert send.evaluate("el=>el===document.activeElement && el.matches(':focus-visible')")
        page.keyboard.press('Enter')
        assert 'Einkauf' in text()
    assert not errors, errors
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 env={**os.environ,'LANG':'de_DE.UTF-8','LC_ALL':'de_DE.UTF-8'},
                                 args=['--lang=de-DE'])
    out = Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    for index in (1, 2):
        print(sys.argv[index])
        exercise(browser, sys.argv[index], index==1, out)
    browser.close()
