"""HB-DEV-017. Browser + local R02 HTTP service. Run from repository root with ESBUILD and CHROMIUM."""
from contextlib import contextmanager
from pathlib import Path
import tempfile, os, subprocess, re
from playwright.sync_api import sync_playwright, expect

NODE = os.environ.get('NODE','node')
DAY = '2027-06-10'
NEXT = '2027-06-24'

@contextmanager
def host(db):
    seed = "import {seed} from './dev/disposition/examples.mjs'; seed(process.argv[1],{mats:4})"
    subprocess.run([NODE,'--input-type=module','-e',seed,str(db)],check=True)
    env = dict(os.environ,LAGER_ROLE='owner',HB_DEV_NOW='2027-05-01T10:00:00+02:00')
    proc = subprocess.Popen([NODE,'dev/kalender/server.mjs',str(db),'0'],env=env,
                            stdout=subprocess.PIPE,text=True)
    try:
        url=proc.stdout.readline().strip()
        assert url.startswith('http://127.0.0.1:'),url
        yield url
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def test(browser,width,url):
    mobile=width==360
    page=browser.new_page(viewport={'width':width,'height':820},has_touch=mobile,
                          is_mobile=mobile,timezone_id='America/Chicago')
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    dialog=page.locator('dialog[open]')
    def read(action='list',**kwargs):
        reply=page.request.post(url+'/api/dispo',data={'action':action,**kwargs}).json()
        assert reply['ok'] and reply['revision']=='R02',reply
        return reply
    def order(ref):
        return read('read',ref=ref)['order']
    def press(selector):
        target=page.locator(selector).first
        if mobile:
            target.tap()
        else:
            target.focus()
            page.keyboard.press('Enter')
    def act(action):
        press('[data-do="'+action+'"]')
    def fill(name,value):
        dialog.locator('[name="'+name+'"]').fill(value)
    def submit():
        press('dialog form button.primary')
    def close():
        press('[data-close]')
        expect(dialog).not_to_be_visible()
    def saved():
        expect(dialog.locator('form')).to_have_count(0)
        expect(dialog.get_by_role('status')).to_have_text('Gespeichert.')
        assert dialog.evaluate('d=>d.scrollWidth<=d.clientWidth')
    def start(date,delivery=False):
        press(f'.calendar [data-new="P"][data-date="{date}"]')
        expect(dialog.locator('[name=day]')).to_have_value(date)
        if delivery:
            dialog.locator('[name=delivery]').check()
            dialog.locator('[name=collection]').check()
        press('[data-preview]')
        expect(dialog.locator('[data-result]')).to_contain_text('Noch keine Vormerkung')
    def edit():
        act('edit')
        if not dialog.locator('[name=set]').is_checked():
            dialog.locator('[name=set]').check()
        fill('mats','4')
        submit()
        saved()
        expect(dialog.locator('.stats b')).to_have_text(['6','4','0','2'])
    def reason(action):
        act(action)
        fill('reason','DEV')
        submit()
        saved()
    def book_conflict(ref):
        act('confirm')
        expect(dialog.locator('#feedback')).to_have_text(re.compile('.+'))
        assert order(ref)['status']=='held'
    try:
        page.goto(url+'/#day='+DAY)
        start(DAY)
        assert not read()['orders']
        press('[data-cancel]')
        expect(dialog).not_to_be_visible()
        assert not read()['orders']
        start(DAY)
        submit()
        saved()
        expect(dialog).to_contain_text('Zubehör offen')
        original,=read()['orders']
        ref=original['ref']
        assert original['accessories']=='open' and not original['slot']['delivery']
        edit()
        assert order(ref)['dueAt']==original['dueAt']
        edit()
        assert order(ref)['mat']['held']==4
        book_conflict(ref)
        act('own')
        fill('site','DEV')
        submit()
        saved()
        book_conflict(ref)
        reason('verify')
        expect(dialog.locator('.stats b')).to_have_text(['6','4','0','0'])
        act('confirm')
        expect(dialog).to_contain_text('Gebucht')
        protected=order(ref)
        assert protected['status']=='booked'
        close()
        print(width,'D3 + own verified')
        for kind in ['full','handover']:
            press('[data-block=new]')
            dialog.locator('[name=kind]').select_option(kind)
            fill('reason','DEV')
            submit()
            expect(page.locator('main [role=status]').first).to_contain_text(ref)
            assert order(ref)['conflict'] and order(ref)['status']=='booked'
            press('.calendar [data-block]')
            fill('reason','DEV')
            submit()
            expect(dialog).not_to_be_visible()
            assert not order(ref)['conflict']
        print(width,'blocks')
        page.locator('[data-jump]').fill(NEXT)
        start(NEXT,True)
        submit()
        saved()
        second,=[o for o in read()['orders'] if o['ref']!=ref]
        assert second['slot']['delivery'] and second['slot']['collection']
        expect(dialog).to_contain_text('11:00')
        expect(dialog).to_contain_text('21:00')
        close()
        page.locator('[data-jump]').fill(DAY)
        press('.calendar [data-open="'+ref+'"]')
        def move():
            act('move')
            fill('day',NEXT)
            dialog.locator('[name=logistics]').check()
            submit()
        move()
        expect(dialog.locator('#feedback')).to_have_text(re.compile('.+'))
        assert order(ref)==protected
        press('[data-cancel]')
        close()
        page.locator('[data-jump]').fill(NEXT)
        press('.calendar [data-open="'+second['ref']+'"]')
        reason('reject')
        expect(dialog).to_contain_text('Abgelehnt')
        close()
        page.locator('[data-jump]').fill(DAY)
        press('.calendar [data-open="'+ref+'"]')
        move()
        saved()
        assert order(ref)['slot']['party']==second['slot']['party']
        reason('cancel')
        expect(dialog).to_contain_text('Storniert')
        assert order(ref)['status']=='cancelled'
        assert not errors,errors
        print(width,'protected move, reject, move, cancel PASS')
    except Exception:
        print(page.locator('body').inner_text()[-1500:],errors)
        raise
    finally:
        page.close()

with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    for width in [1366,360]:
        with host(Path(work)/f'{width}.sqlite') as url:
            test(browser,width,url)
    browser.close()
