"""Lokale Zahlungsprobe M2. Keine Anwendungsimporte, keine Netzwerkverbindung."""
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

TOTAL, DEPOSIT = 41900, 15000


@contextmanager
def tx(path):
    with closing(sqlite3.connect(path, isolation_level=None, timeout=5)) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise


def initialize(path, shared=False):
    with tx(path) as db:
        db.execute("""CREATE TABLE booking (
           id TEXT PRIMARY KEY, mandate TEXT, attempt TEXT, pay TEXT DEFAULT 'open',
           revoke TEXT DEFAULT 'none', refund TEXT DEFAULT 'none', requested INTEGER DEFAULT 0)""")
        db.execute("""CREATE TABLE ledger (
           id TEXT, kind TEXT, cents INTEGER, PRIMARY KEY(id,kind))""")
        db.execute("""CREATE TABLE review (
           id TEXT NOT NULL, operation TEXT NOT NULL, reason TEXT NOT NULL,
           cents INTEGER NOT NULL, currency TEXT NOT NULL, status TEXT DEFAULT 'open',
           PRIMARY KEY(id,operation,reason))""")
        db.executemany("INSERT INTO booking(id,mandate) VALUES(?,?)",
                       [('A', 'm1'), ('B', 'm1' if shared else 'm2')])


def read(path, ref='A'):
    with tx(path) as db:
        state = db.execute("SELECT pay,revoke,refund FROM booking WHERE id=?", (ref,)).fetchone()
        ledger = db.execute("SELECT cents FROM ledger WHERE id=? ORDER BY kind", (ref,)).fetchall()
        return (*state, [v for v, in ledger])


def apply(path, event, ref='A', cents=TOTAL, currency='EUR', operation=None):
    """Ereignisse bilden angenommene, bereits abgeglichene Antworten nach."""
    with tx(path) as db:
        pay, revoke, refund, requested, mandate, attempt = db.execute(
            "SELECT pay,revoke,refund,requested,mandate,attempt FROM booking WHERE id=?", (ref,)).fetchone()
        if db.execute("SELECT count(*) FROM booking WHERE mandate=?", (mandate,)).fetchone()[0] != 1:
            return 'review'
        if event in ('cash', 'start'):
            if pay != 'open':
                return False
            if event == 'start':
                if attempt:
                    return False
                db.execute("UPDATE booking SET pay='pending',attempt=? WHERE id=?", ('tx-'+ref,ref))
                return True
            pay = 'cash'
        elif event in ('paid', 'failed', 'authorized'):
            if not attempt or (operation, currency, cents) != (attempt, 'EUR', TOTAL):
                return False
            if pay == 'cash' and event == 'paid':
                # Das Ereignis erzeugt nur eine offene Aufgabe. Kein zweiter Umsatz.
                db.execute('''INSERT INTO review(id,operation,reason,cents,currency)
                              VALUES(?,?,'paid_after_cash',?,?)
                              ON CONFLICT(id,operation,reason) DO NOTHING''',
                           (ref,operation,cents,currency))
                return False  # Keine weitere finanzielle Buchung.
            if pay != 'pending':
                return False
            if event != 'paid':
                if event == 'failed':
                    db.execute("UPDATE booking SET pay='open' WHERE id=?", (ref,))
                return True
            pay = 'paid'
        elif event == 'revoked' and revoke == 'pending':
            db.execute("UPDATE booking SET revoke='done' WHERE id=?", (ref,))
            return True
        elif event == 'request' and pay == 'paid' and refund == 'none' and 0 < cents <= DEPOSIT:
            db.execute("UPDATE booking SET refund='pending',requested=? WHERE id=?", (cents, ref))
            return True
        elif event in ('refunded', 'refund_failed') and refund == 'pending':
            if (operation, currency, cents) != ('rf-' + ref, 'EUR', requested):
                return False
            if event == 'refunded':
                db.execute("INSERT INTO ledger VALUES(?,'refund',?)", (ref, -cents))
            db.execute("UPDATE booking SET refund=? WHERE id=?", (event, ref))
            return True
        else:
            return False
        db.execute("INSERT INTO ledger VALUES(?,'collection',?)", (ref, TOTAL))
        db.execute("UPDATE booking SET pay=?,revoke='pending' WHERE id=?", (pay, ref))
        return True


def race(*actions):
    gate = Barrier(len(actions), timeout=5)
    def run(action):
        gate.wait()
        return action()
    with ThreadPoolExecutor(len(actions)) as pool:
        return list(pool.map(run, actions))


def check(condition):
    if not condition:
        raise AssertionError('Sollwert verfehlt')


def run(case, path):
    initialize(path, case == '14-N')
    def send(event, **kwargs):
        return apply(path, event, **kwargs)
    def paid():
        return send('paid', operation='tx-A')
    def state():
        return read(path)
    if case == '14-P':
        check(send('cash') and send('revoked') and not send('start'))
        check(send('start', ref='B') and send('paid', ref='B', operation='tx-B'))
        check(state() == ('cash','done','none',[TOTAL]))
        check(read(path,'B') == ('paid','pending','none',[TOTAL]))
    elif case == '14-N':
        for event in ('start','cash','revoked'):
            check(send(event) == 'review')
        check(state() == read(path,'B') == ('open','none','none',[]))
    elif case == '23-P':
        check(send('cash') and not send('cash') and not send('start'))
        check(state() == ('cash','pending','none',[TOTAL]))
    elif case == '23-N':
        check(send('start') and not send('cash'))
        check(state() == ('pending','none','none',[]))
    elif case == '23-R':
        cash, start = race(lambda: send('cash'), lambda: send('start'))
        check(cash != start)
        if start:
            check(paid())
        check(state() == ('cash' if cash else 'paid','pending','none',[TOTAL]))
        return int(cash)
    elif case == '24-P':
        check(send('start') and paid())
        check(state() == ('paid','pending','none',[TOTAL]))
    elif case == '24-N':
        check(send('start') and send('authorized',operation='tx-A') and not send('cash'))
        check(send('failed',operation='tx-A') and send('cash') and not paid())
        check(state() == ('cash','pending','none',[TOTAL]))
    elif case == '24-L':
        check(send('start') and send('failed',operation='tx-A') and send('cash'))
        check(not send('paid',operation='other'))
        def open_cases():
            with tx(path) as db:
                if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='review'").fetchone():
                    return []
                return db.execute('''SELECT id,operation,reason,cents,currency
                                     FROM review WHERE status='open' ''').fetchall()
        check(not open_cases())
        race(paid,paid)
        paid()
        check(open_cases() == [('A','tx-A','paid_after_cash',TOTAL,'EUR')])
        check(state() == ('cash','pending','none',[TOTAL]))
        check(not send('start'))
    elif case == '25-P':
        check(send('start') and sum(race(paid,paid)) == 1 and not paid())
        check(state() == ('paid','pending','none',[TOTAL]))
    elif case == '25-N':
        check(send('start') and send('start',ref='B'))
        for data in ({'ref':'B'}, {'currency':'USD'}, {'operation':'tx-B'}, {'cents':0}):
            check(not send('paid', **({'operation':'tx-A'} | data)))
        check(state() == read(path,'B') == ('pending','none','none',[]))
        check(paid() and not send('failed',operation='tx-A') and not send('cash'))
        check(state() == ('paid','pending','none',[TOTAL]))
    elif case.startswith('30-'):
        check(send('start') and paid())
        amount = 12000 if case == '30-P' else DEPOSIT
        check(not send('request',cents=DEPOSIT+1))
        check(send('request',cents=amount) and not send('request',cents=amount))
        check(state() == ('paid','pending','pending',[TOTAL]))
        event = 'refund_failed' if case == '30-F' else 'refunded'
        for expected in [True,False]:
            check(send(event, cents=amount, operation='rf-A') == expected)
        check(not send('request',cents=amount))
        check(state() == ('paid','pending',event,[TOTAL] if case=='30-F' else [TOTAL,-amount]))
    else:
        raise ValueError(case)


with TemporaryDirectory() as root:
    for case in '14-P 14-N 23-P 23-N 23-R 24-P 24-N 24-L 25-P 25-N 30-P 30-N 30-F'.split():
        name = 'PK-' + case[:3] + ('N.M2-' + case[3] if case[3] in 'RFL' else case[3] + '.M2')
        if case == '23-R':
            count = sum(run(case, Path(root)/f'race-{i}.db') for i in range(50))
            print(name, 'OK', count, 'bar,', 50-count, 'digital')
        else:
            run(case, Path(root)/(case+'.db'))
            print(name, 'OK')
