from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit,unquote
from datetime import datetime
import subprocess,json,os,sys
root=Path('out').resolve()
here=Path(__file__).resolve().parent
origin="https://test.invalid"
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/tmp/chromium"))
 for width in [1366,360]:
  for surface,time,own in [('sonstiges','vormittag',False),('rasen','absprache',False),('rasen','vormittag',False),('hartflaeche','vormittag',True),('hartflaeche','vormittag',False)]:
   p=b.new_page(viewport={'width':width,'height':845},has_touch=width==360,timezone_id="Europe/Berlin",service_workers='block')
   p.clock.set_fixed_time(datetime.fromisoformat('2027-06-08T10:00:00+02:00'))
   p.set_default_timeout(3500)
   log=[]
   def respond(route):
    u=urlsplit(route.request.url)
    if u.hostname!='test.invalid':return route.abort()
    if u.path=='/api/termine':return route.fulfill(json={'days':[],'winter':[],'mode':'test','directAvailable':True})
    if route.request.method=='POST':
     assert u.path=='/api/bestellen'
     req=route.request.post_data_json
     assert req['selection']['date']=='2027-06-10' and req['paymentMethod']==('reserve' if surface=='rasen' else 'inquiry'),req
     data=json.loads(subprocess.check_output(['node',str(here/'handler.mjs'),sys.argv[1]],input=json.dumps(req).encode()))
     log.append(data)
     return route.fulfill(json=data['json'])
    path=(root/unquote(u.path).lstrip('/')).resolve()
    if path.is_dir():path/='index.html'
    if path.is_relative_to(root) and path.is_file():return route.fulfill(path=path)
    return route.abort()
   p.route('**/*',respond)
   p.goto(origin+'/huepfburgen/mini-zirkus/?datum=2027-06-10#buchung')
   cta=p.locator('[data-availability-cta]')
   assert cta.count()==1 and cta.is_visible()==(width==360)
   for k,v in dict(firstName='Test',lastName='Beispiel',deliveryStreet='Testweg 1',deliveryCity='Haimhausen',addressPostal='85778',email='test@example.invalid',phone='000000000').items():p.locator('#field-'+k).fill(v)
   p.locator('[name=timeSlot]').select_option(time)
   p.locator('[name=surface]').select_option(surface)
   if surface!='rasen':
    assert p.locator('[name=payment]').count()==0
    if surface=='hartflaeche':
     box=p.locator('[value="safety-set-2"]')
     assert not box.is_checked()
     if not own:box.check()
   for k in ['termsAccepted','privacyAccepted']:p.locator('#field-'+k).check()
   btn=p.locator('aside button[type=submit]')
   btn.click()
   btn.click()
   receipt=p.locator('#bestaetigt').locator('..').inner_text()
   assert len(log)==1
   info=log[0]
   shown='Bitte rufen Sie uns' in receipt
   assert info['json']['reference'] in receipt
   expected=surface!='rasen' or time=='absprache'
   assert expected==info['short']==info['json'].get('callRequested',False)==shown==info['callMail'],info
   assert info['delayCall']==(expected and surface=='rasen')
   assert ('Bitte rufen Sie uns direkt unter 0000 an' in receipt)==expected
   if surface=='rasen':assert 'stimmen wir noch mit Ihnen ab.' in receipt
   else:assert 'frei buchbar' in receipt and 'keine Zahlung' in receipt
   assert not cta.is_visible()
   assert ('Eingangsbestätigung per E-Mail' in receipt)==(surface=='rasen')
   assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
   print(width,surface,time,own,'Anruf bei Eingang und Verlängerung',expected,flush=True)
   p.locator('#bestaetigt').locator('..').screenshot(path=Path(os.environ['V'])/f'{width}-{surface}-{time}-{own}.png')
   p.close()
 b.close()
