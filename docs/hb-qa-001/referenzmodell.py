"""Reines Referenzmodell ohne Netzwerk, Zugangsdaten oder Anwendungsimporte.
Aufruf mit Python 3.10+ im Ordner der Datei. Keine Aussage über die Anwendung."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
from collections import Counter
cases = """01|free|select|unreachable|stop
02|submit|1 hold|submit submit|1 hold
03|submit|client owner|submit reject retry|client owner
04|submit new|2|submit conflict|1
05|19900 3000 4000 15000 41900|accept|19900 3000 4000 15000 41899|stop
06|6 6|reserve|6 4|review 2
07|submit|hold|submit expire|notice
08|submit approve|link|submit reject approve|released
09|submit approve open|1|submit approve expire open|0
10|direct|setup|unsupported|stop
11|direct accept|mandate/0|direct decline|no contract
12|paypal accept|mandate/0|paypal decline|no contract
13|accept confirm|confirmed/0|confirm|blocked
14|A B|B|A A|review
15|valid|silent|invalid|internal
16|confirmed 5 0|1|cancelled 5 0|0
17|invalid|optional|unknown|none
18|free|new|busy|original
19|2027-03-30T09:00:00+02:00 2027-03-16T09:00:00+01:00 19900|0|2027-03-30T09:00:00+02:00 2027-03-16T09:00:01+01:00 19900|9950
19|2027-03-30T09:00:00+02:00 2027-03-27T09:00:00+01:00 19900|9950|2027-03-30T09:00:00+02:00 2027-03-27T09:00:01+01:00 19900|13930
20|3000 4000 0|3000|6500 4000 1000|4000
21|available 9950 0|9950|unknown 9950 0|review
22|verified 19900 1500 9000|9400|unknown 19900 0 0|review
23|cash|cash|start cash|pending
24|start paid|paid|start fail|unpaid
25|start paid paid|1|start wrong|0
26|ok|done|unknown|review
27|inspected|free|wet|hold
28|15000 0|15000|15000 17000|review
29|verified|pay|missing|review
30|refunded|done|pending|review
31|test test test|allow|test live test|stop
32|owner current|allow|helper stale|stop
09|submit approve open open|1|submit reject open|0
16|confirmed 5 0|1|confirmed 5 1|0
17|invalid|optional|valid|none
20|3000 4000 1000|2000|0 4000 0|0
21|available 9950 19900|-9950|missing 9950 0|invoice
23|cash start|cash|start paid cash|paid
24|start fail cash|cash|start authorized|pending
25|start paid old|1|start timeout start|0
28|15000 3000|12000|15000 -500|review
30|refunded|done|failed|review
32|owner current|allow|owner stale|stop
""".strip()
def model(k, data):
    x=data.split()
    a=x[0]
    # Bei der Auftragserfassung gelten eine Identität und ein Bestand je Termin.
    if k==1:return 'select' if a=='free' else 'stop'
    if k in (2,3,4,7,8,9):
        state='empty'
        slots=set()
        sent=set()
        attempts=set()
        for e in x:
            if e=='submit' and state=='empty':
                state='hold'
                slots.add(1)
                sent.update(('client','owner'))
            if k==3 and e=='reject': sent.discard('owner')
            if e=='retry': sent.add('owner')
            if e in ('new','conflict'):slots.add(2 if e=='new' else 1)
            if e in ('expire','reject') and state in ('hold','link'):
                state='notice' if k==7 else 'released'
                slots.clear()
            if e=='approve' and state=='hold':state='link'
            if e=='open' and state=='link':attempts.add(1)
        return {2:f'{len(slots)} {state}',3:' '.join(sorted(sent)),4:len(slots),7:state,8:state,9:len(attempts)}[k]
    if k==5:return 'accept' if sum(map(int,x[:-1]))==int(x[-1]) else 'stop'
    if k==6:
        d=int(a)-int(x[1])
        return f'review {d}' if d>0 else 'reserve'
    if k==10:return 'setup' if a in ('direct','paypal') else 'stop'
    if k in (11,12,13):
        granted='accept' in x
        if 'confirm' in x:return 'confirmed/0' if granted else 'blocked'
        return 'mandate/0' if granted else 'no contract'
    if k==14:
        active=set(x)
        if len(active)!=len(x):return 'review'
        active.discard(a)
        return ' '.join(sorted(active))
    if k==15:return 'silent' if a=='valid' else 'internal'
    if k==16:return int(a=='confirmed' and int(x[1])==5 and not int(x[2]))
    if k==17:return 'optional' if a=='invalid' else 'none'
    if k==18:return 'new' if a=='free' else 'original'
    if k==19:
        handover,receipt=(datetime.fromisoformat(v).astimezone(ZoneInfo("Europe/Berlin")) for v in x[:2])
        base=int(x[2])
        rate=0 if receipt<=handover-timedelta(days=14) else 50 if receipt<=handover-timedelta(days=3) else 70
        return (base*rate+50)//100
    if k==20:
        effort,limit,included=map(int,x)
        return max(0,min(limit,effort-included))
    if k==21:
        due=int(x[1])-int(x[2])
        if a=='unknown':return 'review'
        return 'invoice' if due>0 and a=='missing' else due
    if k==22:return max(0,int(x[1])-sum(map(int,x[2:]))) if a=='verified' else 'review'
    if k in (23,24,25):
        state='unpaid'
        ledger=set()
        for e in x:
            if state=='unpaid' and e in ('cash','start'):state='cash' if e=='cash' else 'pending'
            if state=='pending' and e=='paid':
                ledger.add('tx')
                state='paid'
            if state=='pending' and e=='fail':state='unpaid'
        return len(ledger) if k==25 else state
    if k in (26,30):return 'done' if a in ('ok','refunded') else 'review'
    if k==27:return 'free' if a=='inspected' else 'hold'
    if k==28:
        deposit,withheld=map(int,x)
        return deposit-withheld if 0<=withheld<=deposit else 'review'
    if k==29:return 'pay' if a=='verified' else 'review'
    if k==31:return 'allow' if all(i=='test' for i in x) else 'stop'
    if k==32:return 'allow' if x==['owner','current'] else 'stop'
    raise ValueError(k)
counts=Counter()
errors=[]
for line in cases.splitlines():
    k,p,ep,n,en=line.split('|')
    for kind,events,expected in [('P',p,ep),('N',n,en)]:
        key='PK-'+k+'-'+kind
        counts[key]+=1
        actual=str(model(int(k),events))
        result='OK' if actual==expected else 'FEHLER'
        if actual!=expected:errors.append(key)
        print(f'{key}.M{counts[key]}|{events}|{expected}|{actual}|{result}')
assert len(counts)==64 and not errors,errors
