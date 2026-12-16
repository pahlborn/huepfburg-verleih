import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {openDispatch} from '../dev/disposition/service.mjs'
import {openJournal} from '../dev/lager-journal/journal.mjs'
import {examples,received,seed,slot} from '../dev/disposition/examples.mjs'

const ref='PK27'
const mat=qty=>({part:'mat-1',qty})
const line=(order,id='mat')=>order.lines.find(l=>l.id===id)
const all={all:true}
const checked='Gereinigt, trocken und kontrolliert'
const day='2027-06-10'

function fixture(t,{daily=false}={}) {
  const dir=mkdtempSync(join(tmpdir(),'handover-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'journal.db')
  seed(path,{mats:6})
  let now=received,sequence=0
  // Reopen for every request, including a retry after a lost response.
  function run(cmd,preview=false,rights) {
    const d=openDispatch(path,{now:()=>now,rights})
    try {return preview?d.preview(cmd):d.run(cmd)}
    finally {d.close()}
  }
  function stock(event,date=day) {
    const j=openJournal(path,{dev:['stock','inspection']})
    try {
      if(event) j.write('dev',{articleId:'mat',part:'mat-1',date:day,id:'probe-'+ ++sequence,...event})
      return j.snapshot(date)
    } finally {j.close()}
  }
  const read=()=>run({ref,action:'read'})
  const command=(action,args={})=>({key:'cmd-'+ ++sequence,ref,version:read().version,action,...args})
  const save=(action,args)=>run(command(action,args))
  const next=at=>{now=at}
  if(daily) {
    const j=openJournal(path,{dev:['catalog','inspection']})
    try {
      const wind={articleId:'wind',date:'2027-04-30'}
      j.write('dev',{...wind,id:'rule',kind:'edit',fields:{inspection:{uses:2,count:'day'}}})
      j.write('dev',{...wind,id:'pass',kind:'inspect',part:'wind-1',result:'pass'})
    } finally {j.close()}
  }
  const initial=stock()
  run({ref,key:'create',action:'reserve',model:'P',slot,mats:6,reason:'Testmaterial'})
  function book() {
    const order=save('confirm')
    assert.equal(order.status,'booked')
    next(slot.start)
    return order
  }
  return {path,run,read,stock,initial,next,command,save,book}
}

test('PK-27 · 6/4/3/1 mit Vorschau, Doppelklick und Wiederöffnung ohne Bestandsbewegung',t=>{
  const f=fixture(t)
  f.book()
  const original=f.read()
  const issue=f.command('issue',{items:[mat(4)]})
  assert.equal(line(f.run(issue,true)).issued,4)
  assert.deepEqual(f.read(),original)
  const issued=f.run(issue)
  assert.deepEqual(f.run(issue),issued)
  assert.throws(()=>f.run({...issue,items:[mat(2)]}))
  assert.throws(()=>f.run({...issue,key:'old-version',items:[mat(2)]}))
  assert.equal(line(f.read()).outside,4)
  f.next(slot.end)
  const back=f.command('return',{items:[mat(3)]})
  assert.equal(line(f.run(back,true)).returned,3)
  assert.equal(line(f.read()).returned,0)
  const returned=f.run(back)
  assert.deepEqual(f.run(back),returned)
  for(const [key,value] of Object.entries(examples.PK27.line))
    assert.equal(line(f.read())[key],value,key)
  assert.throws(()=>f.save('return',{items:[mat(2)]}))
  assert.throws(()=>f.save('release',{items:[mat(4)],reason:checked}))
  assert.throws(()=>f.save('release',{items:[mat(1)]}))
  assert.throws(()=>f.save('check',{items:[mat(4)],reason:checked}))
  assert.throws(()=>f.save('check',{items:[mat(1)]}))
  const inspect=f.command('check',{items:[mat(2)],reason:checked})
  assert.throws(()=>f.run(inspect,false,['read','handover']))
  const result=f.run(inspect)
  assert.deepEqual(f.run(inspect),result)
  assert.equal(line(result).checked,2)
  assert.equal(line(result).toCheck,1)
  assert.equal(line(result).toRelease,2)
  assert.equal(line(result).cleared,0)
  assert.throws(()=>f.save('release',{items:[mat(3)]}))
  const release=f.command('release',{items:[mat(2)]})
  assert.throws(()=>f.run(release,false,['read','handover']))
  const cleared=f.run(release)
  assert.equal(line(cleared).cleared,2)
  assert.deepEqual(f.run(release),cleared)
  const final=f.save('return',all)
  assert.equal(line(final).returned,4)
  assert.equal(line(final).toReturn,0)
  assert.equal(line(final).toIssue,2)
  assert.equal(line(final).cleared,2)
  assert.equal(line(final).toCheck,2)
  assert.equal(line(final).toRelease,0)
  assert.equal(line(f.save('check',{...all,reason:checked})).checked,4)
  assert.equal(line(f.save('release',all)).cleared,4)
  assert.deepEqual(f.stock().movements,f.initial.movements)
  assert.deepEqual(f.stock().scenario.stock,f.initial.scenario.stock)
})

test('PK-27 · Ausgabe und Rücknahme aller Restpositionen, Nutzung nur für ausgegebene Einzelstücke',t=>{
  const f=fixture(t)
  const order=f.book()
  const wind=line(order,'wind').part
  const uses=()=>f.stock().scenario.stock.wind.map(p=>[p.id,p.uses])
  assert.ok(uses().every(([,n])=>n===0))
  f.save('issue',{items:[mat(2)]})
  const issued=f.save('issue',all)
  assert.ok(issued.lines.every(l=>l.issued===l.held && l.toIssue===0))
  assert.throws(()=>f.save('issue',{items:[mat(1)]}))
  f.next(slot.end)
  const back=f.command('return',all)
  f.run(back,true)
  assert.ok(uses().every(([,n])=>n===0))
  const returned=f.run(back)
  assert.deepEqual(f.run(back),returned)
  assert.ok(returned.lines.every(l=>l.returned===l.held && !l.outside && !l.cleared))
  for(const [id,n] of uses()) assert.equal(n,id===wind?1:0)
  assert.deepEqual(f.stock().movements,f.initial.movements)
})

test('PK-27 · keine Ausgabe auf Vormerkung oder außerhalb des Fensters, Storno ohne Nutzung',t=>{
  const f=fixture(t)
  f.next(slot.pack)
  assert.throws(()=>f.save('issue',all))
  assert.deepEqual(f.stock(),f.initial)
  const g=fixture(t)
  g.save('confirm')
  g.next(slot.pack-1)
  assert.throws(()=>g.save('issue',all))
  g.next(slot.start-1)
  assert.throws(()=>g.save('issue',all))
  g.next(slot.end)
  assert.throws(()=>g.save('issue',all))
  const h=fixture(t)
  h.save('cancel',{reason:'Probe'})
  h.next(slot.start)
  assert.throws(()=>h.save('issue',all))
  assert.deepEqual(h.stock(),h.initial)
})

test('PK-27 · unzulässige Mengen, Fremdpositionen und falsche Rechte verwerfen die gesamte Auswahl',t=>{
  const f=fixture(t)
  f.book()
  const before=f.read()
  for(const items of [[],[mat(0)],[mat(-1)],[mat(0.5)],[mat(7)],[mat(1),mat(6)],
    [mat(1),{part:'C-1',qty:1}],[mat(1),{part:'vest-1',qty:3}]])
    assert.throws(()=>f.save('issue',{items}),JSON.stringify(items))
  assert.throws(()=>f.run(f.command('issue',all),false,['read','plan']))
  assert.deepEqual(f.read(),before)
  f.save('issue',{items:[mat(1)]})
  const prior=f.read()
  assert.throws(()=>f.save('return',{items:[mat(1),{part:'P-1',qty:1}]}))
  assert.throws(()=>f.save('return',{items:[mat(1),mat(1)]}))
  assert.throws(()=>f.save('cancel',{reason:'Probe'}))
  assert.deepEqual(f.read(),prior)
})

test('PK-27 · nachträgliche Sperre, Reparatur und fehlende Freigabe verhindern die gemeinsame Ausgabe',t=>{
  const f=fixture(t)
  f.book()
  for(const state of ['defect','repair','ready']) {
    f.stock({kind:'state',state,reason:'Probe'})
    assert.throws(()=>f.save('issue',all))
    assert.ok(f.read().lines.every(l=>l.issued===0))
  }
  f.stock({kind:'inspect',part:null,result:'pass'})
  assert.equal(line(f.save('issue',all)).issued,6)
})

test('PK-27 · Verspätung und ungeprüfte Rückgabe sperren Anschluss über ready hinaus ohne Hintergrundlauf',t=>{
  const f=fixture(t)
  f.book()
  f.save('issue',{items:[mat(6)]})
  const tomorrow={...slot}
  for(const k of ['pack','start','party','end','ready']) tomorrow[k]+=86400000
  const follow={key:'follow',ref:'Folgetag',action:'reserve',slot:tomorrow,model:'C',mats:6,reason:'Folgeauftrag'}
  f.next(slot.ready+1)
  assert.throws(()=>f.run(follow))
  f.save('return',all)
  assert.throws(()=>f.run(follow))
  f.save('check',{...all,reason:checked})
  assert.throws(()=>f.run(follow))
  f.save('release',{items:[mat(5)]})
  assert.throws(()=>f.run(follow))
  f.save('release',{...all,reason:checked})
  assert.equal(line(f.run(follow)).held,6)
})

test('PK-27 · bei Zählung nach Miettagen die tatsächliche Rückgabe nach Mitternacht einmal erfassen',t=>{
  const f=fixture(t,{daily:true})
  const order=f.book()
  const part=line(order,'wind').part
  const items=[{part,qty:1}]
  assert.equal(part,'wind-1')
  f.save('issue',{items})
  f.next(slot.end+6*3600000)
  const back=f.command('return',{items})
  f.run(back)
  f.run(back)
  const actual=f.stock(null,'2027-06-11').scenario.stock.wind.find(p=>p.id===part)
  assert.equal(actual.uses,2)
  assert.equal(actual.checkStatus,'Nutzungsgrenze erreicht')
  assert.equal(f.stock().scenario.stock.wind.find(p=>p.id===part).uses,0)
})

test('PK-27 · Defekt nach Ausgabe lässt Rückgabe und Nutzungszählung zu, Freigabe bleibt gesperrt',t=>{
  const f=fixture(t)
  const wind=line(f.book(),'wind')
  f.save('issue',all)
  f.stock({articleId:'wind',kind:'state',part:wind.part,state:'defect',reason:'Störung gemeldet'})
  const use={articleId:'wind',part:wind.part,start:day,end:day,issued:true}
  assert.throws(()=>f.stock({...use,kind:'hireUse'}),/Berechtigung|Schreibberechtigung/)
  assert.throws(()=>f.stock({...use,kind:'use'}),/Positionszustand/)
  f.next(slot.end)
  const back=f.command('return',all)
  const received=f.run(back)
  assert.ok(received.lines.every(l=>l.outside===0))
  assert.deepEqual(f.run(back),received)
  const p=f.stock().scenario.stock.wind.find(p=>p.id===wind.part)
  assert.equal(p.state,'defect')
  assert.equal(p.uses,1)
  assert.throws(()=>f.save('release',{...all,reason:checked}))
  assert.throws(()=>f.save('check',{...all,reason:checked}))
  assert.ok(f.read().lines.every(l=>!l.checked && !l.cleared))
  const ok=received.lines.filter(l=>l.id!=='wind').map(l=>({part:l.part,qty:l.returned}))
  f.save('check',{items:ok,reason:checked})
  const result=f.save('release',{items:ok})
  assert.equal(line(result,'wind').toCheck,1)
  assert.equal(line(result).cleared,6)
})

test('PK-27 · ungültige zweite Rückgabeposition verwirft auch die erste Nutzungsbuchung',t=>{
  const f=fixture(t)
  const {part}=line(f.book(),'wind')
  f.save('issue',all)
  f.next(slot.end)
  const before=f.read()
  const items=[{part,qty:1},mat(7)]
  assert.throws(()=>f.save('return',{items}))
  assert.deepEqual(f.read(),before)
  assert.deepEqual(f.stock(),f.initial)
  const returned=f.save('return',all)
  assert.equal(line(returned,'wind').returned,1)
  assert.equal(f.stock().scenario.stock.wind.find(p=>p.id===part).uses,1)
  const history=f.run({action:'history',ref})
  assert.deepEqual(history.map(e=>e.request.action),['reserve','confirm','issue','return'])
  assert.deepEqual(history.map(e=>e.at),[received,received,slot.start,slot.end])
})

test('PK-27 · SQLite-Abbruch nach Nutzungsbuchung verwirft Rückgabe, Zähler und Schlüssel gemeinsam',t=>{
  const f=fixture(t)
  const {part}=line(f.book(),'wind')
  f.save('issue',all)
  f.next(slot.end)
  const before=f.read()
  const back=f.command('return',all)
  const db=new DatabaseSync(f.path)
  try {
    db.exec(`CREATE TRIGGER stop_return AFTER INSERT ON dis_keys
      WHEN EXISTS (SELECT 1 FROM events WHERE json_extract(body,'$.kind')='hireUse')
      BEGIN SELECT RAISE(ABORT,'Abbruch nach Nutzung'); END`)
    assert.throws(()=>f.run(back),/Abbruch nach Nutzung/)
    assert.equal(db.prepare('SELECT count(*) AS n FROM dis_keys WHERE id=?').get(back.key).n,0)
    assert.deepEqual(f.read(),before)
    assert.deepEqual(f.stock(),f.initial)
    db.exec('DROP TRIGGER stop_return')
  } finally {db.close()}
  assert.ok(f.run(back).lines.every(l=>l.toReturn===0))
  assert.equal(f.stock().scenario.stock.wind.find(p=>p.id===part).uses,1)
  assert.equal(f.run({action:'history',ref}).filter(e=>e.request.action==='return').length,1)
})
