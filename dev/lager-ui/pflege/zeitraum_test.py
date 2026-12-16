"""R1a. A later stored inspection must change availability at Berlin midnight only."""
import os
from playwright.sync_api import sync_playwright
from fach_test import session

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    with session(browser) as ui:
        ui.scenario('R1')
        ui.row('mat').tap()
        ui.save('inspection',date='2027-06-11',result='fail')
        ui.action('back')
        ui.scenario('none')
        if not ui.loc('.dates').evaluate('e=>e.open'):
            ui.loc('.dates summary').tap()
        for key,value in dict(asOf='2027-06-10',from_='2027-06-10T20:00',to='2027-06-11T08:00').items():
            ui.loc('[name='+key.rstrip('_')+']').fill(value)
        ui.loc('#period button').tap()
        ui.loc('#period [name=to][value="2027-06-11T08:00"]').wait_for()
        ui.row('mat').tap()
        data=ui.loc('.stock-values dd').all_text_contents()
        print('R1a Nacht · Ist, Soll, bereit, Schwelle, frei',data)
        assert data[2]=='11' and data[4]=='0', data
        assert '00:00' in ui.text()
    browser.close()
