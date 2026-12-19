"""HF-03 WEB01-K01. Static export, no external traffic or real e-mail."""
import os
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote, unquote_plus
from playwright.sync_api import sync_playwright, expect

ROOT = Path(os.environ.get('HB_HF_EXPORT', 'out')).resolve()
ORIGIN = 'https://booking.invalid'
VALUES = ('HF-Test Name', 'hf@example.invalid', 'HF-Test Nachricht & + ?')

def check(browser, mode, action):
    page = browser.new_page(java_script_enabled=mode != 'disabled', service_workers='block')
    requests, navigation = [], []
    def route(r):
        u = urlsplit(r.request.url)
        requests.append((r.request.url, r.request.post_data or ""))
        if u.netloc != 'booking.invalid' or mode == 'uninitialized' and r.request.resource_type == 'script':
            return r.abort()
        path = (ROOT / unquote(u.path).lstrip('/')).resolve()
        if path.is_dir():
            path /= 'index.html'
        if path.is_relative_to(ROOT) and path.is_file():
            return r.fulfill(path=path)
        return r.abort()
    page.route('**/*', route)
    cdp = page.context.new_cdp_session(page)
    cdp.send('Page.enable')
    cdp.on('Page.frameRequestedNavigation', lambda event: navigation.append(event['url']))
    page.goto(ORIGIN+'/kontakt/')
    form = page.locator('#anfrage')
    button = form.get_by_role('button', name='E-Mail vorbereiten')
    if mode == 'ready':
        expect(button).to_be_enabled()
    else:
        expect(button).to_be_disabled()
        assert form.locator('[name]').count() == 0
    fields = [form.get_by_label('Ihr Name'), form.get_by_label('Ihre E-Mail-Adresse'), form.get_by_label('Ihre Nachricht')]
    for field, value in zip(fields, VALUES):
        field.fill(value)
    form.get_by_label('Betreff').select_option(label='Längere Mietdauer')
    if mode == 'ready':
        fields[1].fill('invalid')
        button.click()
        assert not navigation
        fields[1].fill(VALUES[1])
    start = page.url
    history = cdp.send('Page.getNavigationHistory')
    request_count = len(requests)
    if action == 'enter':
        fields[0].press('Enter')
    elif mode == 'ready':
        button.click()
    else:
        button.evaluate("el=>el.scrollIntoView({block:'center'})")
        box = button.bounding_box()
        page.mouse.click(box['x'] + box['width']/2, box['y'] + box['height']/2)
    if mode == 'ready':
        for _ in range(25):
            if any(u.startswith('mailto:') for u in navigation):
                break
            page.wait_for_timeout(40)
        mail, = [u for u in navigation if u.startswith('mailto:')]
        data = parse_qs(urlsplit(mail).query)
        assert data == {'subject': ['Längere Mietdauer'], 'body': [VALUES[2]+'\n\n'+VALUES[0]+'\n'+VALUES[1]]}, data
    else:
        assert not navigation, navigation
    assert page.url == start and cdp.send('Page.getNavigationHistory') == history
    for url, body in requests[request_count:]:
        serialized = unquote_plus(url + ' ' + body)
        assert not any(v in serialized for v in (*VALUES, 'Längere Mietdauer'))
        assert not set(parse_qs(urlsplit(url).query)) & {'name','email','subject','message'}
    fallback = form.locator('a[href^="mailto:"]')
    expect(fallback).to_be_visible()
    assert '?' not in fallback.get_attribute('href')
    page.close()
    print(mode, action, 'OK')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'), args=['--no-sandbox'])
        for mode in ('disabled', 'uninitialized', 'ready'):
            for action in ('enter', 'click'):
                check(browser, mode, action)
        browser.close()
