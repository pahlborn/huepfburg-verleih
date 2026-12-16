"""GA-01/02 · run from combined repository root with ESBUILD and CHROMIUM."""
import os
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

NODE = os.getenv('NODE', 'node')
DAY = '2027-06-10'
SEED = "import {seed} from './dev/disposition/examples.mjs'; seed(process.argv[1],{mats:12})"


def probe(browser, url):
    mobile = os.getenv('GA_TOUCH') == '1'
    context = browser.new_context(viewport={'width': 360 if mobile else 1366, 'height': 850},
                                  is_mobile=mobile, has_touch=mobile, timezone_id='Europe/Berlin')

    def act(locator):
        if mobile:
            locator.tap()
        else:
            locator.click()
    errors = []
    context.on('page', lambda page: page.on('pageerror', lambda e: errors.append(str(e))))
    context.set_default_timeout(4000)
    refs = {}

    def stock(stage, active, replacement=None):
        # 10 June 2027, 08:00 to 21:00 Berlin.
        scenario = {'asOf': DAY, 'from': 1812607200000, 'to': 1812654000000}
        res = context.request.post(url+'/api/lager', data={'action': 'read', 'scenario': scenario})
        assert res.ok, res.text()[:300]
        data = res.json()
        assert data['summary']['mat']['total'] == 12
        bindings = data['scenario']['bindings']
        actual = sorted((b['ref'], i['part'], i['qty']) for b in bindings for i in b['items'])
        expected = [(refs[m], part, 1) for m in active for part in (m+'-1', 'bag-'+m)]
        if 'C' in active:
            expected.append((refs['C'], 'fan-1', 1))
        if replacement:
            expected.append((refs[replacement], 'fan-2', 1))
        assert actual == sorted(expected), (stage, actual, expected)
        if active:
            fan = next(r for r in data['preview']['rows'] if r['id']=='fan')
            assert all(s['free']==(0 if replacement else 1) for s in fan['segments']), fan
        print(stage, actual, flush=True)

    def send(d, button, action, ok=True):
        with d.page.expect_response(lambda r: r.url.endswith('/api/dispo') and
                                    r.request.post_data_json['action']==action) as response:
            act(d.get_by_role('button', name=button, exact=True))
        body = response.value.json()
        assert body['revision']=='R02' and body['ok']==ok, body
        if ok:
            expect(d.locator('h2')).to_contain_text(body['order']['ref'])
            expect(d).to_contain_text('Stand '+str(body['order']['version']))
            return body['order']
        assert body['code']=='CONFLICT', body

    def request(model, partial=False):
        page = context.new_page()
        page.goto(url+'/#day='+DAY)
        d = page.locator('dialog[open]')
        act(page.locator(f'.calendar [data-new="{model}"][data-date="{DAY}"]'))
        expect(d.locator('[name=model]')).to_have_value(model)
        refs[model] = send(d, 'Vormerken', 'reserve')['ref']
        act(d.locator('[data-do=edit]'))
        if partial:
            d.locator('[name=partial]').check()
        order = send(d, 'Speichern', 'edit')
        assert order['missingFan']==int(partial), order
        return d

    stock('before','')
    c = request('C')
    send(c,'Buchung bestätigen','confirm')
    stock('GA-01','C')
    p = request('P',True)
    expect(p).to_contain_text('Gebläse fehlt')
    stock('GA-02','CP')
    with p.page.expect_response(lambda r:r.url.endswith('/api/dispo') and
                                r.request.post_data_json['action']=='propose' and
                                r.request.post_data_json.get('preview') is True) as preview:
        act(p.locator('[data-do=propose]'))
    assert preview.value.json()['ok']
    stock('preview','CP')
    expect(p.locator('[name=part]')).to_have_value('fan-2')
    proposal = send(p,'Ersatz vorschlagen','propose')
    expect(p).to_contain_text('fan-2 ist noch nicht reserviert')
    expect(p.get_by_role('status')).to_have_text('Gespeichert.')
    stock('proposal','CP')
    m = request('M')
    stock('occupied','CPM','M')
    send(p,'Ersatz bestätigen','replace',False)
    expect(p.get_by_role('alert')).to_contain_text(re.compile('belegt|nicht verfügbar'))
    expect(p).to_contain_text('Gebläse fehlt')
    expect(p).not_to_contain_text('Gespeichert.')
    stock('rejected replacement','CPM','M')
    act(m.locator('[data-do=reject]'))
    m.locator('[name=reason]').fill('Zwischenbelegung aufgehoben')
    assert send(m,'Ablehnen','reject')['rejected']
    stock('released','CP')
    accepted = send(p,'Ersatz bestätigen','replace')
    assert accepted['version']==proposal['version']+1 and not accepted['missingFan']
    expect(p).to_contain_text('fan-2')
    expect(p).not_to_contain_text('Gebläse fehlt')
    stock('confirmed replacement','CP','P')
    send(p,'Buchung bestätigen','confirm')
    stock('confirmed rental','CP','P')
    assert not errors, errors
    context.close()


with TemporaryDirectory() as tmp, sync_playwright() as pw:
    db = str(Path(tmp)/'ga.sqlite')
    subprocess.run([NODE,'--input-type=module','-e',SEED,db],check=True)
    env = dict(os.environ, LAGER_ROLE='owner', HB_DEV_NOW='2027-05-01T10:00:00+02:00')
    proc = subprocess.Popen([NODE,'dev/kalender/server.mjs',db,'0'],env=env,stdout=subprocess.PIPE,text=True)
    try:
        url = proc.stdout.readline().strip()
        assert url.startswith('http://127.0.0.1:'),url
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        print(browser.version, subprocess.check_output([NODE,'-v'],text=True))
        probe(browser,url)
        browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=10)
