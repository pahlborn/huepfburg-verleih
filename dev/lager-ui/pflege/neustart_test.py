"""K05. Run from a joint checkout with a real local Node service and SQLite."""
import json, os, sqlite3, subprocess, sys, tempfile
from pathlib import Path
from contextlib import contextmanager
from playwright.sync_api import sync_playwright, expect

start = Path(__file__).resolve().with_name('start.mjs')
html = Path(sys.argv[1]).resolve()

@contextmanager
def session(role='owner'):
    proc = subprocess.Popen(['node', start, 'leer', '0', html], cwd=folder,
                            env=dict(os.environ, LAGER_ROLE=role), stdout=subprocess.PIPE, text=True)
    try:
        assert 'DEV' in proc.stdout.readline()
        url = proc.stdout.readline().strip()
        print(role, proc.pid, url, flush=True)
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        try:
            page = browser.new_page(locale='de-DE')
            page.set_default_timeout(4000)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(url)
            yield page
        finally:
            browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=6)

def moves():
    with sqlite3.connect(Path(folder)/'lager-leer.sqlite') as db:
        return [(e['date'],e['qty'],e['reason']) for body, in db.execute('select body from events order by seq')
                if (e:=json.loads(body))['kind'] in ('in','out','correction')]

def action(kind):
    p.locator('[data-action="'+kind+'"]').first.click()

def field(key):
    return p.locator('.lform [name="'+key+'"]')

def submit():
    p.locator('.lform [type=submit]').click()

def preview():
    submit()
    expect(p.locator('.lform [type=submit]')).to_have_text('Speichern')

def save():
    submit()
    expect(p.locator('.lform')).to_have_count(0)

def balance(qty):
    expect(p.locator('.stock-values dd').first).to_have_text(str(qty))

def enter(kind,qty,reason):
    action('move')
    field('movement').select_option(kind)
    field('qty').fill(str(qty))
    field('reason').fill(reason)

def denied(reason):
    expect(p.locator('#lf-error')).not_to_be_empty()
    expect(field('reason')).to_have_value(reason)
    assert 'gespeichert.' not in p.locator('#lf-error').inner_text().replace('nicht gespeichert.', '')
    p.locator('[data-close]').click()

def intercept(route):
    payload = route.request.post_data_json
    if payload['action']!='write':
        return route.continue_()
    response = route.fetch()
    writes.append((payload,response.json()['status']))
    if len(writes)==1:
        return route.abort()
    route.fulfill(response=response)

errors, writes = [], []
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    with session() as p:
        action('new')
        field('name').fill('Windmesser')
        field('number').fill('W-01')
        field('policy').select_option('free')
        preview()
        save()
        enter('in',12,'Einkauf')
        preview()
        p.locator('[data-close]').click()
        assert moves()==[]
        for kind,n,reason,total in [('in',12,'Einkauf',12),('out',2,'Verkauf',10)]:
            enter(kind,n,reason)
            preview()
            save()
            balance(total)
        enter('out',11,'Überentnahme')
        submit()
        denied('Überentnahme')
        assert len(moves())==2
        enter('correction',1,'Inventur')
        preview()
        p.route('**/api/lager',intercept)
        submit()
        expect(p.locator('#lf-error')).to_contain_text('Bestätigung')
        assert len(moves())==3
        balance(10)
        submit()
        expect(p.locator('[data-preview] dd').first).to_have_text('11')
        save()
        balance(11)
        expect(p.locator('.success[role=status]')).to_contain_text('Änderung gespeichert')
        expect(p.locator('[role=alert]').filter(visible=True)).to_have_count(0)
        assert [s for _,s in writes]==['saved','duplicate'] and writes[0][0]==writes[1][0]
        expected=[('2027-06-10',q,r) for q,r in [(12,'Einkauf'),(-2,'Verkauf'),(1,'Inventur')]]
        assert moves()==expected
    with session('read') as p:
        p.locator('.stock-row').click()
        balance(11)
        enter('in',1,'Gesperrt')
        submit()
        denied('Gesperrt')
        assert moves()==expected
    with session() as p:
        p.locator('.stock-row').click()
        balance(11)
        enter('in',1,'Speicherfehler')
        preview()
        with sqlite3.connect(Path(folder)/'lager-leer.sqlite') as db:
            db.execute("CREATE TRIGGER broken BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'test'); END")
        submit()
        denied('Speicherfehler')
        balance(11)
        assert moves()==expected
        for _,_,reason in expected:
            expect(p.get_by_text(reason,exact=True)).to_have_count(1)
    assert not errors,errors
    print('K05 OK · 12 → 10 → 11 → 11 → 11',moves())
