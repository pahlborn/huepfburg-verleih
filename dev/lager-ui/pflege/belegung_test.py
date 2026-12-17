"""R1-B1. Supply only synthetic scenario inputs. The real service computes all results."""
import json
import os
from playwright.sync_api import sync_playwright
from fach_test import DAY, session

START = 1812693600000  # 11 June 2027, 08:00 Berlin
MIDDLE = START + 6*3600000
END = MIDDLE + 6*3600000


def booking(ref, start=START, end=END, **part):
    return dict(ref=ref, **{'from':start}, to=end, items=[dict(id='x', qty=1, **part)])


def loss(qty=1, start=START):
    return dict(id='x', **{'from':start}, to=END, qty=qty)


cases = [
    ('Abgang', 1, [], [], 0, 'Kein Bestand im Mietzeitraum'),
    ('Vermietung', 1, [booking('A')], [], 0, 'Voll belegt'),
    ('Ausfall', 1, [], [loss()], 0, 'Ausfall'),
    ('Gemischt', 2, [booking('A')], [loss()], 0, 'Nicht verfügbar'),
    ('Getrennt', 1, [booking('A', end=MIDDLE)], [loss(start=MIDDLE)], 0, 'Nicht verfügbar'),
    ('Wechsel', 2, [booking('A', end=MIDDLE, part='p'), booking('B', start=MIDDLE, part='q')],
     [], 0, 'Kein Exemplar durchgehend frei'),
    ('Zuordnung offen', 2, [booking('A')], [], None, 'Ungeklärt'),
    ('Teilbelegung', 2, [booking('A')], [], 1, 'Verfügbar'),
    # Same reference, two parts and an outstanding return after the first interval.
    ('Mehrfachbindung', 2, [booking('A', end=MIDDLE, part='p'),
                            booking('A', end=None, part='q')], [], 0, 'Voll belegt')
]


def exercise(ui, name, count, bindings, losses, free, status):
    single = name in ('Wechsel', 'Zuordnung offen', 'Mehrfachbindung')
    def event(kind, **fields):
        return dict(articleId='x', kind=kind, **{'date':DAY, **fields})
    events = [event('article', fields=dict(name='Gerät',number='G1',kind='Zubehör',
                    unit='Stück', mode='single' if single else 'bulk',inspection=None))]
    if single:
        for part in ('p','q'):
            events.append(event('in', part=part, qty=1, inventory='INV-'+part, reason='Start'))
    else:
        events.append(event('in', part='p', qty=count, reason='Start'))
    if name=='Abgang':
        events.append(event('out', part='p', qty=-1, date='2027-06-11', reason='Verkauft'))
    ui.journal([dict(e,id='e'+str(i)) for i,e in enumerate(events)])

    def scenario(route):
        payload = route.request.post_data_json
        assert payload['action']=='read'
        payload['scenario'].update(bindings=bindings, losses=losses,
                                   **{'from':START}, to=END)
        route.continue_(post_data=json.dumps(payload))

    ui.page.route('**/api/lager',scenario)
    with ui.page.expect_response('**/api/lager') as result:
        ui.page.reload()
    data = result.value.json()
    s = data['summary']['x']
    assert (s['total'],s['ready'],s['free'])==(count,count,free), s
    label = ui.row('x').locator('.condition').inner_text()
    ui.check()
    if name=='Mehrfachbindung':
        assert 'A (2)' in ui.card.inner_text()
    ui.row('x').tap()
    text = ui.text()
    assert ('Keine Belegung' in text) if not bindings else ('A (1)' in text)
    if name=='Mehrfachbindung':
        slots=ui.loc('.slot').all_inner_texts()
        assert len(slots)==2 and 'A (2)' in slots[0] and 'A (1)' in slots[1], slots
    if name=='Wechsel':
        assert text.count('Frei 1')==2
    print(name, label)
    return label==status and (name not in ('Abgang','Wechsel') or status in text)


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    failures=[]
    for case in cases:
        with session(browser,mode='leer') as ui:
            if not exercise(ui,*case):
                failures.append(case[0])
    browser.close()
    assert not failures, failures
