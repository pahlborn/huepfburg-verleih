"""LAG-R01 Sentinel P03. Run python -Bu dev/kalender/sentinel_lag_test.py with the ablauf19_test environment."""
import sys, os, tempfile, time
from pathlib import Path
from datetime import datetime
sys.path.insert(0,str(Path('dev/kalender').resolve()))
from lager_r01_test import sql, enter
from ablauf19_test import NOW, process, server, sync_playwright, configure, expect
from ablauf21_test import new_context, snapshot, desk
DAY='2027-06-10'
LATER='2027-06-24'
MODELS={'M':'mini-zirkus','P':'partyburg'}

def prep(browser,shop,m,day):
    ctx=new_context(browser)
    p=ctx.new_page()
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.clock.set_fixed_time(datetime.fromisoformat(NOW))
    p.goto(f'{shop}/huepfburgen/{MODELS[m]}/?datum={day}#buchung')
    fields=dict(firstName='Test',lastName='Prüfung'+m,deliveryStreet='Testweg 1',deliveryCity='Haimhausen',addressPostal='85778',email='sentinel'+m+'@example.invalid',phone='000000000')
    for key,value in fields.items():
        p.locator('#field-'+key).fill(value)
    p.locator('[name=timeSlot]').select_option('vormittag')
    p.locator('[name=surface]').select_option('rasen')
    expect(p.locator('input[name=extras][value=safety-set-1]')).to_be_checked()
    for key in ['termsAccepted','privacyAccepted']:
        p.locator('#field-'+key).check()
    btn=p.locator('aside button[type=submit]')
    btn.click()
    expect(btn).to_have_text('Reservierung anfragen')
    requests=[]
    endpoint=shop+'/api/bestellen'
    p.on('request',lambda r:requests.append(r) if r.url==endpoint else None)
    return p,btn,endpoint,requests

def stock(env):
    return [sql(env,'SELECT * FROM lag_'+t+' ORDER BY 1,2,3') for t in ('stock','movement')]

def check(db,owner,url,ref,m,day,count):
    env=db[1]
    expected={m:1,'mat':5 if m=='M' else 6,'vest':2,'wind':1,'bag':1,'fan':1}
    v=snapshot(db)
    for t in ['business','dis_orders','local_calendar','web_receipts']:
        assert len(v[t])==count,(t,len(v[t]))
    objs=v['objects']
    for prefix,n in [('test/orders/',count),('dev/mail/',2*count),('dev/calendar/',count),('dev/payment/',0),('dev/reminder/',count)]:
        actual=sum(k.startswith(prefix) for k in objs)
        assert actual==n,(prefix,actual,n)
    assert v['events']==before['events']
    assert stock(env)==first
    assert sql(env,'SELECT COUNT(*) FROM lag_reservation WHERE enabled=1')==[[count]]
    assert sql(env,'SELECT COUNT(*) FROM lag_line')==[[count*6]]
    rows=sql(env,"SELECT a.purpose,l.held,l.issued,l.cleared FROM lag_line l JOIN lag_assignment a ON a.article=l.article WHERE l.ref='"+ref+"'")
    assert {k:h for k,h,i,c in rows if i==c==0}==expected,rows
    owner.goto('about:blank')
    order=desk(owner,url,ref,False,False,day)
    assert order['status']=='held' and order['model']==m and order['pendingPlan']
    assert {ids[l['id']]:l['held'] for l in order['lines']}==expected
    print('OK',day,m,ref,expected,'totals',count,'orders,',count*6,'lines,',count*2,'mail,',count,'calendar,',count,'reminders, no payment or stock change')

errors=[]
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw,process(['dev/innodb/local.mjs','--empty'],os.environ) as stream:
    env=dict(os.environ,HB_DEV_SOCKET=stream.readline().strip(),HB_DEV_OFFERS=str(Path(tmp)/'offers.json'))
    db='innodb',env
    assert sql(env,'SELECT COUNT(*) FROM lag_article')==[[0]]
    browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'])
    print('Chromium',browser.version,'MySQL',sql(env,'SELECT VERSION()'),'zero articles')
    owner=new_context(browser).new_page()
    owner.clock.set_fixed_time(datetime.fromisoformat(NOW))
    owner.on('pageerror',lambda e: errors.append(str(e)))
    with server(db) as (url,_):
        configure(browser,url)
        for key in 'MP': enter(owner,url,key,[[]])
        enter(owner,url,'bag',[['M-bag'],['P-bag']])
        enter(owner,url,'fan',[['M-fan','P-spare'],['P-fan']])
        enter(owner,url,'mat',[[]],11)
        enter(owner,url,'vest',[[]],4)
        enter(owner,url,'wind',[[]])
    ids=dict(sql(env,'SELECT article,purpose FROM lag_assignment'))
    first=stock(env)
    assert len(first[0])==len(first[1])==9
    before=snapshot(db)
    assert all(not before[t] for t in ['dis_orders','business','web_receipts','local_calendar'])
    with server(db) as (url,shop),server(db) as (url2,shop2):
        p,btn,endpoint,req=prep(browser,shop,'M',DAY)
        p.context.close()
        assert not req and snapshot(db)==before and stock(env)==first
        assert sql(env,'SELECT COUNT(*) FROM lag_line')==[[0]]
        print('PASS Abbruch vor Absenden, keine Schreiboperation')
        clients=[prep(browser,host,m,DAY) for host,m in [(shop,'M'),(shop2,'P')]]
        blocked=[]
        def wait_for_peer(route):
            blocked.append(route)
            if len(blocked)==2:
                for r in blocked: r.continue_()
        for p,btn,endpoint,requests in clients:
            p.route(endpoint,wait_for_peer)
        with clients[0][0].expect_response(clients[0][2],timeout=30000) as a,clients[1][0].expect_response(clients[1][2],timeout=30000) as b:
            for p,btn,endpoint,requests in clients: btn.click()
        pair=[a.value,b.value]
        print('Konkurrenz',[(r.status,r.json().get('code')) for r in pair])
        assert sorted(r.status for r in pair)==[200,409]
        assert len({r.request.post_data_json['key'] for r in pair})==2
        for idx,r in enumerate(pair):
            p,btn,ep,requests=clients[idx]
            assert len(requests)==1
            if r.ok:
                winner='MP'[idx]
                ref=r.json()['reference']
                expect(p.locator('#bestaetigt').locator('..')).to_contain_text(ref)
            else:
                assert r.json()['code']=='availability' and 'reference' not in r.json()
                expect(p.get_by_role('alert').filter(has_text=r.json()['message'])).to_be_visible()
        check(db,owner,url,ref,winner,DAY,1)
        p,btn,endpoint,requests=prep(browser,shop,'M',LATER)
        with p.expect_response(endpoint) as response:
            btn.dblclick(delay=30)
        assert response.value.ok,response.value.status
        ref2=response.value.json()['reference']
        expect(p.locator('#bestaetigt').locator('..')).to_contain_text(ref2)
        assert len(requests)==1,len(requests)
        assert ref2!=ref
        print('Doppelklick, 1 POST')
        check(db,owner,url,ref2,'M',LATER,2)
    with server(db) as (url,_):
        check(db,owner,url,ref,winner,DAY,2)
        check(db,owner,url,ref2,'M',LATER,2)
    assert not errors,errors
    print('PASS Neustart, keine Browserfehler')
    browser.close()
