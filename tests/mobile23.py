"""HB-DEV-023. Run after build:booking. Static customer export, no network."""
from datetime import datetime
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path('out').resolve()
ORIGIN = 'https://booking.invalid'
DAY = '2027-08-21'
CHECKOUT = 'https://checkout.invalid/test'
WISH = dict(start='09:07', party='11:30', end='17:00')


def visible(element):
    expect(element).to_be_focused()
    # Playwright's to_be_visible alone also accepts offscreen or covered nodes.
    assert element.evaluate("""el => {
        const {top, bottom, left, right} = el.getBoundingClientRect()
        return top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth &&
          [top + 2, bottom - 2].every(y => el.contains(document.elementFromPoint((left + right) / 2, y)))
    }"""), element.bounding_box()


def check(browser, case):
    page = browser.new_page(viewport=dict(width=360, height=800), is_mobile=True, has_touch=True,
                            timezone_id='Europe/Berlin', service_workers='block')
    page.set_default_timeout(10000)
    page.clock.set_fixed_time(datetime.fromisoformat('2027-05-01T10:00:00+02:00'))
    posts, errors, reads = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def serve(route):
        req = route.request
        url = urlsplit(req.url)
        if req.url == CHECKOUT and req.method == 'GET':
            return route.fulfill(content_type='text/html', body='<h1>Test</h1>')
        if url.hostname != 'booking.invalid':
            return route.abort()
        if url.path == '/api/termine':
            reads.append(req.url)
            if posts and case == 'offline':
                return route.abort()
            return route.fulfill(json=dict(days=[DAY] if posts else [], winter=[], mode='test',
                                           offers=dict(pickup=[], back=[], delivery=[], collection=[]),
                                           directAvailable=True))
        if url.path == '/api/bestellen' and req.method == 'POST':
            posts.append(req.post_data_json)
            if case in ('occupied', 'offline'):
                return route.fulfill(status=409, json=dict(code='availability', message='Bitte prüfen Sie Termin und Ausstattung.'))
            if case == 'KEY':
                return route.fulfill(status=409, json=dict(code='KEY'))
            if case in ('B21-40', 'set1'):
                return route.fulfill(json=dict(checkout=CHECKOUT))
            if case == 'invalid':
                return route.fulfill(json=dict(checkout=True, reference='UNEXPECTED'))
            return route.fulfill(json=dict(inquiry=case == 'set2', reference='TEST-23'))
        path = (ROOT / unquote(url.path).lstrip('/')).resolve()
        if path.is_dir():
            path /= 'index.html'
        if req.method == 'GET' and path.is_relative_to(ROOT) and path.is_file():
            return route.fulfill(path=path)
        return route.abort()

    page.route('**/*', serve)
    page.goto(f'{ORIGIN}/huepfburgen/clown-standard/?datum={DAY}#buchung')
    for key, value in dict(firstName='Test', lastName='Beispiel', deliveryStreet='Testweg 1',
                           deliveryCity='Haimhausen', addressPostal='85778',
                           email='test@example.invalid', phone='000000000').items():
        page.locator('#field-' + key).fill(value)
    page.locator('[name=fulfilment][value=delivery]').check()
    page.locator('[name=timeSlot]').select_option('vormittag')
    for key, time in WISH.items():
        page.locator('[name=wish-' + key + ']').fill(time)
    page.locator('[name=surface]').select_option('rasen')
    if case != 'set1':
        page.locator('[value=safety-set-1]').uncheck()
    if case == 'set2':
        page.locator('[value=safety-set-2]').check()
        expect(page.locator('[name=payment]')).to_have_count(0)
    for field in ('termsAccepted', 'privacyAccepted'):
        page.locator('#field-' + field).check()
    direct = case in ('B21-40', 'set1', 'invalid')
    if direct:
        page.locator('[name=payment]').last.check()
        expect(page.locator('aside')).to_contain_text('Testzahlung mit Mollie')
        expect(page.locator('aside')).not_to_contain_text('Simulation')
    submit = page.locator('aside button[type=submit]')
    submit.tap()
    expect(page.locator('#review-selection')).to_be_focused()
    if direct:
        expect(submit).to_have_text('Verbindlich buchen und Testzahlung starten')
    with page.expect_response(ORIGIN + '/api/bestellen'):
        submit.tap()
    if case in ('B21-40', 'set1'):
        expect(page).to_have_url(CHECKOUT)
        assert posts[0]['totalCents'] == (33600 if case == 'set1' else 26800)
    elif case == 'invalid':
        expect(submit).to_have_text('Denselben Vorgang erneut aufrufen')
        expect(page.locator('#bestaetigt')).to_have_count(0)
    elif case in ('occupied', 'offline'):
        alert = page.locator('[aria-labelledby=step-1] [role=alert]')
        expect(alert).to_contain_text('nicht aktualisiert' if case == 'offline' else 'Termin und Ausstattung')
        visible(alert)
        assert len(reads) == 2
        if case == 'occupied':
            expect(submit).to_be_disabled()
        expect(page.locator('#field-firstName')).to_have_value('Test')
    elif case == 'KEY':
        visible(page.locator('#order-conflict'))
        expect(submit).to_be_disabled()
        assert len(reads) == 1
    else:
        heading = page.locator('#bestaetigt')
        expect(heading).to_have_text('Vielen Dank für Ihre ' + ('Anfrage' if case == 'set2' else 'Reservierung'))
        visible(heading)
        expect(page.get_by_text('TEST-23')).to_be_in_viewport(ratio=1)
    assert not errors and len(posts) == 1, (errors, len(posts))
    assert posts[0]['wish'] == WISH
    assert posts[0]['paymentMethod'] == ('direct' if direct else 'inquiry' if case == 'set2' else 'reserve')
    assert posts[0]['selection']['extras'] == {'set1': ['safety-set-1'], 'set2': ['safety-set-2']}.get(case, [])
    page.close()
    print('360 px', case, 'OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for scenario in ('occupied', 'offline', 'KEY', 'reserve', 'set2', 'B21-40', 'set1', 'invalid'):
            check(chromium, scenario)
        chromium.close()
