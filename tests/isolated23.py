"""Netcup package, real HTTPS browser and isolated MariaDB, with a #72 contract double."""
import hashlib
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
sys.path.insert(0,str(Path('dev/kalender').resolve()))
from ablauf19_test import database, process


def probe(browser, origin, key, width):
    ctx = browser.new_context(viewport=dict(width=width,height=820),has_touch=width==360,
                              ignore_https_errors=True, timezone_id='Europe/Berlin', service_workers='block')
    ctx.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).netloc==urlsplit(origin).netloc else r.abort())
    ctx.set_default_timeout(10000)
    page = ctx.new_page()
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(origin+'/intern/anleitungen')
    expect(page).to_have_url(origin+'/intern/login')
    page.locator('[name=key]').fill(key)
    page.locator('button').click()
    expect(page.locator('.calendar')).to_be_visible()
    cookie, = ctx.cookies()
    assert cookie['secure'] and cookie['httpOnly'] and cookie['sameSite']=='Strict'
    assert not page.evaluate('document.cookie')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.locator('[data-times]').click()
    field = page.locator('[name=pickup]')
    if width==1366:
        expect(field).to_have_value('09:00')
    field.fill('09:00' if width==360 else '10:00')
    page.locator('dialog form button.primary').click()
    expect(page.locator('dialog [role=status]')).to_contain_text('Gespeichert')
    page.locator('[data-close]').click()
    page.locator('header [data-lager]').click()
    expect(page.locator('#listing [data-action=detail]').first).to_be_visible()
    page.locator('[data-calendar]').click()
    expect(page.locator('.calendar')).to_be_visible()
    link=page.locator('[href="/intern/anleitungen"]')
    expect(link).to_have_text('Anleitungen · Entwurf R06')
    link.click()
    for index,name in enumerate(('Mini-Zirkus','Partyburg','Clown Standard')):
        page.locator('#model').select_option(index=index)
        expect(page).to_have_title('Entwurf R06 · '+name+' · Anleitung')
        expect(page.locator('main h1')).to_have_count(5)
        for label in ('Betriebskarte','Tipps fürs Fest','Anleitung'):
            page.get_by_role('button',name=label,exact=True).click()
            expect(page).to_have_title('Entwurf R06 · '+name+' · '+label)
            expect(page.locator('main h1')).to_have_count(5 if label=='Anleitung' else 1)
    page.go_back()
    expect(page.locator('.calendar')).to_be_visible()
    page.locator('[data-end-session] button').click()
    expect(page).to_have_url(origin+'/intern/login')
    page.go_back()
    expect(page.locator('[name=key]')).to_be_visible()
    assert page.url.split('#')[0] == origin+'/intern/login'
    expect(page.locator('.calendar')).to_have_count(0)
    assert not ctx.cookies()
    assert not errors, errors
    ctx.close()
    print(width,'HTTPS session, clock, InnoDB, warehouse, R06 × 3, logout OK')


with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    folder=Path(temp)
    key,cert=folder/'test.key',folder/'test.crt'
    subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1',
                    '-subj','/CN=localhost','-keyout',key,'-out',cert],check=True,stderr=subprocess.DEVNULL)
    secret=secrets.token_urlsafe(32)
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    with database('innodb',folder) as (_,env):
        env.update(OWNER_KEY_SHA256=hashlib.sha256(secret.encode()).hexdigest(),
                   OWNER_RIGHTS='read,plan,stock,inspect,handover')
        with process(['tests/netcup23/isolated.mjs',key,cert],env) as stream:
            origin=stream.readline().strip()
            assert origin.startswith('https://127.0.0.1:')
            for width in (360,1366):
                probe(browser,origin,secret,width)
    browser.close()
