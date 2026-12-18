import test from 'node:test'
import assert from 'node:assert/strict'
import {execute} from '../dev/lager-journal/service.mjs'
import {openJournal} from '../dev/lager-journal/journal.mjs'

const asOf='2027-06-10'
const from=Date.parse(asOf+'T09:00:00+02:00'),to=from+3600000
const reason='Beispielbestand'
const fields=(name,mode='bulk')=>({number:'Nr-'+name,name,mode,kind:'Zubehör',unit:'Stück'})
function setup(t,settings={}) {
  const journal=openJournal(':memory:',{local:['catalog','stock','inspection']})
  t.after(()=>journal.close())
  let seq=0
  const event=(articleId,kind,values={})=>({id:'V-'+ ++seq,articleId,kind,date:asOf,...values})
  const request=(payload,overrides={})=>{
    const response=execute(journal,{...payload,scenario:{asOf,from,to,...settings,...overrides}})
    assert.equal(response.ok,true,response.message)
    assert.equal(response.revision,'R02')
    return response
  }
  const write=(...events)=>request({action:'write',events})
  const read=(query='',overrides)=>request({action:'read',query},overrides)
  return {event,write,read}
}

test('K01 · Dienst verwendet neue Stückliste und erhält explizite historische Auswahl',t=>{
  const {event,read,write}=setup(t)
  write(...['M','P','C','mat','vest','wind','water'].map(id=>event(id,'article',{fields:{...fields(id,['mat','vest','water'].includes(id)?'bulk':'single'),...id!=='water'&&{bookingRole:id}}})))
  function lines(selection) {
    const {preview}=read('',{request:{ref:'Probe',selection}})
    return Object.fromEntries(preview.rows.map(row=>[row.id,row.gross]))
  }
  for (const [model,qty] of [['M',5],['P',6],['C',6]]) {
    assert.equal(lines({model,version:1}).vest,2)
    assert.equal(lines({model}).vest??0,0)
    for (const set of ['S1','S2']) {
      const row=lines({model,offers:[set]})
      assert.equal(row.vest,2)
      assert.equal(row.mat,qty)
      assert.equal(row.wind,1)
      if (set==='S2') assert.equal(row.water,null)
    }
  }
})

for (const [label,inspection] of [
  ['Tage',{days:90,reminders:[14,2]}],
  ['Monate',{months:12,fixed:true,fixedAllowed:true,reminders:[30,5]}],
  ['Vermietungen',{uses:2,count:'rental'}],
  ['Prüffrei',null],
  ['Kombiniert',{months:6,uses:2,count:'day',fixed:true,fixedAllowed:true,reminders:[7,1]}]
]) test('K02 / K03 · Inventarnummer, Verfügbarkeit und reine Namensänderung · '+label,t=>{
  const {event,write,read}=setup(t,{request:{ref:'Probe',selection:{extra:[{id:'wind',qty:1}]}}})
  const part='Interne-ID'
  const make=(kind,values)=>event('wind',kind,values)
  write(make('article',{fields:{...fields('Windmesser','single'),inspection}}),
    event('mat','article',{fields:fields('Matte')}),
    make('in',{part,qty:1,inventory:'INV-777',reason}),
    make('inspect',{part,result:'pass'}))
  for (let count=0;count<=2;count++) {
    if (count) write(make('use',{part,start:asOf,end:asOf,issued:true}))
    const expected=inspection?.uses===count?0:1
    const check=response=>{
      assert.deepEqual(response.matches,['wind'])
      const [position]=response.scenario.stock.wind
      assert.equal(position.id,part)
      assert.equal(position.inventory,'INV-777')
      assert.deepEqual(response.catalog.articles.find(a=>a.id==='wind').inspection,inspection)
      assert.equal(response.summary.wind.free,expected)
      assert.equal(response.preview.rows.find(r=>r.id==='wind').segments[0].free,expected)
    }
    check(read('INV-777'))
    const name='Gerät '+count
    write(make('edit',{fields:{name}}))
    const after=read('INV-777')
    check(after)
    assert.equal(after.catalog.articles.find(a=>a.id==='wind').name,name)
  }
  assert.deepEqual(read('INV-778').matches,[])
})

test('K03 · fehlende Prüfregel und Prüffreiheit ergeben verschiedene Freigaben',t=>{
  const {event,write,read}=setup(t)
  write(event('mat','article',{fields:fields('Matte')}),event('mat','in',{part:'A',qty:1,reason}))
  const initial=read()
  assert.equal(initial.catalog.articles[0].inspection,undefined)
  assert.equal(initial.summary.mat.free,0)
  write(event('mat','edit',{fields:{inspection:null}}))
  assert.equal(read().summary.mat.free,1)
})

test('MIN-01 · Vermietung, Defekt und Freigabe trennen Schwelle und Engpass',t=>{
  const bindings=[{ref:'Vermietung',from,to,items:[{id:'mat',part:'extern',qty:5}]}]
  const {event,write,read}=setup(t,{bindings,request:{ref:'Probe',selection:{extra:[{id:'mat',qty:1}]}}})
  const make=(kind,data)=>event('mat',kind,data)
  write(make('article',{fields:{...fields('Matte'),inspection:null,minimum:12}}),
    make('in',{part:'extern',qty:5,reason}),make('in',{part:'intern',qty:7,reason}))
  const check=(ready,free,warning)=>{
    const {summary,preview}=read()
    assert.equal(summary.mat.total,12)
    assert.equal(summary.mat.ready,ready)
    assert.equal(summary.mat.free,free)
    assert.equal(summary.mat.warning,warning)
    assert.equal(preview.rows.find(r=>r.id==='mat').segments[0].missing,0)
  }
  check(12,7,false)
  write(make('split',{part:'intern',newPart:'D',qty:1}),
    make('state',{part:'D',state:'defect',reason}))
  check(11,6,true)
  write(make('edit',{fields:{minimum:null}}))
  check(11,6,false)
  write(make('edit',{fields:{minimum:12}}),make('state',{part:'D',state:'ready',reason}))
  check(11,6,true)
  write(make('inspect',{part:null,result:'pass'}))
  check(12,7,false)
})

test('GA-04 · Sollbestand erzeugt weder Schwelle noch Zugang',t=>{
  const {event,write,read}=setup(t)
  const target={mat:6,vest:2,wind:1}
  for (const [id,qty] of Object.entries(target)) {
    write(event(id,'article',{fields:fields(id,id==='wind'?'single':'bulk')}),
      event(id,'edit',{fields:{target:qty}}))
  }
  const response=read()
  assert.deepEqual(response.movements,[])
  for (const [id,qty] of Object.entries(target)) {
    const row=response.summary[id]
    assert.equal(row.target,qty)
    assert.equal(row.minimum,null)
    assert.equal(row.total,null)
    assert.equal(row.ready,null)
    assert.equal(row.free,null)
    assert.equal(row.warning,false)
    assert.equal(response.scenario.stock[id],undefined)
  }
  write(event('mat','zero'))
  assert.equal(read().summary.mat.total,0)
})

test('R1a · Prüfwechsel zur Berliner Mitternacht unabhängig vom gewählten Stichtag',t=>{
  const split=Date.parse('2027-06-11T00:00:00+02:00')
  const {event,write,read}=setup(t,{from:split-4*3600000,to:split+8*3600000})
  write(event('mat','article',{fields:{...fields('Matte'),inspection:{months:12}}}),
    event('mat','in',{part:'A',qty:11,reason}),
    event('mat','inspect',{part:null,result:'pass'}))
  write(event('mat','inspect',{part:null,date:'2027-06-11',result:'fail'}))
  for (const asOf of ['2027-06-10','2027-06-11']) {
    const {summary,preview}=read('',{asOf})
    assert.deepEqual(preview.rows[0].segments.map(s=>s.free),[11,0])
    assert.equal(preview.rows[0].segments[1].from,split)
    assert.equal(summary.mat.free,0)
    assert.equal(summary.mat.ready,asOf==='2027-06-10'?11:0)
  }
  assert.equal(read('',{to:split}).summary.mat.free,11)
  assert.equal(read('',{from:split}).summary.mat.free,0)
  write(event('mat','inspect',{part:null,date:'2027-06-11',result:'pass'}))
  assert.equal(read().summary.mat.free,11)
})

test('R1a · kein durchgängiges Einzelstück trotz je eines verfügbaren Exemplars',t=>{
  const split=Date.parse('2027-06-11T00:00:00+02:00')
  const {event,write,read}=setup(t,{from:split-1,to:split+1,leadHours:1,checkHours:0,
    request:{ref:'Q',selection:{extra:[{id:'wind',qty:1}]}}})
  write(event('wind','article',{fields:{...fields('Wind','single'),inspection:null}}),
    event('wind','in',{part:'A',inventory:'A',qty:1,reason}),
    event('wind','out',{part:'A',date:'2027-06-11',qty:-1,reason}),
    event('wind','in',{part:'B',inventory:'B',qty:1,reason,date:'2027-06-11'}))
  const {summary,preview}=read()
  assert.equal(summary.wind.free,0)
  assert.deepEqual(preview.rows[0].segments.map(s=>[s.free,s.missing]),[[1,1],[1,1]])
  assert.equal(preview.rows[0].orderBy,split-1-3600000)
})

test('R1a · Zeitraum mit Bindung vor der Artikelanlage, unabhängig vom Stichtag',t=>{
  const split=Date.parse('2027-06-11T00:00:00+02:00')
  const {event,write,read}=setup(t,{from:split-1,to:split+1,
    request:{ref:'Q',selection:{extra:[{id:'wind',qty:1}]}}})
  write(event('wind','article',{fields:{...fields('Wind','single'),inspection:null}}),
    event('wind','in',{part:'A',inventory:'A',qty:1,reason}),
    event('wind','out',{part:'A',date:'2027-06-11',qty:-1,reason}),
    event('wind','in',{part:'B',inventory:'B',qty:1,reason,date:'2027-06-11'}))
  for (const from of [split-1,split]) {
    const bindings=[{ref:'Alt',from,to:from+1,items:[{id:'other',qty:1}]}]
    const {preview}=read('',{asOf:'2027-06-09',bindings})
    assert.equal(preview.rows.find(r=>r.id==='other').known,false)
    assert.deepEqual(preview.rows.find(r=>r.id==='wind').segments.map(s=>s.missing),[1,1])
  }
})

test('K03 R1-A · Sammelprüfung und Wechsel am selben Tag',t=>{
  const {event,write,read}=setup(t)
  write(event('mat','article',{fields:{...fields('Matte'),inspection:{days:30}}}),
    event('mat','in',{part:'A',qty:1,reason}),
    event('mat','inspect',{part:null,result:'pass'}))
  assert.equal(read().scenario.stock.mat[0].due,'2027-07-10')
  write(event('mat','edit',{fields:{inspection:null}}))
  const current=read()
  assert.equal(current.scenario.stock.mat[0].due,null)
  assert.equal(current.inspections[0].due,'2027-07-10')
})
