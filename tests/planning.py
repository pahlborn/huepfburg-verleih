"""Offline smoke tests. All web requests are intercepted in disposable Chromium contexts."""
import json
import os
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://pahlborn.github.io/huepfburg-verleih/'
NAMES = {s + '.html' for s in ('einkauf-eu', 'zubehoer-eu', 'merkliste', 'korb', 'vergleich', 'wettbewerb')}
FAV, ASSIGN, CART = 'hb-merkliste-v1', 'hb-merkliste-assign-v1', 'hb-korb-v1'


def build(target):
    for script in ('scripts/deploy-pages.sh', 'einkauf/tools/publish_static.sh'):
        cmd = ['bash', str(ROOT / script), str(target)]
        if target.exists():
            assert subprocess.run(cmd, capture_output=True).returncode != 0
            assert (target / 'index.html').read_text() == 'sentinel'
            target = target.parent / 'second'
            cmd[-1] = str(target)
        subprocess.run(cmd, check=True)
        assert {file.name for file in target.iterdir()} == NAMES
        for file in target.iterdir():
            assert file.is_file() and not file.is_symlink()
            html = file.read_text()
            assert html.count('<meta name="robots" content="noindex">') == 1
            assert not re.search(r'claude\.ai|kalendercodes\.html|/_next/|/huepfburg-verleih/', html)
            assert not re.search(r'-----BEGIN .*PRIVATE KEY|\b(?:live|test)_[a-zA-Z0-9]{16,}|mailto:|[?&][fgk]=[a-z0-9]', html)
        if target.name == 'first':
            (target / 'index.html').write_text('sentinel')
    for name in NAMES:
        assert (target / name).read_bytes() == (target.parent / 'first' / name).read_bytes()
    return target


def check(browser, folder, leaflet=None):
    errors = []
    context = browser.new_context(service_workers='block', locale='de-DE')

    def intercept(route):
        url = route.request.url
        name = urlsplit(url).path.split('/')[-1]
        if url.split('?')[0] == BASE + name and name in NAMES:
            return route.fulfill(path=folder / name, content_type='text/html; charset=utf-8')
        if leaflet and url.startswith('https://unpkg.com/leaflet@1.9.4/dist/') and name in ('leaflet.css', 'leaflet.js'):
            return route.fulfill(path=leaflet / name, headers={'Access-Control-Allow-Origin': '*'})
        return route.abort()

    context.route('**/*', intercept)
    page = context.new_page()
    page.set_default_timeout(4000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    for name in sorted(NAMES):
        page.goto(BASE + name)
        links = page.locator('nav a').evaluate_all('(links) => links.map(a=>a.getAttribute("href"))')
        assert len(links) == 6 and set(links) == NAMES, (name, links)
        assert page.locator('nav a[aria-current="page"]').get_attribute('href') == name

    def go(name):
        page.locator(f'nav a[href="{name}.html"]').click()
        page.wait_for_url(BASE + name + '.html')

    def select():
        button = page.locator('#list .fav').first
        key = button.get_attribute('data-fk')
        button.click()
        assert key in stored(FAV)
        return key

    def stored(key):
        return page.evaluate('key=>JSON.parse(localStorage.getItem(key))', key)

    def number(selector):
        return float(re.sub(r'[^0-9,]', '', page.locator(selector).inner_text()).replace(',', '.'))

    # Legacy links with synthetic IDs, even when the items are no longer in the catalogue.
    page.goto(BASE + 'merkliste.html?f=old1.old2.old3&g=old2:old1~old3')
    assert set(stored(FAV)) == {'old1', 'old2', 'old3'}
    assert stored(ASSIGN) == {'old2': ['old1', 'old3']}
    page.goto(BASE + 'korb.html?k=old1:3,old2:2')
    assert stored(CART) == {'old1': 3, 'old2': 2}
    page.reload()
    assert stored(CART)['old1'] == 3
    go('einkauf-eu')
    castle = select()
    page.goto(BASE + 'zubehoer-eu.html#geblaese')
    assert page.locator('#tab-geblaese').get_attribute('aria-selected') == 'true'
    accessory = select()
    go('merkliste')
    page.locator(f'[data-acc="{accessory}"][data-castle="{castle}"]').click()
    page.reload()
    assert stored(ASSIGN)[accessory] == [castle]
    fav_link = page.input_value('#share-url')
    assert '?f=' in fav_link and '&g=' in fav_link
    page.click('#korb-all')
    go('korb')
    page.click(f'[data-step="1"][data-fk="{castle}"]')
    page.reload()
    assert stored(CART) == {castle: 2, accessory: 1, 'old1': 3, 'old2': 2}
    prices = page.evaluate('keys => keys.map(k=>BY_FK.get(k).pn)', [castle, accessory])
    assert all(prices)
    net = 2 * prices[0] + prices[1]
    assert abs(number('#sumtable tr:nth-last-child(3) td:last-child') - net) < .006
    shipping = number('#sumtable tr:nth-last-child(4) td:last-child')
    assert abs(number('#sumtable .big td:last-child') - (net * 1.19 + shipping)) < .006
    cart_link = page.input_value('#share-url')
    assert '?k=' in cart_link
    # Merge legacy links with an unrelated synthetic entry and a higher existing quantity.
    other = context.new_page()
    other.goto(BASE + 'merkliste.html')
    other.evaluate('entries=>{for(const [k,v] of Object.entries(entries))localStorage.setItem(k,JSON.stringify(v))}',
                   {FAV: ['dummy'], ASSIGN: {'dummy': ['other']}, CART: {'dummy': 7, castle: 4}})
    other.goto(fav_link)
    other.goto(cart_link)
    other.reload()
    assert set(stored(FAV)) == {'dummy', castle, accessory}
    assert stored(ASSIGN) == {'dummy': ['other'], accessory: [castle]}
    assert stored(CART) == {'dummy': 7, castle: 4, accessory: 1, 'old1': 3, 'old2': 2}
    other.close()
    go('wettbewerb')
    assert page.locator('#strip circle title').count() > 0
    count = int(page.inner_text('#k-count'))
    page.check('#f-clown')
    assert 0 < int(page.inner_text('#k-count')) < count
    page.click('#f-reset')
    assert int(page.inner_text('#k-count')) == count
    go('vergleich')
    assert page.locator('#gruppen tr').count() > 1
    assert page.locator('#map .leaflet-marker-icon').count() > 0 if leaflet else page.is_disabled('#zonen')
    page.select_option('#uebergabe', 'selbst')
    page.select_option('#paket', '')
    for days, field in [('1', '#p-we'), ('2', '#p-paket')]:
        page.select_option('#zeit', days)
        assert number('#r-wir .sum span:last-child') == float(page.input_value(field))
    assert page.inner_text('#verdict').strip()
    assert not errors, errors
    context.close()
    print('OK: 6 Seiten, 36 Menüziele, Auswahl, Zuordnung, Korb, Summen, Links, Vergleiche, Leaflet:', bool(leaflet))


if __name__ == '__main__':
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        directory = build(Path(tmp) / 'first')
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        print(chromium.version)
        check(chromium, directory)
        if os.getenv('LEAFLET_DIST'):
            check(chromium, directory, Path(os.environ['LEAFLET_DIST']))
        chromium.close()
