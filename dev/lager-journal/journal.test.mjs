import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openJournal} from './journal.mjs'
import {exportAt,previewAt} from './adapter.mjs'
import {example} from './examples.mjs'
import {midnight} from '../lager/berlin.mjs'
import {preview} from '../lager/engine.mjs'

const rights={owner:['stock','catalog','inspection'],viewer:[],stock:['stock'],checker:['inspection']}
const first='2027-01-01'
const fields={name:'Matte',number:'Hand / 01',unit:'Stück',kind:'Zubehör',mode:'bulk'}
const reason='Beispiel'
const part='P'
const request={ref:'Probe',selection:{extra:[{id:'mat',qty:1}]}}
const windowAt=asOf=>({asOf,from:midnight(asOf),to:midnight(asOf)+3600000,request})

function setup(t,mode='bulk',inspection={months:12}) {
  const dir=mkdtempSync(join(tmpdir(),'hb-journal-'))
  const path=join(dir,'dev.sqlite')
  let db=openJournal(path,rights)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  let id=0
  function send(kind,data={},date=first,actor='owner') {
    const e={id:'E'+(++id),date,articleId:'mat',kind,...data}
    assert.equal(db.write(actor,e),true)
    return e
  }
  send('article',{fields:{...fields,mode,inspection}})
  const read=(day='2030-01-01')=>db.snapshot(day)
  const parts=d=>read(d).scenario.stock.mat
  const inspect=(date=first,result='pass')=>send('inspect',{part:mode==='bulk'?null:part,result},date)
  const segment=d=>previewAt(db,windowAt(d)).rows[0].segments[0]
  const add=(qty=1,extra={},date=first)=>send('in',{part,qty,reason,
    ...(mode==='single'?{inventory:'persönliche Nr. 1'}:{}),...extra},date)
  return {send,read,parts,inspect,segment,add,get db(){return db},
    restart(){db.close();db=openJournal(path,rights)}}
}

test('J01 · eigene Nummern, unveränderte Identität und historischer Stand',t=>{
  const f=setup(t,'single')
  f.add()
  f.send('edit',{fields:{number:'Neu 33',name:'Andere Bezeichnung'}},'2027-01-02')
  f.send('inventory',{part,number:'Gerät / 7'},'2027-01-02')
  assert.equal(f.read(first).catalog.articles[0].number,fields.number)
  assert.equal(f.parts(first)[0].inventory,'persönliche Nr. 1')
  assert.equal(f.parts()[0].inventory,'Gerät / 7')
  assert.equal(f.parts()[0].id,part)
  assert.throws(()=>f.add(1,{part:'neu',inventory:'Gerät / 7'},'2027-01-03'))
  assert.throws(()=>f.send('article',{articleId:'neu',fields:{...fields,number:'Neu 33'}},'2027-01-03'))
  assert.throws(()=>f.add(1,{part:'neu',inventory:''}))
  assert.throws(()=>f.send('edit',{fields:{id:'neu'}}))
  assert.throws(()=>f.send('edit',{fields:{mode:'bulk'}}))
})

test('J01 · Verteilung und Aufteilung sind keine Zugänge',t=>{
  const f=setup(t)
  const garage={qty:6,site:'Garage',place:'Regal 2 / Fach 3'}
  const trailer={qty:4,site:'Anhänger',place:'Fach A'}
  f.add(10,{locations:[garage,trailer]})
  f.send('place',{part,locations:[{...garage,qty:4},{...trailer,qty:6}]})
  assert.throws(()=>f.send('place',{part,locations:[garage,garage]}))
  f.send('split',{part,qty:4,newPart:'T',remainingLocations:[garage],locations:[trailer]})
  assert.deepEqual(f.read().locations.map(x=>x.qty),[6,4])
  assert.deepEqual(f.parts().map(x=>x.qty),[6,4])
  assert.equal(f.read().movements.length,1)
  assert.throws(()=>f.send('out',{part,qty:-1,reason}))
})

test('J02 / A02 · angekündigt, Teilzugang, Prüfung, Reparatur und Wiederfund',t=>{
  const f=setup(t)
  const plan=f.send('expected',{qty:10,expectedAt:'2027-01-02'})
  assert.equal(f.segment(first).free,null)
  f.send('zero')
  assert.equal(f.segment(first).free,0)
  const e=f.add(6,{expectedId:plan.id},'2027-01-02')
  assert.equal(f.db.write('owner',e),false)
  assert.equal(f.segment('2027-01-02').free,0)
  assert.equal(f.read().scenario.expected[0].qty,4)
  f.inspect('2027-01-03')
  f.send('split',{part,newPart:'defekt',qty:1},'2027-01-04')
  const state=(state,date)=>f.send('state',{part:'defekt',state,reason,plannedEnd:'2027-01-05'},date)
  state('repair','2027-01-04')
  assert.equal(f.segment('2027-01-06').free,5)
  state('ready','2027-01-07')
  assert.equal(f.segment('2027-01-07').free,5)
  f.inspect('2027-01-08')
  state('lost','2027-01-09')
  f.inspect('2027-01-10')
  state('ready','2027-01-11')
  assert.equal(f.segment('2027-01-11').free,5)
  f.inspect('2027-01-12')
  f.add(4,{part:'Rest',expectedId:plan.id},'2027-01-13')
  assert.equal(f.segment('2027-01-13').free,6)
  f.inspect('2027-01-14')
  f.restart()
  assert.deepEqual([3,5,8,9,11,14].map(n=>f.segment('2027-01-'+String(n).padStart(2,'0')).free),[6,5,6,5,5,10])
  assert.equal(f.read().scenario.expected[0].qty,0)
})

test('J03 · 12/10/11, Neustart, Wiederholung, Kollision und Rückdatierung',t=>{
  const f=setup(t)
  f.add(12)
  f.send('out',{part,qty:-2,reason},'2027-01-02')
  const last=f.send('correction',{part,qty:1,reason},'2027-01-03')
  f.restart()
  assert.equal(f.db.write('owner',last),false)
  assert.throws(()=>f.db.write('owner',{...last,qty:9}))
  const before=f.read()
  for (const item of [{qty:-11},{qty:0},{qty:1,reason:' '},{qty:0.5},{qty:2,date:'2027-02-29'}])
    assert.throws(()=>f.send('correction',{part,reason,...item}))
  assert.deepEqual(f.read(),before)
  assert.deepEqual([first,'2027-01-02','2027-01-03'].map(d=>f.parts(d)[0].qty),[12,10,11])
  assert.deepEqual(before.movements.map(x=>x.qty),[12,-2,1])
})

test('D6 · kein Schreibrecht durch Meldungsdaten oder fremden Funktionsbereich',t=>{
  const f=setup(t)
  f.add(3)
  for(const actor of ['viewer','unknown','checker'])
    assert.throws(()=>f.send('out',{part,qty:-1,reason,rights:['stock']},first,actor),/Schreibberechtigung/)
  assert.throws(()=>f.send('edit',{fields:{name:'Y'}},first,'stock'),/Schreibberechtigung/)
  assert.throws(()=>f.send('inspect',{part:null,result:'pass'},first,'stock'),/Schreibberechtigung/)
  f.send('inspect',{part:null,result:'pass'},first,'checker')
  assert.equal(f.segment(first).free,3)
})

for (const fixed of [false,true]) test('J04 · vorgezogene Prüfung und Nachprüfung, fester Turnus '+fixed,t=>{
  const f=setup(t,'single',{months:12,fixed,fixedAllowed:fixed})
  f.add()
  f.inspect('2027-06-01')
  f.inspect('2028-04-01','fail')
  assert.equal(f.parts('2028-04-01')[0].state,'ready')
  assert.equal(f.segment('2028-04-01').free,0)
  f.inspect('2028-04-02')
  f.inspect('2028-04-03')
  assert.deepEqual(f.read().inspections.map(x=>x.due),
    ['2028-06-01','2028-06-01',fixed?'2029-06-01':'2029-04-02',fixed?'2029-06-01':'2029-04-03'])
  assert.throws(()=>f.send('edit',{fields:{inspection:{months:12,fixed:true}}}))
})

for (const count of ['rental','day']) test('LAG-N01/02 · Wochenende und Storno · '+count,t=>{
  const f=setup(t,'single',{uses:count==='day'?3:1,count})
  f.add()
  f.inspect()
  const e={part,start:'2027-03-26',end:'2027-03-28'}
  f.send('use',{...e,issued:false},e.end)
  assert.equal(f.parts()[0].uses,0)
  assert.equal(f.segment(e.end).free,1)
  f.send('use',{...e,issued:true},e.end)
  assert.equal(f.parts()[0].uses,count==='day'?3:1)
  assert.equal(f.segment(e.end).free,0)
  assert.equal(f.parts()[0].due,null)
  assert.deepEqual(f.parts()[0].reminders,[])
})

test('LAG-N03 · Gesamtprüfung, kein gemeinsamer Zähler, Defekt bleibt gesperrt',t=>{
  const f=setup(t)
  f.add(12)
  f.inspect()
  f.send('use',{part,start:first,end:first,issued:true})
  f.send('split',{part,newPart:'D',qty:1})
  f.send('state',{part:'D',state:'defect',reason})
  assert.ok(f.parts().every(p=>p.due==='2028-01-01' && !('uses' in p)))
  assert.equal(f.segment(first).free,11)
  assert.throws(()=>f.send('inspect',{part,result:'pass'}))
  assert.throws(()=>f.send('edit',{fields:{inspection:{uses:1,count:'day'}}}))
})

test('LAG-N04 · Standard und Ersetzung der Kalendervorläufe ohne Versand',t=>{
  const f=setup(t)
  f.add()
  f.inspect('2027-05-31')
  f.send('edit',{fields:{inspection:{months:12,reminders:[14,2]}}},'2028-01-01')
  assert.deepEqual(f.parts('2027-12-01')[0].reminders,['2028-05-01','2028-05-24','2028-05-30'])
  assert.deepEqual(f.parts()[0].reminders,['2028-05-17','2028-05-29'])
})

test('J04 · Zeit oder Nutzung allein genügt, fehlende Regel und prüffrei unterscheiden',t=>{
  const f=setup(t,'single',{months:12,uses:1,count:'rental'})
  f.add()
  f.inspect()
  f.send('use',{part,start:first,end:first,issued:true})
  assert.equal(f.segment(first).free,0)
  f.inspect('2027-01-02')
  assert.equal(f.segment('2028-01-01').free,1)
  assert.equal(f.segment('2028-01-02').free,0)
  const g=setup(t,'bulk',null)
  g.add()
  assert.equal(g.parts()[0].checkStatus,'Prüffrei')
  g.send('state',{part,state:'lost',reason})
  g.send('state',{part,state:'ready',reason})
  assert.equal(g.segment(first).free,0)
  g.inspect()
  assert.equal(g.segment(first).free,1)
  g.send('article',{articleId:'other',fields:{...fields,number:'Sonstige'}})
  g.send('in',{articleId:'other',part:'X',qty:1,reason})
  assert.equal(g.read().scenario.stock.other[0].checkStatus,'Prüfnachweis ungeklärt')
})

for (const id of ['R1','R6']) test('D01 · Journaladapter wie Übergabe '+id,t=>{
  const f=setup(t,'bulk',{months:6})
  const ref=example(id)
  f.add(11,{part:'M-11',locations:ref.locations},'2027-01-15')
  f.inspect('2027-06-01')
  const data=exportAt(f.db,ref.scenario)
  assert.deepEqual(data.locations,ref.locations)
  assert.deepEqual(data.inspections,ref.inspections)
  const expected=preview(ref.scenario,ref.catalog).rows[0]
  assert.deepEqual(preview(data.scenario,data.catalog).rows[0].segments,expected.segments)
  assert.deepEqual(previewAt(f.db,ref.scenario).rows[0].segments,expected.segments)
})

test('J04 · Jahresprüfung am 1. April statt am 1. Juni',t=>{
  for (const fixed of [false,true]) {
    const f=setup(t,'single',{months:12,fixed,fixedAllowed:fixed})
    f.add()
    f.inspect('2027-06-01')
    f.inspect('2028-04-01')
    assert.equal(f.parts()[0].due,fixed?'2029-06-01':'2029-04-01')
  }
})
