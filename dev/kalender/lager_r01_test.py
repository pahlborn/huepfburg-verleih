"""LAG-R01. Empty MySQL, inventory entered only via owner forms. See ablauf19_test.py for prerequisites."""
from datetime import datetime
from ablauf21_test import customer, desk, S1, S2
import json
import os
from pathlib import Path
import subprocess
import tempfile
from ablauf19_test import Rental, NOW, configure, expect, process, server, sync_playwright


def sql(env, query):
    script = """import {connection} from './dev/innodb/local.mjs'
    const c=await connection()
    try {const [rows]=await c.query(process.argv[1])
    console.log(JSON.stringify(rows.map(row=>Object.values(row).map(x=>Buffer.isBuffer(x)?String(x):x))))}
    finally {await c.end()}"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',script,query],env=env))


def enter(page, url, key, pieces, qty=1):
    page.goto(url+'/lager')
    def action(name):
        page.locator(f'[data-action="{name}"]').first.click()
    def field(name):
        return page.locator(f'.lform [name="{name}"]')
    def save():
        button = page.locator('.lform [type=submit]')
        button.click()
        expect(button).to_have_text('Speichern')
        button.click()
        expect(page.locator('.lform')).to_have_count(0)
    action('new')
    field('name').fill('Prüfartikel '+key)
    field('number').fill('Frei-872-'+key)
    field('policy').select_option('free')
    field('mode').select_option('bulk' if qty>1 else 'single')
    assert field('bookingRole').count()==0
    target='kit' if key in ['bag','fan'] else 'S1' if key in ['mat','vest','wind'] else key
    field('use-'+target).check()
    field('component-'+target).select_option(key)
    if key=='mat':
        for name in ['S2','M','P','C']:
            field('use-'+name).check()
            if name!='S2':
                field('component-'+name).select_option('other')
            field('amount-'+name).fill('5' if name=='M' else '6')
            field('purpose-'+name).fill('Eingang')
        field('compatible-C').check()
    save()
    for i, labels in enumerate(pieces):
        action('move')
        field('qty').fill(str(qty))
        field('reason').fill('Ersterfassung')
        if qty==1:
            field('inventory').fill(f'X-{key}-{i}')
        for label in labels:
            field(label).check()
        save()
    print('UI',key,qty*len(pieces),flush=True)


class Manual(Rental):
    def warehouse(self):
        self.press('[data-lager]')
        for key, held in self.items.items():
            total = self.totals[key]
            row = self.page.locator(f'.stock-row[data-id="{key}"]')
            expect(row.locator('.metric')).to_have_text(
                [f'Gesamtbestand{total}',f'Mindestens frei{total-held}','Größte Fehlmenge0'])
        row.click()
        expect(self.page.locator('.slot').filter(has_text=self.ref).first).to_be_visible()
        self.page.get_by_role('link', name='Zurück zum Vorgang').click()
        expect(self.dialog).to_contain_text(self.ref)


def before_wind(case, url, shop, env):
    day='2027-07-14'
    page=case.context.new_page()
    try:
        customer(page,shop,day,surface='rasen',extras=(S1,),method='reserve')
    except AssertionError as error:
        print('ohne Windmesser',str(error)[:160],flush=True)
        assert error.args[0][0]==409 and json.loads(error.args[0][1])['code']=='availability'
    else:
        raise AssertionError('Set ohne Windmesser angeboten')
    page.close()
    assert sql(env,'SELECT COUNT(*) FROM lag_reservation')==[[0]]
    for ask in [True,False]:
        page=case.context.new_page()
        ref=customer(page,shop,day,surface='rasen',extras=(S2,) if ask else (),
                     method='inquiry' if ask else 'reserve')
        page.close()
        case.page.goto('about:blank')
        order=desk(case.page,url,ref,ask,False,day)
        held=dict(sql(env,"SELECT article,held FROM lag_line WHERE ref='"+ref+"'"))
        if ask:
            assert not held and sql(env,'SELECT COUNT(*) FROM lag_reservation')==[[0]]
        else:
            ids=dict(sql(env,'SELECT purpose,article FROM lag_assignment'))
            assert held=={ids[k]:1 for k in ('M','fan','bag')}=={l['id']:l['held'] for l in order['lines']}
        print('Anfrage' if ask else 'Burg allein',ref,flush=True)
    return ref


def move(case,env,conflict):
    def attempt(day):
        case.press('[data-do=move]')
        case.dialog.locator('[name=day]').fill(day)
        case.dialog.locator('[name=logistics]').check()
    previous=case.read()
    query="SELECT start_ms,end_ms FROM lag_reservation WHERE ref='"+case.ref+"'"
    times=sql(env,query)
    attempt(conflict)
    case.press('form button[type=submit]')
    expect(case.dialog.locator('#feedback')).not_to_be_empty()
    assert case.read()==previous and sql(env,query)==times
    case.press('[data-cancel]')
    day='2027-06-29'
    attempt(day)
    case.save('form button[type=submit]','move')
    assert sql(env,query)!=times
    case.day=day
    print('Umbuchung gesperrt und erfolgreich',flush=True)


def maintenance(case,url,wind):
    page=case.context.new_page()
    page.clock.set_fixed_time(datetime.fromisoformat(case.day+'T19:00:00+02:00'))
    page.goto(url+'/lager')
    page.locator(f'[data-id="{wind}"]:visible').first.click()
    for state in ['defect','ready','pass']:
        kind='inspection' if state=='pass' else 'state'
        page.locator(f'[data-action="{kind}"]').click()
        form=page.locator('.lform')
        form.locator('[name=date]').fill(case.day)
        if kind=='state':
            form.locator('[name=state]').select_option(state)
            form.locator('[name=reason]').fill('Test')
        else:
            form.locator('[name=result]').select_option(state)
        button=form.locator('[type=submit]')
        button.click()
        expect(button).to_have_text('Speichern')
        button.click()
        expect(form).to_have_count(0)
        if state!='pass':
            before=case.read()
            case.press('[data-do=check]')
            case.press('#pickAll')
            case.dialog.locator('#inspection').fill('Kontrolle')
            case.press('#saveSelection')
            expect(case.dialog.locator('#feedback')).not_to_be_empty()
            assert case.read()==before
            case.press('#cancelSelection')
    page.close()


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw, process(
        ['dev/innodb/local.mjs','--empty'],os.environ) as stream:
        env = dict(os.environ,HB_DEV_SOCKET=stream.readline().strip(),HB_DEV_OFFERS=str(Path(tmp)/'offers.json'))
        db = 'innodb', env
        assert sql(env,'SELECT COUNT(*) FROM lag_article')==[[0]]
        browser = pw.chromium.launch(executable_path=os.environ['CHROMIUM'])
        cases = [Manual(browser,m,s,m=='P',f'2027-06-{10+i*7}') for i,(m,s) in
                 enumerate(zip('MPC',['mini-zirkus','partyburg','clown-standard']))]
        with server(db) as (url,shop):
            configure(browser,url)
            page = cases[1].page
            page.clock.set_fixed_time(datetime.fromisoformat(NOW))
            page.set_default_timeout(5000)
            try:
                for key in 'MPC':
                    enter(page,url,key,[[]])
                enter(page,url,'bag',[[m+'-bag'] for m in 'MPC'])
                enter(page,url,'fan',[['M-fan','P-spare','C-spare'],['P-fan','C-fan']])
                enter(page,url,'mat',[[]],6)
                enter(page,url,'vest',[[]],2)
                page.goto(url+'/lager')
                expect(page.locator('[data-gaps]')).to_contain_text('Windmesser')
                alone=before_wind(cases[0],url,shop,env)
                enter(page,url,'wind',[[]])
            except Exception:
                print(page.locator('body').inner_text()[-900:],cases[1].errors)
                raise
        ids = dict(sql(env,'SELECT purpose,article FROM lag_assignment'))
        totals = dict(sql(env,'SELECT article,SUM(qty)+0e0 FROM lag_stock GROUP BY article'))
        with server(db) as (url,shop):
            assert sql(env,'SELECT COUNT(*) FROM lag_set_use')==[[1]]
            assert sql(env,'SELECT COUNT(*) FROM lag_product_use')==[[3]]
            page.goto(url+'/lager')
            page.locator('[data-id="'+ids['mat']+'"]:visible').first.click()
            page.locator('[data-action=edit]').click()
            for name in ['S1','S2','M','P','C']:
                expect(page.locator('[name=use-'+name+']')).to_be_checked()
            expect(page.locator('[name=component-S1]')).to_have_value('mat')
            expect(page.locator('[name=compatible-C]')).to_be_checked()
            page.goto('about:blank')
            for case in cases:
                case.items={ids[k]:v for k,v in case.items.items()}
                case.totals=totals
                case.book(url,shop)
                assert dict(sql(env,"SELECT article,held FROM lag_line WHERE ref='"+case.ref+"'"))==case.items
                print(case.model,case.ref,'gebucht',flush=True)
            move(cases[-1],env,cases[1].day)
        for case in cases:
            for hour, actions in [('09',['issue']),('19',['return','check','release'])]:
                with server(db,case.day+'T'+hour+':00:00+02:00') as (url,):
                    case.open(url)
                    for action in actions:
                        if case.model=='M' and action=='return':
                            case.press('[data-do=return]')
                            mat=case.dialog.locator('div.check').filter(has=case.page.locator('input[max="5"]'))
                            mat.locator('[type=checkbox]').check()
                            mat.locator('[type=number]').fill('2')
                            case.save('#saveSelection','return')
                            assert sql(env,"SELECT returned FROM lag_line WHERE held=5 AND ref='"+case.ref+"'")==[[2]]
                        if case.model=='M' and action=='check':
                            maintenance(case,url,ids['wind'])
                        case.transfer(action)
                        print(case.model,action,flush=True)
            assert not case.errors,case.errors
            case.context.close()
        assert sql(env,"SELECT COUNT(*) FROM lag_line WHERE held<>cleared AND ref<>'"+alone+"'")==[[0]]
        print('PASS',browser.version)
        browser.close()


if __name__=='__main__':
    run()
