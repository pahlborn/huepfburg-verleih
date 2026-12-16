"""HB-DEV-017 / PK-27 and recovery tests. Run from repository root with ESBUILD and CHROMIUM."""
from contextlib import contextmanager
from pathlib import Path
import tempfile, sqlite3, os, re, json, subprocess, hashlib
from playwright.sync_api import sync_playwright, expect
from importlib.metadata import version

SEED = """
import {seed,slot,received} from './dev/disposition/examples.mjs'
import {openDesk} from './dev/disposition/desk.mjs'
const path=process.argv[1]
seed(path,{mats:12})
const svc=await openDesk(path,{actor:'local',now:()=>received})
try {
 const base={ref:'PK27',reason:'DEV-Test'}
 const result=await svc.run({...base,action:'reserve',key:'browser-reserve',model:'P',slot,kit:true,mats:6})
 if(!result.ok)throw Error(JSON.stringify(result))
 const confirmed=await svc.run({...base,action:'confirm',key:'browser-confirm',version:result.order.version})
 if(!confirmed.ok)throw Error(JSON.stringify(confirmed))
} finally {svc.close()}
"""
NODE=os.environ.get('NODE','node')
DAY='2027-06-10'


@contextmanager
def host(db,role='owner',time='09:00'):
    env=dict(os.environ,LAGER_ROLE=role,HB_DEV_NOW=f'{DAY}T{time}:00+02:00')
    proc=subprocess.Popen([NODE,'dev/kalender/server.mjs',str(db),'0'],env=env,
                          stdout=subprocess.PIPE,text=True)
    try:
        url=proc.stdout.readline().strip()
        assert url.startswith('http://127.0.0.1:'),url
        yield url
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def log(db):
    with sqlite3.connect(f'file:{db}?mode=ro',uri=True) as conn:
        return [json.loads(r[0])['action'] for r in conn.execute(
            "SELECT request FROM dis_log WHERE ref='PK27' ORDER BY seq")]


def calendar(page,url):
    page.goto(url+'/#day='+DAY)
    slot=page.locator('.calendar [data-open="PK27"]')
    expect(slot).to_be_visible()
    return slot


def probe(browser,width,mobile,folder):
    db=folder/f'{width}.sqlite'
    subprocess.run([NODE,'--input-type=module','-e',SEED,str(db)],check=True)
    base=['reserve','confirm']
    assert log(db)==base
    errors=[]
    context=browser.new_context(viewport={'width':width,'height':840},has_touch=mobile,
                                is_mobile=mobile,timezone_id='Europe/Berlin')
    context.set_default_timeout(3000)
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    page=context.new_page()
    stale=context.new_page()
    dialog=page.locator('dialog[open]')
    mat=dialog.locator('div.check').filter(has_text='mat-1')
    qty=mat.get_by_role('spinbutton')
    all_items=dialog.locator('#pickAll')

    def act(target):
        if mobile:
            target.tap()
        else:
            target.focus()
            target.page.keyboard.press('Space' if target.get_attribute('type')=='checkbox' else 'Enter')

    def btn(name,d=dialog):
        return d.get_by_role('button',name=name,exact=True)

    def capture(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert dialog.evaluate('d=>d.scrollWidth <= d.clientWidth')
        page.screenshot(path=folder/f'{width}-{name}.png')

    def check_stock(url):
        result=context.request.post(url+'/api/lager',data={'action':'read','scenario':{'asOf':DAY}})
        assert result.ok and result.json()['summary']['mat']['total']==12,result.text()[:300]

    with host(db) as url:
        check_stock(url)
        page.route('**/api/dispo',lambda route:route.abort('connectionreset'),times=1)
        page.goto(url+'/#day='+DAY)
        expect(page.locator('main')).to_contain_text('nicht geladen')
        act(page.get_by_role('button',name='Erneut laden'))
        expect(page.locator('.calendar [data-open="PK27"]')).to_be_visible()
        for p in (page,stale):
            act(calendar(p,url))
            act(btn('Ausgabe',p.locator('dialog[open]')))
        act(all_items)
        assert dialog.locator('div.check input[type=checkbox]:checked').count()>=3
        act(btn('Abbrechen'))
        expect(btn('Ausgabe')).to_be_focused()
        assert log(db)==base
        act(btn('Ausgabe'))
        act(mat.get_by_role('checkbox'))
        expect(qty).to_have_value('6')
        for n in ('0','-1','1.5','7'):
            qty.fill(n)
            act(btn('Ausgabe bestätigen'))
            expect(dialog.locator('#selectionError')).not_to_be_empty()
        assert log(db)==base
        qty.fill('4')
        capture('issue')
        if mobile:
            act(btn('Ausgabe bestätigen'))
        else:
            btn('Ausgabe bestätigen').dblclick()
        expect(dialog).to_contain_text('Noch auszugeben 2 · Noch draußen 4')
        base+=['issue']
        assert log(db)==base
        print(width,'abort, bounds, issue, journal passed')

        other=stale.locator('dialog[open]')
        act(other.locator('div.check').filter(has_text='mat-1').get_by_role('checkbox'))
        act(btn('Ausgabe bestätigen',other))
        expect(stale.locator('body')).to_contain_text('Stand hat sich geändert')
        assert log(db)==base
        act(btn('Stand neu laden',other))
        expect(other).to_contain_text('Noch auszugeben 2 · Noch draußen 4')
        stale.close()
        page.reload()
        expect(page.locator('body')).to_contain_text('Rückgabe offen')
        print(width,'version conflict, reload passed')

    with host(db,time='19:00') as url:
        act(calendar(page,url))
        expect(dialog).to_contain_text('Noch auszugeben 2 · Noch draußen 4')
        act(btn('Rückgabe'))
        act(all_items)
        expect(qty).to_have_value('4')
        qty.fill('3')
        act(btn('Abbrechen'))
        expect(btn('Rückgabe')).to_be_focused()
        assert log(db)==base
        act(btn('Rückgabe'))
        act(all_items)
        qty.fill('3')
        captured=[]
        def lose(route):
            data=route.request.post_data_json
            if data.get('action')=='return':
                captured.append(data)
                if len(captured)==1:
                    response=route.fetch()
                    assert response.ok and response.json()['ok']
                    route.abort('connectionreset')
                    return
            route.continue_()
        page.route('**/api/dispo',lose)
        act(btn('Rückgabe bestätigen'))
        expect(dialog).to_contain_text('Speicherung ungewiss')
        base+=['return']
        assert log(db)==base
        capture('uncertain')
        page.reload()
        expect(dialog).to_contain_text('Speicherung ungewiss')
        act(dialog.get_by_role('button',name=re.compile('abgleichen',re.I)))
        expect(dialog).to_contain_text('Noch auszugeben 2 · Noch draußen 1')
        expect(dialog).to_contain_text('Gebucht 6 · Ausgegeben 4 · Zurück 3')
        assert log(db)==base
        assert len(captured)==2 and all(data==captured[0] for data in captured)
        page.unroute('**/api/dispo',lose)
        print(width,'restart, response loss after commit, reconciliation passed')
        for action,count in [('Kontrolle','Kontrolle offen 0 · Freigabe offen 3'),
                             ('Freigabe','Freigabe offen 0 · Freigegeben 3')]:
            act(btn(action))
            act(all_items)
            expect(qty).to_have_value('3')
            if action=='Kontrolle':
                dialog.locator('#inspection').fill('DEV sauber, trocken und geprüft')
            act(btn(action+' bestätigen'))
            expect(dialog).to_contain_text(count)
        base+=['check','release']
        assert log(db)==base
        act(dialog.get_by_text('Lagerverwaltung',exact=True))
        expect(page.locator('#listing')).to_be_visible()
        expect(page.locator('#listing')).to_contain_text('Fallschutzmatte')
        act(page.get_by_role('link',name='Zurück zum Vorgang'))
        expect(dialog).to_contain_text('PK27')
        expect(dialog).to_contain_text('Noch auszugeben 2 · Noch draußen 1')
        assert log(db)==base
        check_stock(url)
        capture('return')
        print(width,'check, release, warehouse roundtrip passed')

    with host(db,'read','19:00') as url:
        act(calendar(page,url))
        expect(page.locator('body')).to_contain_text('Lesemodus')
        expect(dialog).to_contain_text('Noch auszugeben 2 · Noch draußen 1')
        for action in ('Ausgabe','Rückgabe','Kontrolle','Freigabe'):
            assert not btn(action).is_visible() or btn(action).is_disabled()
        denied=context.request.post(url+'/api/dispo',data={
            'ref':'PK27','version':len(base),'action':'return','key':'read-test','all':True})
        assert denied.status in (403,409) and denied.json()['code']=='DENIED',denied.text()
        assert log(db)==base
        check_stock(url)
        stock_denied=context.request.post(url+'/api/lager',data={'action':'write','events':[{
            'id':'denied','date':DAY,'articleId':'mat','kind':'in','part':'mat-1','qty':1,'reason':'DEV'}],
            'scenario':{'asOf':DAY}})
        assert not stock_denied.json()['ok'],stock_denied.text()[:300]
        check_stock(url)
        act(dialog.get_by_text('Lagerverwaltung',exact=True))
        expect(page.locator('#listing')).to_contain_text('Fallschutzmatte')
        expect(page.locator('button[data-action="new"]:enabled')).to_have_count(0)
        print(width,'read-only UI + service passed')
    assert not errors,errors
    context.close()


if __name__=='__main__':
    folder=Path(tempfile.mkdtemp(prefix='browser17-'))
    def fingerprint():
        return hashlib.sha256(b''.join(p.read_bytes() for dirname in ('kalender','disposition')
            for p in sorted(Path('dev',dirname).glob('*.mjs')))).hexdigest()
    before=fingerprint()
    print(folder,before,subprocess.check_output([NODE,'-v'],text=True).strip(),version('playwright'))
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'))
        print(browser.version)
        for width,mobile in ((1366,False),(360,True)):
            probe(browser,width,mobile,folder)
        browser.close()
    assert fingerprint()==before,'Source changed, repeat test.'
