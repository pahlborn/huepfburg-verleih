"""HF-06 N01–N04. Browser geometry and existing article-form draft, no external traffic."""
from datetime import datetime
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT = Path(os.environ.get('HB_HF_EXPORT', 'out')).resolve()
SRC = Path(__file__).resolve().parents[1]
ORIGIN = 'https://booking.invalid'

def serve(route):
    req = route.request
    url = urlsplit(req.url)
    if url.netloc != 'booking.invalid' or req.method != 'GET':
        return route.abort()
    if url.path == '/api/termine':
        return route.fulfill(json=dict(days=[], winter=[], mode='test', directAvailable=True,
            offers=dict(pickup=[], back=[], delivery=[], collection=[])))
    if url.path == '/hf06-fixture':
        return route.fulfill(content_type='text/html', body='''<!doctype html><html lang="de"><main id="root"></main>
<script type="module">import {formular} from '/dev/lager-ui/pflege/formulare.mjs';
window.openDraft = (kind, article) => window.draft = formular(kind, {article, articleId:'hf06', asOf:'2027-05-01'}, document.querySelector('#root'));</script>''')
    if (url.path.startswith('/dev/') and url.path.endswith('.mjs')) or url.path=='/lib/booking-time.mjs':
        path = (SRC / unquote(url.path).lstrip('/')).resolve()
        if (path.is_relative_to(SRC / 'dev') or path==SRC/'lib/booking-time.mjs') and path.is_file():
            return route.fulfill(content_type='text/javascript', path=path)
    path = (ROOT / unquote(url.path).lstrip('/')).resolve()
    if path.is_dir():
        path /= 'index.html'
    return route.fulfill(path=path) if path.is_relative_to(ROOT) and path.is_file() else route.abort()

def layout(browser, width):
    page = browser.new_page(viewport=dict(width=width, height=820), timezone_id='Europe/Berlin',
                            service_workers='block', is_mobile=width<768, has_touch=width<768)
    page.clock.set_fixed_time(datetime.fromisoformat('2027-05-01T10:00:00+02:00'))
    page.route('**/*', serve)
    page.goto(ORIGIN+'/huepfburgen/clown-standard/?datum=2027-08-21#buchung')
    customer = page.get_by_text('Privatperson', exact=True)
    expect(customer).to_be_visible()
    assert customer.evaluate("""el=>{const r=document.createRange();r.selectNodeContents(el);
      const b=el.closest('label').getBoundingClientRect();return [...r.getClientRects()].every(x=>x.left>=b.left && x.right<=b.right)}""")
    page.locator('#field-firstName').fill('HF-Test')
    city = page.locator('#field-deliveryCity')
    city.fill('Haimhausen')
    page.locator('[name=customerType][value=business]').check()
    page.locator('[name=customerType][value=private]').check()
    noise = page.locator('input[name=extras][value=schallschutz]')
    expect(noise).to_have_count(1)
    for el in (city, noise):
        el.scroll_into_view_if_needed()
        el.evaluate('el=>scrollBy(0,el.getBoundingClientRect().bottom-(innerHeight-4))')
        el.press('Shift+Tab')
        page.keyboard.press('Tab')
        expect(el).to_be_focused()
        assert el.evaluate("""el=>{const r=el.getBoundingClientRect(),x=(r.left+r.right)/2;
          return r.top>=0 && r.bottom<=innerHeight && [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(x,y)))}"""), (width,el.bounding_box())
    # Selection and pricing must remain responsive, and the previous fields survive.
    cart = page.locator('aside[aria-labelledby=warenkorb]')
    price = cart.inner_text()
    noise.press('Space')
    expect(noise).to_be_checked()
    assert cart.inner_text()!=price
    noise.press('Space')
    expect(noise).not_to_be_checked()
    assert cart.inner_text()==price
    expect(city).to_have_value('Haimhausen')
    expect(page.locator('#field-firstName')).to_have_value('HF-Test')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if width < 768:
        cta=page.locator('[data-availability-cta]')
        expect(cta).to_be_hidden()
        page.evaluate('document.activeElement.blur()')
        expect(cta).to_be_visible()
    page.goto(ORIGIN+'/datenschutz/')
    heading=page.get_by_role('heading', level=1)
    expect(heading).to_have_text('Datenschutzerklärung')
    assert heading.evaluate("""el=>{const r=document.createRange();r.selectNodeContents(el);
      return [...r.getClientRects()].every(x=>x.left>=0 && x.right<=innerWidth)}""")
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.close()
    print('N01–N03', width, 'OK')

def article(browser):
    page=browser.new_page(service_workers='block')
    page.route('**/*',serve)
    page.goto(ORIGIN+'/hf06-fixture')
    page.wait_for_function('typeof window.openDraft==="function"')
    field=lambda name:page.locator(f'[name="{name}"]')
    for case in ('unassigned','assigned','compatible','other'):
        page.evaluate("()=>{openDraft('new', {})}")
        field('name').fill('HF-Test')
        field('number').fill('HF-01')
        field('policy').select_option('free')
        if case=='assigned':
            field('mode').select_option('single')
            field('use-M').check()
            field('component-M').select_option('M')
        elif case in ('compatible','other'):
            field('use-M').check()
            field('component-M').select_option('other')
            field('amount-M').fill('1')
            field('purpose-M').fill('Test')
            if case=='compatible':
                field('compatible-M').check()
        result=page.evaluate('draft()')
        entries=dict(result['summary'])
        assert ('Buchung' in entries)==(case!='assigned')
        if case!='assigned':
            assert entries['Buchung']==('Nur Lagerverwendung – keiner Buchung zugeordnet.' if case=='unassigned' else 'Keine feste Buchungszuordnung.')
            assert not result['event']['fields'].get('bookingRole')
        else:
            assert result['event']['fields']['bookingRole']=='M'
        if case in ('compatible','other'):
            assert result['event']['fields']['assignments']==[dict(type='model', id='M', qty=1, purpose='Test',compatibleOnly=case=='compatible')]
            assert ('Nur kompatibel' in entries['Mini-Zirkus'])==(case=='compatible')
        else:
            assert not result['event']['fields'].get('assignments')
        print('N04',case,'OK')
    page.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'), args=['--no-sandbox'])
        for width in (320,360,390,1440):
            layout(browser,width)
        article(browser)
        browser.close()
