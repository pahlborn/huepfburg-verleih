"""A17-1..3. Open an actual pre-#67 hard-surface hold in the current calendar.

HB_LEGACY_SOURCE and HB_LEGACY_PACKAGE must point to the isolated, built
#64+#65 predecessor. Current requests cannot create this hold directly.
"""
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

fixture = """
import {seed,slot} from './dev/disposition/examples.mjs'
import {openDesk} from './dev/disposition/desk.mjs'
import {sample} from './dev/disposition/online.mjs'
const file=process.argv[1]
seed(file,{mats:6})
const d=openDesk(file,{now:()=>Date.parse(process.env.HB_DEV_NOW)})
try {
  const cmd={action:'reserve',ref:'THURSDAY',key:'thursday1',slot:{...slot,ready:slot.ready+86400000},
    model:'P',kit:true,mats:6,reason:'DEV check'}
  const payload=await sample('M',slot,[],{surface:process.argv[2],timeSlot:'nachmittag'})
  const conflict=await d.run({action:'online',payload,slot})
  if (conflict.ok || conflict.code!=='CONFLICT' || !conflict.message.includes('gewünschten Zeit'))
    throw Error('Wunschzeit Nachmittag muss 09:00 ausschließen.')
  const pm={...slot,start:slot.start+7*3600000,party:slot.party+7*3600000}
  const result=await d.run({action:'online',payload,slot:pm})
  if (!result.ok) throw Error(result.message)
  console.log(result.order.ref)
  const phone=await d.run(cmd)
  if (!phone.ok) throw Error(phone.message)
} finally {d.close()}
"""

with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
    env=dict(os.environ,HB_DEV_NOW='2027-05-01T10:00:00+02:00',LAGER_ROLE='owner')
    path=str(Path(td)/'isolated.sqlite')
    # Exercise the unchanged wish rule on a currently eligible booking too.
    subprocess.run(['node','--input-type=module','-e',fixture,str(Path(td)/'current.sqlite'),'rasen'],
                   env=env,check=True,stdout=subprocess.PIPE)
    previous=dict(env,HB_DEV_PACKAGE=os.environ['HB_LEGACY_PACKAGE'])
    online=subprocess.check_output(['node','--input-type=module','-e',fixture,path,'hartflaeche'],
                                   cwd=os.environ['HB_LEGACY_SOURCE'],env=previous,text=True).strip()
    proc=subprocess.Popen(['node','dev/kalender/server.mjs',path,'0'],env=env,stdout=subprocess.PIPE,text=True)
    try:
        url=proc.stdout.readline().strip()
        assert url.startswith('http://127.0.0.1:')
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        p=b.new_page(timezone_id='Europe/Berlin',viewport={'width':1366,'height':800})
        p.set_default_timeout(4000)
        p.goto(url+'/#day=2027-06-07')
        p.locator('.calendar [data-open="THURSDAY"]').first.click()
        p.locator('dialog [data-lager]').click()
        expect(p.locator('#period [name=from]')).to_have_value('2027-06-10T08:00')
        expect(p.locator('#period [name=to]')).to_have_value('2027-06-11T21:00')
        expect(p.locator('#period [name=asOf]')).to_have_value('2027-06-10')
        expect(p.locator('#simulation')).to_be_hidden()
        p.get_by_role('link',name='Zurück zum Vorgang').click()
        modal=p.locator('dialog[open]')
        expect(modal).to_contain_text('THURSDAY')
        expect(p.locator('[data-jump]')).to_have_value('2027-06-07')
        p.keyboard.press('Escape')
        p.locator('header [data-lager]').click()
        expect(p.locator('#period [name=to]')).to_have_value('2027-06-08T00:00')
        p.get_by_role('link',name='Zum Kalender').click()
        print('A17-1 OK')
        p.locator('.calendar [data-open="'+online+'"]').first.click()
        for term in ['Nachmittag','Hartfläche','16:00','abgleichen','Eignungsnachweis offen']:
            expect(modal).to_contain_text(term)
        p.locator('[data-do=safety]').click()
        expect(modal).to_contain_text('Hartfläche')
        p.fill('[name=site]','DEV-Ort')
        p.fill('[name=reason]','DEV-Beispiel')
        p.locator('form .primary').click()
        expect(modal).to_contain_text('Eigenabsicherung · geprüft')
        expect(modal).to_contain_text('DEV-Ort · DEV-Beispiel')
        print('A17-2 OK: 09:00 refused, 16:00 accepted and displayed')
        p.keyboard.press('Escape')
        p.locator('.calendar [data-open="THURSDAY"]').first.click()
        p.route('**/api/dispo',lambda route:route.abort())
        p.locator('[data-do=confirm]').click()
        expect(modal).to_contain_text('Speicherung ungewiss')
        p.unroute('**/api/dispo')
        p.reload()
        result=p.request.post(url+'/api/dispo',data={'action':'reject','ref':'THURSDAY','version':1,
            'key':'changedtest','reason':'DEV check'}).json()
        assert result['ok'],result
        p.locator('[data-retry]').click()
        expect(modal).to_contain_text('Stand hat sich geändert')
        p.locator('[data-close]').click()
        expect(p.locator('.calendar')).to_be_visible()
        expect(p.locator('.calendar [data-open="THURSDAY"]')).to_have_count(0)
        print('A17-3 OK')
        b.close()
    finally:
        proc.terminate()
        proc.wait(timeout=10)
