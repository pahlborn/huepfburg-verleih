import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {instant} from '../dev/lager/berlin.mjs'
import {openJournal} from '../dev/lager-journal/journal.mjs'
import {openDispatch} from '../dev/disposition/service.mjs'
import {seed,slot,received,examples} from '../dev/disposition/examples.mjs'

const reason='Geprüfter Beispielauftrag'
const shift=(days,s=slot)=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,typeof v==='number'?v+days*86400000:v]))
function fixture(t,mats=4) {
  const dir=mkdtempSync(join(tmpdir(),'dis-'))
  const path=join(dir,'dev.db')
  seed(path,{mats})
  let at=received,n=0
  const open=equipment=>openDispatch(path,{now:()=>at,equipment})
  let service=open()
  t.after(()=>{service.close(); rmSync(dir,{recursive:true})})
  const run=c=>service.run(c)
  const read=ref=>run({action:'read',ref})
  const write=(ref,action,fields={})=>run({action,key:'k'+ ++n,ref,reason,
    ...(!['reserve','block','unblock'].includes(action) && {version:read(ref).version}),...fields})
  const reserve=(ref,model,fields)=>write(ref,'reserve',{model,slot,...fields})
  function stock(kind,values,date='2027-05-01') {
    const j=openJournal(path,{dev:['stock','inspection']})
    try {j.write('dev',{articleId:'mat',id:'s'+ ++n,kind,date,reason,...values})}
    finally {j.close()}
  }
  return {run,read,write,reserve,stock,at:value=>{at=value},reopen:equipment=>{service.close();service=open(equipment)}}
}

test('D3 A16 · 6/4/2, angekündigte und nachgewiesene Eigenleistung',t=>{
  const f=fixture(t),ref='D3'
  const first=f.reserve(ref,'P')
  assert.deepEqual(first.lines.map(l=>l.id),['P'])
  assert.equal(first.mat,null)
  assert.equal(first.dueAt,examples.D3.dueAt)
  assert.throws(()=>f.write(ref,'confirm'))
  for (const [i,mats] of [4,4,3,4].entries()) {
    const o=f.write(ref,'edit',{mats})
    const {need,held,free,missing}=o.mat
    assert.deepEqual({need,held,free,missing},examples.D3.stages[i+1])
    assert.equal(o.dueAt,first.dueAt)
    assert.equal(o.ref,ref)
  }
  const site='Testwiese'
  assert.equal(f.write(ref,'own',{qty:2,site}).mat.missing,2)
  assert.throws(()=>f.write(ref,'confirm'))
  for (const fields of [{site,model:'C'},{site:'Anderer Ort',model:'P'}])
    assert.throws(()=>f.write(ref,'verify',fields))
  const verified=f.write(ref,'verify',{site,model:'P'})
  assert.equal(verified.mat.missing,0)
  assert.equal(verified.mat.held,4)
  assert.equal(f.write(ref,'confirm').status,'booked')
  const history=f.run({action:'history',ref})
  assert.equal(history[3].before.mats,4)
  assert.equal(history[3].after.mats,3)
})

test('D3 · erwartete Lieferung, Eingang, Sammelprüfung und bewusste Ergänzung',t=>{
  const f=fixture(t),ref='D3'
  f.reserve(ref,'P',{mats:4})
  f.stock('expected',{qty:2,expectedAt:'2027-05-02'})
  const complete=()=>f.write(ref,'edit',{mats:6})
  assert.throws(complete)
  f.at(instant('2027-05-03T10:00'))
  const [delivery]=f.read(ref).mat.expected
  assert.ok(delivery.late)
  f.stock('in',{part:'mat-2',qty:2,expectedId:delivery.id},'2027-05-03')
  assert.throws(complete)
  f.stock('inspect',{part:null,result:'pass'},'2027-05-03')
  assert.equal(f.read(ref).mat.held,4)
  assert.equal(f.read(ref).mat.free,2)
  assert.deepEqual(complete().lines.filter(l=>l.id==='mat').map(l=>l.held),[4,2])
  assert.equal(f.write(ref,'confirm').status,'booked')
})

test('D4 · Fristablauf, paralleler Bedarf, Neustart und Vorbereitungsgrenze',t=>{
  const f=fixture(t)
  const {dueAt}=f.reserve('A','P',{mats:4})
  for (let i=0;i<3;i++) {
    f.at(dueAt+i*86400000)
    f.reopen()
    const o=f.write('A','tick')
    assert.equal(o.dueAt,dueAt+(i+1)*86400000)
    assert.equal(o.mat.missing,2)
    assert.equal(o.status,'held')
    assert.throws(()=>f.reserve('B','P'))
    assert.throws(()=>f.reserve('C','C',{mats:1}))
    assert.equal(f.write('A','tick').notices.filter(e=>e.kind==='delay').length,i+1)
  }
  f.at(slot.pack)
  const last=f.write('A','tick')
  assert.equal(last.clock.personal,true)
  assert.equal(last.status,'held')
  assert.equal(last.notices.filter(e=>e.kind==='trusted').length,1)
  assert.equal(last.mat.held,4)
})

test('GA-01/02 · fester Bezug, Konkurrenz nach Vorschlag, Ersatz und historische Rückgabe',t=>{
  const f=fixture(t),when=shift(-1),kit={kit:true,slot:when}
  const a=f.reserve('A','P',kit)
  assert.deepEqual(a.lines.map(l=>l.part),['P-1','bag-P','fan-1'])
  assert.throws(()=>f.reserve('B','C',kit))
  const b=f.reserve('B','C',{...kit,allowMissingFan:true})
  assert.deepEqual(b.lines.map(l=>l.part),['C-1','bag-C'])
  assert.equal(b.missingFan,1)
  assert.throws(()=>f.write('B','confirm'))
  const part=examples.GA.proposal
  assert.throws(()=>f.write('B','propose',{part:'bag-P'}))
  assert.equal(f.write('B','propose',{part}).missingFan,1)
  f.reserve('X','M',kit)
  assert.throws(()=>f.write('B','replace',{part}),{code:'CONFLICT'})
  assert.equal(f.read('B').missingFan,1)
  f.write('X','cancel')
  assert.equal(f.write('B','replace',{part}).missingFan,0)
  f.write('B','confirm')
  f.at(when.start)
  const positionIds=f.read('B').lines.map(l=>JSON.stringify(['B',l.part]))
  for(const id of positionIds)f.write('B','pack',{positionIds:[id]})
  f.write('B','finishPack')
  const issued=f.write('B','issue',{positionIds})
  assert.ok(issued.lines.some(l=>l.part===part && l.issued===1))
  f.reopen({C:{bag:'bag-X',fan:'fan-3',alternatives:[]}})
  f.at(when.end)
  const back=f.write('B','return',{positionIds})
  assert.deepEqual(back.lines.map(l=>[l.part,l.returned]),[['C-1',1],['bag-C',1],['fan-2',1]])
  f.reopen()
  assert.equal(f.reserve('Y','C',{kit:true}).lines.at(-1).part,'fan-1')
})

test('PK-18 · Zubehörkonflikt schützt Ursprungsbuchung und Umbuchungsrecht',t=>{
  const f=fixture(t,6)
  f.reserve('A','P',{mats:6})
  const original=f.write('A','confirm')
  const target=shift(90)
  f.reserve('B','C',{slot:target,mats:2})
  const move={action:'move',version:original.version,ref:'A',key:'move',slot:target,logisticsChecked:true}
  assert.throws(()=>f.run(move))
  assert.deepEqual(f.read('A'),original)
  assert.throws(()=>f.reserve('X','P'))
  f.write('B','cancel')
  assert.throws(()=>f.run({...move,logisticsChecked:false}))
  assert.throws(()=>f.run({...move,slot:shift(91)}))
  const moved=f.run(move)
  assert.deepEqual(f.run(move),moved)
  assert.deepEqual(moved.slot,target)
  assert.deepEqual(moved.lines,original.lines)
  assert.throws(()=>f.write('A','move',{slot:shift(10),logisticsChecked:true}))
  assert.equal(f.reserve('X','P',{mats:6}).mat.held,6)
})

for (const reverse of [false,true]) test('A06 · Wochenendwechsel, umgekehrt = '+reverse,t=>{
  const f=fixture(t)
  const saturday=shift(2),sunday=shift(3)
  const slots=reverse?[sunday,saturday]:[saturday,sunday]
  f.reserve('X','P',{slot:slots[0],mats:4})
  assert.throws(()=>f.reserve('Y','P',{slot:slots[1],mats:4}))
  const weekend={checked:true,personAvailable:true,by:'DEV'}
  const wet=reverse?{...saturday,ready:sunday.start}:{...sunday,pack:saturday.end}
  assert.throws(()=>f.reserve('Y','P',{slot:wet,mats:4,weekend}))
  f.reserve('Y','P',{slot:slots[1],mats:4,weekend})
  for (const ref of ['X','Y']) assert.equal(f.write(ref,'edit',{mats:3}).status,'held')
})

test('Sperren · bestehende Vorgänge erhalten, neue blockieren, Übergaben separat',t=>{
  const f=fixture(t)
  const a=f.reserve('A','P',{mats:4})
  const interval={from:slot.start+60000,to:slot.start+3600000}
  const b=f.write('S','block',{type:'handover',...interval})
  assert.deepEqual(b.conflicts,[])
  assert.throws(()=>f.reserve('B','C',{slot:{...slot,delivery:true}}))
  assert.equal(f.read('A').version,a.version)
  const full=f.write('V','block',{type:'full',...interval})
  assert.deepEqual(full.conflicts,['A'])
  assert.ok(f.read('A').conflict)
  assert.throws(()=>f.reserve('B','C'))
  f.write('V','unblock',{blockKey:full.key})
  assert.ok(!f.read('A').conflict)
  assert.equal(f.reserve('B','C').status,'held')
})

test('PK-27 · tatsächliche Übergabesperre, Zeitfenster Rückholung und Mehrfachteilung',t=>{
  const f=fixture(t,6)
  assert.throws(()=>f.reserve('E','P',{slot:{...slot,collection:true,ready:slot.end}}))
  assert.throws(()=>f.reserve('E','P',{slot:{...slot,collection:'ja'}}))
  f.reserve('A','P',{mats:6})
  f.write('A','confirm')
  f.write('S','block',{type:'handover',from:slot.start+60000,to:slot.start+120000})
  f.at(slot.start+60000)
  assert.throws(()=>f.write('A','issue',{all:true}))
  f.at(slot.start+120000)
  f.write('A','issue',{all:true})
  assert.throws(()=>f.stock('split',{qty:3,part:'mat-1',newPart:'child'},'2027-06-10'))
  assert.throws(()=>f.stock('split',{qty:2,part:'child',newPart:'child2'},'2027-06-10'))
  f.at(slot.ready+1)
  assert.throws(()=>f.reserve('B','C',{slot:shift(1),mats:1}))
})

test('PK-27 · Nutzungsgrenze und Prüfung während verspäteter Rückgabe',t=>{
  for (const prior of [true,false]) {
    const f=fixture(t,6)
    if (prior) f.stock('use',{articleId:'wind',part:'wind-1',issued:true,start:'2027-05-01',end:'2027-05-01'})
    f.reserve('A','P',{mats:6})
    f.write('A','confirm')
    f.at(slot.start)
    f.write('A','issue',{all:true})
    const part='wind-1',articleId='wind',result='pass'
    f.at(shift(1).start)
    if (!prior) f.stock('inspect',{articleId,part,result},'2027-06-11')
    const back=f.write('A','return',{all:true})
    assert.ok(back.lines.every(l=>l.outside===0))
    assert.throws(()=>f.write('A','check',{all:true}))
    assert.throws(()=>f.write('A','release',{all:true}))
    f.stock('inspect',{articleId,part,result},'2027-06-11')
    f.write('A','check',{all:true})
    assert.ok(f.write('A','release',{all:true}).lines.every(l=>!l.toCheck))
  }
})

test('PK-27 · zwei Ausgaben derselben Charge schützen auch abgeteilte Mengen',t=>{
  const f=fixture(t,6)
  for(const model of ['P','C']) {
    f.reserve(model,model,{mats:3})
    f.write(model,'own',{site:'DEV',qty:3})
    f.write(model,'verify',{site:'DEV',model})
    f.write(model,'confirm')
  }
  f.at(slot.start)
  for (const model of ['P','C']) f.write(model,'issue',{all:true})
  assert.throws(()=>f.stock('out',{part:'mat-1',qty:-6},'2027-06-10'))
  assert.throws(()=>f.stock('split',{qty:3,part:'mat-1',newPart:'child'},'2027-06-10'))
  f.at(slot.ready+1)
  assert.throws(()=>f.reserve('B','M',{slot:shift(1),mats:1}))
})

test('Verspätung · verlängerte Trocknung erhält die Folgebuchung und verhindert die Ausgabe',t=>{
  const f=fixture(t,6)
  for (const [i,model] of ['P','C'].entries()) {
    f.reserve(model,model,{mats:6,slot:shift(i)})
    f.write(model,'confirm')
  }
  f.at(slot.start)
  f.write('P','issue',{all:true})
  f.at(slot.end)
  f.write('P','return',{all:true})
  f.write('P','delay',{ready:shift(1).party,reason:'Trocknung'})
  const next=f.read('C')
  assert.equal(next.status,'booked')
  assert.ok(next.conflict)
  f.at(shift(1).start)
  assert.throws(()=>f.write('C','issue',{all:true}))
})

test('GA · Vormerkung nur auf ausdrückliche Anforderung erweitern',t=>{
  const f=fixture(t)
  f.reserve('A','P',{kit:true})
  f.reserve('B','C',{kit:true,allowMissingFan:true})
  f.write('B','propose',{part:'fan-2'})
  f.write('A','cancel')
  assert.equal(f.write('B','edit',{mats:4}).missingFan,1)
  const changed=f.write('B','edit',{kit:true})
  assert.equal(changed.missingFan,0)
  assert.equal(changed.proposal,undefined)
})
