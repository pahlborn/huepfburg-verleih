"""Form-to-journal integration on the combined #46/#47 tree, no mock data service."""
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


HERE = Path(__file__).resolve().parent
SERVER = HERE.parents[1] / 'lager-journal' / 'server.mjs'
BOOT = """
async function call(action, articleId, events) {
  const scenario={asOf:'2027-06-10'}
  const response=await fetch('/api/lager',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,events,scenario})})
  const data=await response.json()
  if (!data.ok) throw Error(data.message)
  return data
}
async function mount([kind,articleId]) {
  const data=await call('read',articleId)
  const article=data.catalog.articles.find(x=>x.id===articleId)
  const entry=document.getElementById('entry')
  const root=entry.cloneNode(false)
  entry.replaceWith(root)
  window.collect=fields.formular(kind,{articleId,article,parts:data.scenario.stock[articleId]??[],
    asOf:data.scenario.asOf,locations:data.locations,expected:data.scenario.expected},root)
}
async function commit(){
  const event={...collect().event,id:crypto.randomUUID()}
  const id=event.articleId
  const draft=await call('preview',id,[event])
  const data=await call('write',id,[event])
  const actual=await call('read',id)
  return {event,draft:draft.summary[id],saved:data.summary[id],actual:actual.summary[id],
    parts:actual.scenario.stock[id],locations:actual.locations,history:actual.movements,
    article:actual.catalog.articles.find(x=>x.id===id)}
}
"""


def exercise(page):
    def operation(kind, article, **changes):
        page.evaluate('args=>mount(args)', [kind, article])
        for key, value in changes.items():
            field = page.locator('[name='+key+']')
            if isinstance(value, bool):
                field.set_checked(value)
            elif field.evaluate('el=>el.tagName') == 'SELECT':
                field.select_option(value)
            else:
                field.fill(str(value))
        result = page.evaluate('commit()')
        assert result['draft'] == result['saved'] == result['actual']
        return result

    # K02/K03. Fresh snapshots between all edits, including the pure name change.
    operation('new', 'A', name='Test', number='A1', mode='single', policy='rule',
              hasUses=True, uses=2)
    result = operation('move', 'A', inventory='INV-777', reason='Eingang')
    assert result['parts'][0]['inventory'] == 'INV-777'
    assert result['parts'][0]['id'] != 'INV-777'
    assert operation('inspection', 'A')['actual']['free'] == 1
    assert operation('use', 'A')['actual']['free'] == 1
    renamed = operation('edit', 'A', name='Test 2')
    assert renamed['event']['fields'] == {'name': 'Test 2'}
    assert operation('use', 'A')['actual']['free'] == 0
    assert operation('inventory', 'A', inventory='INV-888')['parts'][0]['inventory'] == 'INV-888'
    assert operation('state', 'A', state='defect', reason='Schaden')['parts'][0]['state'] == 'defect'
    for interval in ('days', 'months'):
        rule = operation('edit', 'A', interval=interval, duration=6, fixedAllowed=True,
                         fixed=True, reminders='20, 7', count='day')['article']['inspection']
        assert rule == {interval: 6, 'fixedAllowed': True, 'fixed': True,
                        'reminders': [20, 7], 'uses': 2, 'count': 'day'}
        assert operation('edit', 'A', name=interval)['article']['inspection'] == rule

    # K05 and MIN-01. A correction creates a separate lot and preserves the other locations.
    result = operation('new', 'B', name='Matten', number='B1', target=6, minimum=12, policy='free')
    assert result['actual']['target'] == 6 and result['actual']['total'] is None
    assert operation('zero', 'B')['actual']['total'] == 0
    assert operation('expected', 'B', qty=12)['actual']['total'] == 0
    result = operation('move', 'B', qty=12, reason='Eingang', site='Halle', place='A')
    assert result['actual']['total'] == 12 and not result['actual']['warning']
    assert operation('move', 'B', movement='out', qty=2, reason='Abgang')['actual']['total'] == 10
    result = operation('move', 'B', movement='correction', qty=1, reason='Korrektur')
    assert result['actual']['ready'] == 11 and result['actual']['warning']
    assert [m['qty'] for m in result['history'] if m['articleId'] == 'B'] == [12, -2, 1]
    assert [p['qty'] for p in result['parts']] == [10, 1]
    operation('inspection', 'B')
    assert [p['qty'] for p in operation('split', 'B', qty=2)['parts']] == [8, 1, 2]
    result = operation('move', 'B', movement='correction', qty=1, reason='Fund')
    assert result['actual']['ready'] == 12 and not result['actual']['warning']
    result = operation('location', 'B', site0='Garage', place0='C', qty0=8)
    assert any(p['place'] == 'C' and p['qty'] == 8 for p in result['locations'])
    assert operation('edit', 'B', minimum='')['actual']['minimum'] is None


def main():
    with TemporaryDirectory() as work, sync_playwright() as pw:
        js = subprocess.check_output([os.getenv('ESBUILD', 'esbuild'), str(HERE / 'formulare.mjs'),
                                      '--bundle', '--global-name=fields'], text=True)
        page_file = Path(work) / 'test.html'
        page_file.write_text('<body><form><div id="entry"></div></form><script>'+js+BOOT+'</script>',
                             encoding='utf-8')
        process = subprocess.Popen(['node', str(SERVER), str(Path(work) / 'test.sqlite'),
                                    '0', str(page_file)], stdout=subprocess.PIPE, text=True,
                                   env={**os.environ, 'LAGER_ROLE': 'owner'})
        try:
            url = process.stdout.readline().strip()
            assert url.startswith('http://127.0.0.1:')
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
            page = browser.new_page(viewport=dict(width=360, height=780), has_touch=True)
            page.set_default_timeout(3000)
            page.goto(url)
            exercise(page)
            print('Formulare · Journal OK', browser.version)
            browser.close()
        finally:
            process.terminate()
            process.wait(timeout=10)


if __name__ == '__main__':
    main()
