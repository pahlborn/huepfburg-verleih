"""From the combined checkout with out/ and dist/server/index.js. Node 24/26, Playwright and local esbuild."""
import json,os,sqlite3,subprocess,tempfile
from pathlib import Path
from urllib.parse import urlsplit,unquote
from datetime import datetime
from playwright.sync_api import sync_playwright
from urllib.request import Request,urlopen
from urllib.error import HTTPError

now='2027-05-01T10:00:00+02:00'
def epoch(t):return int(datetime.fromisoformat(t).timestamp()*1000)
root=Path('out').resolve()
shots=Path(tempfile.mkdtemp(prefix='e2e17-'))
print(shots,flush=True)
def customer(b,day,slug,ship,width,slot,post):
 p=b.new_page(viewport={'width':width,'height':845},has_touch=width==360,timezone_id="Europe/Berlin",service_workers='block')
 p.clock.set_fixed_time(datetime.fromisoformat(now))
 p.set_default_timeout(5000)
 log=[]
 def respond(route):
  u=urlsplit(route.request.url)
  if u.hostname!='test.invalid':return route.abort()
  if u.path=='/api/termine':return route.fulfill(json={'days':[],'winter':[],'mode':'test','directAvailable':True})
  if route.request.method=='POST':
   assert u.path=='/api/bestellen'
   req=route.request.post_data_json
   assert req['selection']['date']==day and req['paymentMethod']=='reserve',req
   data=post(dict(action='online',payload=req,slot=slot))
   log.append((req,data))
   return route.fulfill(json=data['receipt'])
  path=(root/unquote(u.path).lstrip('/')).resolve()
  if path.is_dir():path/='index.html'
  if path.is_relative_to(root) and path.is_file():return route.fulfill(path=path)
  return route.abort()
 p.route('**/*',respond)
 p.goto(f'https://test.invalid/huepfburgen/{slug}/?datum={day}#buchung')
 for k,v in dict(firstName='Test',lastName='Beispiel',deliveryStreet='Testweg 1',deliveryCity='Haimhausen',addressPostal='85778',email='test@example.invalid',phone='000000000').items():p.locator('#field-'+k).fill(v)
 if ship:p.locator('[name=fulfilment][value=delivery]').check()
 p.locator('[name=timeSlot]').select_option('vormittag')
 p.locator('[name=surface]').select_option('rasen')
 for k in ['termsAccepted','privacyAccepted']:p.locator('#field-'+k).check()
 btn=p.locator('aside button[type=submit]')
 btn.click()
 btn.click()
 receipt=p.locator('#bestaetigt').locator('..')
 assert len(log)==1 and log[0][1]['receipt']['reference'] in receipt.inner_text(),log
 receipt.screenshot(path=shots/(day+'-customer.png'))
 p.close()
 return log[0]

def exercise(b,file,url):
 def post(obj):
  try:
   with urlopen(Request(url+'/api/dispo',json.dumps(obj).encode(),{'Content-Type':'application/json'})) as response:return json.load(response)
  except HTTPError as e:raise AssertionError(e.read()) from e
 db=sqlite3.connect(file)
 journal=lambda:db.execute('SELECT * FROM events ORDER BY seq').fetchall()
 before=journal()
 due=epoch('2027-05-04T10:00:00+02:00')
 for i,(model,slug) in enumerate(zip('MPC',['mini-zirkus','partyburg','clown-standard'])):
  for ship in [False,True]:
   day='2027-06-'+str(10+7*i+int(ship))
   width=360 if ship else 1366
   slot={k:epoch(f'{day}T{h:02d}:00:00+02:00') for k,h in zip(['pack','start','party','end','ready'],[8,9,11,17,21] if ship else [8,9,10,19,21])}
   slot.update(delivery=ship,collection=ship)
   req,data=customer(b,day,slug,ship,width,slot,post)
   ref=data['receipt']['reference']
   o=data['order']
   print(day,model,ship,ref,[(l['id'],l['held']) for l in o['lines']],flush=True)
   assert o['ref']==ref and o['slot']==slot and o['dueAt']==due and o['source']=='online'
   assert req['selection']['extras']==['safety-set-1']
   assert o['mat']['held']==(5 if model=='M' else 6)
   assert post(dict(action='online',payload=req,slot=slot))['receipt']==data['receipt']
   assert post(dict(action='read',ref=ref))['order']==o
   p=b.new_page(viewport={'width':width,'height':845},has_touch=ship,timezone_id='Europe/Berlin')
   p.set_default_timeout(6000)
   p.goto(url+'/#day='+day)
   p.locator(f'[data-open="{ref}"]').first.click()
   dlg=p.locator('dialog')
   content=dlg.inner_text()
   assert all(term in content for term in [ref,'Online','04.05.2027 · 10:00','08:00','09:00','21:00','Fallschutzmatten','Windmesser','Tasche','Gebläse']+(['11:00','17:00','19:00','Abholung beim Kunden'] if ship else ['10:00','19:00','Selbstabholung'])),content
   dlg.screenshot(path=shots/(day+'-order.png'))
   dlg.locator('[data-lager]').click()
   p.locator('#listing').wait_for()
   p.locator('#period [name=from]').wait_for(state='attached')
   assert p.locator('#period [name=from]').input_value()==day+'T08:00'
   assert p.locator('#period [name=to]').input_value()==day+'T21:00'
   p.wait_for_function("""model=>document.querySelector('.stock-row[data-id="'+model+'"] .metric:nth-of-type(3)')?.textContent.endsWith('0')""",arg=model)
   for article,total,free in [(model,1,0),('mat',12,7 if model=='M' else 6),('vest',6,4),('wind',3,2),('fan',2,1)]:
    metrics=p.locator(f'.stock-row[data-id="{article}"] .metric').all_text_contents()
    assert metrics==[f'Gesamtbestand{total}',f'Mindestens frei{free}','Größte Fehlmenge0'],metrics
   p.locator('.stock-row[data-id="mat"]').click()
   p.locator('.slot').filter(has_text=ref).first.wait_for()
   p.locator('.slot').filter(has_text=ref).first.scroll_into_view_if_needed()
   p.screenshot(path=shots/(day+'-lager.png'))
   p.get_by_role('link',name='Zurück zum Vorgang').click()
   dlg.get_by_text(ref,exact=False).first.wait_for()
   assert ref in dlg.inner_text()
   p.close()
   def read(table):
    rows=db.execute('SELECT body FROM '+table+' WHERE ref=?',(ref,)).fetchall()
    assert len(rows)==1
    return json.loads(rows[0][0])
   for table in ['business','local_calendar','dis_orders']:
    row=read(table)
    assert row['ref']==ref and ((row['clock']['dueAt'] if table=='dis_orders' else row['dueAt'])==due) and row['slot']==slot and row['model']==model
   assert len(db.execute('SELECT * FROM dis_log WHERE ref=?',(ref,)).fetchall())==1
   assert journal()==before
   assert {l['id']:l['held'] for l in o['lines']}=={model:1,'mat':5 if model=='M' else 6,'wind':1,'vest':2,'bag':1,'fan':1}
   assert all(l['issued']==0 and l['returned']==0 for l in o['lines'])
   assert any(l['part']=='bag-'+model for l in o['lines'])
   records={k:json.loads(v) for k,v in db.execute('SELECT object_key,body FROM booking_objects WHERE json_valid(body)')}
   ev=records['dev/calendar/'+ref]
   assert ev['slot']==slot and ev['start']['date']==day and ev['status']=='confirmed'
   assert len([k for k in records if k.startswith('dev/mail/') and ref in k])==2
   assert len([k for k in records if k.startswith('dev/reminder/'+ref+'/')])==1
   assert not any(k.startswith('dev/payment/') for k in records)
   [original]=[v for k,v in records.items() if k.startswith('test/orders/') and v['reference']==ref]
   assert original['review']['clock']['dueAt']==due and original['review']['clock']['receivedAt']==epoch(now)
   assert original['disposition']==read('business') and original['s']==req['selection']
   assert original['status']=='reserviert'
   assert sum(t['reference']==ref for t in records['test/holds/'+slug]['entries'])==1
   print(day,'receipt + order + calendar + warehouse + journal + local effects OK',flush=True)
 db.close()

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 file=Path(tmp)/'demo.sqlite'
 subprocess.run(['node','--input-type=module','-e',"import {seed} from './dev/disposition/examples.mjs'; seed(process.argv[1],{mats:12})",str(file)],check=True)
 server=subprocess.Popen(['node','dev/kalender/server.mjs',str(file),'0'],stdout=subprocess.PIPE,text=True,env={**os.environ,'HB_DEV_NOW':now,'LAGER_ROLE':'owner'})
 try:
  url=server.stdout.readline().strip()
  assert url.startswith('http://127.0.0.1:')
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
  exercise(browser,file,url)
  browser.close()
 finally:
  server.terminate()
  server.wait(timeout=10)
