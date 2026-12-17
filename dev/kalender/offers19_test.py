"""Loopback separation, offer configuration, read-only rights and real pending-day projection."""
import os
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from ablauf19_test import database,server,customer
from plan19_test import host

def probe(browser,db):
    day='2027-06-10'
    errors=[]
    page=browser.new_page(viewport={'width':360,'height':845},has_touch=True,timezone_id='Europe/Berlin')
    page.on('pageerror',lambda e: errors.append(str(e)))
    api=page.request
    with server(db) as (url,shop):
        page.goto(url)
        page.locator('[data-times]').click()
        dialog=page.locator('dialog[open]')
        field=dialog.locator('[name=pickup]')
        field.fill('29:00')
        dialog.locator('.primary').click()
        expect(dialog.get_by_role('alert')).to_contain_text('HH:mm')
        initial=api.get(url+'/api/zeiten').json()
        field.fill('09:30, 09:00, 09:30')
        dialog.locator('.primary').click()
        expect(dialog.get_by_role('status')).to_contain_text('Gespeichert')
        saved=api.get(url+'/api/zeiten').json()
        assert saved['times']['pickup']==['09:00','09:30']
        assert api.post(url+'/api/zeiten',data=initial).json()['code']=='VERSION'
        assert api.post(url+'/api/zeiten',data=saved).json()==saved
        assert api.get(shop+'/api/zeiten').status==404
        assert api.post(shop+'/api/dispo',data={'action':'calendar'}).status==404
        assert api.post(shop+'/api/bestellen',data={'action':'plan','slot':{},'paymentMethod':'reserve'}).status==400
        assert api.post(url+'/api/dispo',headers={'Origin':shop},data={'action':'calendar'}).status==403
        assert api.get(url+'/api/termine?burg=mini-zirkus').status==404
    with server(db) as (url,shop):
        def available():
            response=api.get(shop+'/api/termine?burg=mini-zirkus')
            assert response.ok,response.status
            return response.json()
        assert available()['offers']==saved['times'] and day not in available()['days']
        ref=customer(page,shop,day,'mini-zirkus',False,{})
        assert day in available()['days']
        page.goto(shop+'/huepfburgen/?datum='+day)
        expect(page.get_by_text('Ihr Wunschtermin',exact=False)).to_be_visible()
        expect(page.locator('article').filter(has_text='Mini-Zirkus').first).to_contain_text('Leider belegt')
        expect(page.get_by_text('Frei am Donnerstag',exact=False)).to_have_count(0)
        page.goto(url+'/#day='+day+'&ref='+ref)
        expect(dialog).to_contain_text('Termin offen')
        dialog.locator('[data-lager]').tap()
        expect(page.locator('#period [name=from]')).to_have_value(day+'T00:00')
        expect(page.locator('#period [name=to]')).to_have_value('2027-06-11T00:00')
        page.get_by_role('link',name='Zurück zum Vorgang').tap()
        expect(dialog).to_contain_text(ref)
        dialog.locator('[data-do=reject]').tap()
        dialog.locator('input[name=reason]').fill('Lokale Testfreigabe')
        dialog.locator('form .primary').tap()
        expect(dialog).to_contain_text('Abgelehnt')
        assert day not in available()['days']
    with host(db,'read') as url:
        page.goto(url)
        expect(page.locator('.calendar')).to_be_visible()
        expect(page.locator('[data-times]')).to_have_count(0)
        assert api.post(url+'/api/zeiten',data=saved).status==404
    assert not errors,errors
    page.close()
    print('Offers, role, origin, pending reservation, return and rejection OK')

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,database(sys.argv[1] if len(sys.argv)>1 else 'innodb',Path(tmp)) as db,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        probe(browser,db)
        browser.close()
