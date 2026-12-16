"""Browser comparisons against the frozen D01 response. No access to external systems."""
from pathlib import Path
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

html = Path(sys.argv[1]).resolve()
out = Path(tempfile.mkdtemp(prefix='calendar-'))
print(out)
cases = json.loads(Path(__file__).with_name('D01.json').read_text())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for width in [1366,360]:
        page = browser.new_page(viewport=dict(width=width,height=850),offline=True,
                                has_touch=width==360,timezone_id="America/New_York")
        page.set_default_timeout(1600)
        errors=[]
        page.on("pageerror", lambda e:errors.append(str(e)))
        page.on("request", lambda r:errors.append(r.url) if r.url.startswith("http") else None)
        page.goto(html.as_uri())
        modal=page.locator('dialog')
        def shot(name):
            page.screenshot(path=out/f'{width}-{name}.png',full_page=False)
        def click(label):
            el=page.locator(label) if label.startswith('#') else page.get_by_role('button',name=label,exact=True)
            el.tap() if width==360 else el.click()
        def verify(*terms):
            text=modal.inner_text()
            assert all(t in text for t in terms),text
            assert modal.evaluate('(d)=>d.scrollWidth<=d.clientWidth')
        def stage(values):
            assert modal.locator('.stats b').all_text_contents()==list(map(str,values))
        def clear():
            click('Schließen')
            click('Zurücksetzen')
            click('Jetzt zurücksetzen')
        shot('Plan')
        click('#slot1-10')
        verify('Partyburg','10. Juni','09:00','19:00')
        click('Abbrechen')
        assert page.locator('#slot1-10').evaluate('e=>e===document.activeElement')
        click('#slot1-10')
        click('Vormerken')
        verify('D3','04.05.2027','10:00','offen')
        for action,snapshot in zip(['Set ergänzen','Erneut speichern','Auf 3 reduzieren','Auf 4 erhöhen'],cases['D3']['stages'][1:]):
            click(action)
            stage(snapshot.values())
            verify('D3','04.05.2027','10:00')
        shot('D3')
        click('Schließen')
        click('#slot1-10')
        for d in ['05','06']:
            click('Frist ohne Entscheidung ablaufen lassen')
            verify(d+'.05.2027','10:00','Vorgemerkt')
            stage([6,4,0,2])
        click('Eigene Matten')
        stage([6,4,0,2])
        click('Eignung für Burg und Standort nachgewiesen')
        stage([6,4,0,0])
        clear()
        click('Telefonanfrage')
        modal.locator('select').select_option(index=1)
        verify('09:00–11:00','17:00–19:00')
        click('Vormerken')
        for label,values in [('Set ergänzen',[6,4,0,2]),('Zugang erwartet',[6,4,0,2]),
                             ('Eingang erfassen',[6,4,0,2]),('Prüfen und freigeben',[6,4,2,2]),
                             ('Erneut prüfen und vormerken',[6,6,0,0])]:
            click(label)
            stage(values)
        clear()
        click('Voriger Tag')
        click('#slot1-9')
        verify('bag-C','bag-P','fan-1')
        click('Ersatz vorschlagen')
        verify('noch nicht reserviert')
        click('Zwischenbelegung simulieren')
        click('Ersatz bestätigen')
        verify('fehlgeschlagen','fan-2 ist belegt')
        shot('Konflikt')
        click('Schließen')
        click('#slot1-9')
        click('Zwischenbelegung aufheben')
        click('Ersatz bestätigen')
        verify('nur für GA-02','fan-2')
        for act in ['Ausgabe','Rückgabe']:
            click(act)
            verify('fan-2','bag-P')
            modal.locator('#pickAll').check()
            click(act+' bestätigen')
            if act=='Ausgabe':
                click('Stückliste wechseln')
        clear()
        click('#slot1-11')
        click('Umbuchung prüfen')
        verify('gescheitert','4 von 6','Gebucht 6','Ausgegeben 0')
        click('Schließen')
        click('#slot1-11')
        verify('Gebucht 6','Ausgegeben 0')
        clear()
        for d in range(9,6,-1):
            click('Voriger Tag')
        click('#slot1-7')
        verify('Vollsperre')
        click('Schließen')
        click('#slot0-8')
        verify('Übergabesperre','B-08 bleibt gebucht')
        clear()
        click('Nächster Tag')
        click('Nächster Tag')
        click('#slot2-12')
        for order in ['Samstag','Sonntag']:
            verify(order+' zuerst gebucht')
            for reason in ['Trocknung bis 09:00','Defekt','Rückgabe 21:00','Feier 09:30']:
                click(reason)
                verify('nicht möglich','geschützt')
            click('Nach Rückgabe und Kontrolle')
            verify('Persönliche Entscheidung erforderlich')
            if order=='Samstag':
                click('Sonntag zuerst')
        clear()
        click('Hilfe')
        verify('Alle auswählen')
        page.keyboard.press('Escape')
        assert page.locator('#help').evaluate('e=>e===document.activeElement')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.goto(html.as_uri()+"#lesen")
        page.reload()
        for selector in ["#slot1-10","#slot1-11","#help"]:
            click(selector)
            verify("Nur lesen")
            assert modal.locator("button:enabled").all_text_contents()==["Schließen"]
            assert modal.locator("input:enabled,select:enabled").count()==0
            click("Schließen")
        assert not errors,errors
        print(width,'D3, GA, PK, blocks, weekend, help OK')
        page.close()
    browser.close()
