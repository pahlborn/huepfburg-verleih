import {openJournal} from './journal.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
const rights={w:['catalog','stock','inspection'],s:['stock'],c:['catalog'],i:['inspection'],v:[]}
const date='2027-01-01',part='lot', articleId='x',reason='QA'
function setup(t, mode='bulk', inspection={months:12}) {
 const dir=mkdtempSync(tmpdir()+'/QA42-'), path=dir+'/data.sqlite'
 let db=openJournal(path,rights)
 t.after(()=>{db.close();rmSync(dir,{recursive:true})})
 let seq=0
 const event=(kind,data={})=>({kind,id:'STEP-'+(++seq),date,articleId,...data})
 const put=(kind,data,actor='w')=>{const e=event(kind,data); assert.equal(db.write(actor,e),true);return e}
 const snapshot=(asof='2029-01-01')=>db.snapshot(asof)
 const lots=(asof)=>snapshot(asof).scenario.stock.x
 const count=(asof)=>lots(asof).reduce((n,x)=>n+x.qty,0)
 const deny=(e,actor='w')=>{const before=snapshot();assert.throws(()=>db.write(actor,e));assert.deepEqual(snapshot(),before)}
 const fields={number:'Test 1',name:'A',kind:'Demo',unit:'Stück',mode,inspection}
 put('article',{fields})
 const add=(qty=1,props={})=>put('in',{part,qty,reason,...(mode==='single'?{inventory:'Gerät A'}:{}),...props})
 return {add,put,event,snapshot,lots,fields,deny,count,write:(e,a='w')=>db.write(a,e),restart(){db.close();db=openJournal(path,rights)}}
}
test('J01 stable IDs, two manual numbers, duplicate rejection',t=>{
 const f=setup(t,'single')
 f.add()
 f.put('edit',{date:'2027-01-02',fields:{number:'NEU 22',name:'B'}})
 f.put('inventory',{date:'2027-01-02',part,number:'Inventar/NEU'})
 for(const [d,number,inventory] of [[date,'Test 1','Gerät A'],['2027-01-02','NEU 22','Inventar/NEU']]){
  assert.equal(f.snapshot(d).catalog.articles.find(x=>x.id===articleId).number,number)
  assert.equal(f.lots(d)[0].inventory,inventory)
  assert.equal(f.lots(d)[0].id,part)
 }
 f.deny(f.event('article',{date:'2027-01-02',articleId:'y',fields:{...f.fields,number:'NEU 22'}}))
 f.deny(f.event('in',{date:'2027-01-02',part:'b',qty:1,inventory:'Inventar/NEU',reason}))
})
test('J01 split and redistribute without gain; over-allocation rejected',t=>{
 const f=setup(t)
 f.add(10)
 const places=(a,b)=>[{site:'Ort 1',place:'links',qty:a},{site:'Ort 2',place:'rechts',qty:b}]
 for(const p of [places(6,4),places(2,8)]){
  f.put('place',{part,locations:p})
  assert.equal(f.count(),10)
  assert.equal(f.snapshot().locations.reduce((n,x)=>n+x.qty,0),10)
 }
 f.deny(f.event('place',{part,locations:places(5,6)}))
})
test('J03 replay, collision, nonnegative, date, reopen',t=>{
 const f=setup(t)
 f.add(12)
 f.put('out',{date:'2027-01-02',part,qty:-2,reason})
 const e=f.put('correction',{date:'2027-01-03',part,qty:1,reason})
 f.restart()
 assert.equal(f.write(e),false)
 for(const [day,q] of [[1,12],[2,10],[3,11]]) assert.equal(f.count('2027-01-0'+day),q)
 f.deny({...e,qty:2})
 for(const patch of [{qty:-12},{reason:'  '},{qty:0},{date:'2027-02-29'}]) f.deny({...e,id:'neg',...patch})
 assert.equal(f.snapshot().movements.length,3)
})
test('J03 deterministic 120-day model and backdated overdraw',t=>{
 const f=setup(t)
 f.add(25)
 let q=25
 const expected=[]
 for(let i=1;i<=120;i++) {
  const d=new Date(Date.parse(date)+86400000*i).toISOString().slice(0,10)
  const qty=[1,4,-3,2,-1,-2][i%6]
  q+=qty
  const e=f.put('correction',{part,qty,date:d,reason})
  assert.equal(f.write(e),false)
  expected.push([d,q])
 }
 f.restart()
 for(const [d,x] of expected) assert.equal(f.count(d),x)
 f.deny(f.event('out',{part,qty:-26,reason}))
})
test('D6 least privilege and caller payload',t=>{
 const f=setup(t)
 f.add(5)
 for(const a of ['v','i','c','unknown']) f.deny(f.event('out',{part,qty:-1,reason,rights:['stock']}),a)
 for(const a of ['v','c','s']) f.deny(f.event('inspect',{part:null,result:'pass'}),a)
 for(const a of ['v','s','i']) f.deny(f.event('edit',{fields:{name:'Y'}}),a)
 f.put('inspect',{part:null,result:'pass'},'i')
 f.put('out',{part,qty:-1,reason},'s')
 f.put('edit',{fields:{name:'Y'}},'c')
})
for(const fixed of [false,true]) test('J04 early annual inspection, fixed='+fixed,t=>{
 const f=setup(t,'single',fixed?{months:12,fixed:true,fixedAllowed:true}:{months:12})
 f.add()
 f.put('inspect',{part,date:'2027-06-01',result:'pass'})
 f.put('inspect',{part,date:'2028-04-01',result:'pass'})
 assert.equal(f.lots()[0].due,fixed?'2029-06-01':'2029-04-01')
 assert.equal(f.snapshot().inspections.length,2)
})
for(const count of ['rental','day']) test('LAG-N01/02 DST weekend '+count,t=>{
 const f=setup(t,'single',{months:12,uses:5,count})
 f.add()
 f.put('inspect',{part,result:'pass'})
 const start='2027-03-26',end='2027-03-28'
 for(const issued of [false,true]) {
   f.put('use',{part,date:end,start,end,issued})
   assert.equal(f.lots(end)[0].uses,issued?(count==='rental'?1:3):0)
 }
})
test('LAG-N03 article inspection does not apply to subsequent arrivals',t=>{
 const f=setup(t)
 f.add(11)
 f.put('inspect',{part:null,result:'pass'})
 f.add(1,{part:'late',date:'2027-01-02'})
 const [a,b]=f.lots()
 assert.equal(a.result,'pass')
 assert.notEqual(b.result,'pass')
 f.deny(f.event('inspect',{part,date:'2027-01-03',result:'pass'}))
})
test('J03 two independent connections and conflicting retry',t=>{
 const dir=mkdtempSync(tmpdir()+'/QA42-'), path=dir+'/data.sqlite'
 const a=openJournal(path,rights),b=openJournal(path,rights)
 t.after(()=>{a.close();b.close();rmSync(dir,{recursive:true})})
 const common={date,articleId,part,reason}
 a.write('w',{id:'cat',kind:'article',date,articleId,fields:{number:'M',kind:'Demo',name:'Beispiel',unit:'Stück',mode:'bulk',inspection:null}})
 a.write('w',{id:'in',kind:'in',...common,qty:3})
 const out={id:'out',kind:'out',...common,qty:-2}
 assert.equal(b.write('w',out),true)
 assert.equal(a.write('w',out),false)
 assert.throws(()=>a.write('w',{...out,id:'out2'}))
 assert.deepEqual(a.snapshot(date),b.snapshot(date))
 assert.equal(a.snapshot(date).scenario.stock.x[0].qty,1)
})
test('J04 fixed cadence after failed early inspection and recheck',t=>{
 const f=setup(t,'single',{months:12,fixed:true,fixedAllowed:true})
 f.add()
 for (const [date,result] of [['2027-06-01','pass'],['2028-04-01','fail'],['2028-04-02','pass']])f.put('inspect',{part,date,result})
 assert.equal(f.lots()[0].due,'2029-06-01')
})
test('J04 LAG-N04 May reminders, customization without new inspection',t=>{
 const f=setup(t,'bulk',{months:12})
 f.add(12)
 f.put('inspect',{part:null,date:'2027-05-31',result:'pass'})
 const reminders=d=>f.lots(d)[0].reminders
 assert.deepEqual(reminders('2027-06-01'),['2028-05-01','2028-05-24','2028-05-30'])
 f.put('edit',{date:'2027-10-01',fields:{inspection:{months:12,reminders:[14,2]}}})
 assert.deepEqual(reminders('2027-12-01'),['2028-05-17','2028-05-29'])
})
test('A02 expected, partial, remaining, reject excess, split, repair, lost',t=>{
 const f=setup(t)
 const announcement=f.put('expected',{qty:10,expectedAt:'2027-01-03'})
 assert.equal(f.lots(),undefined)
 const e=f.add(6,{expectedId:announcement.id})
 assert.equal(f.snapshot().scenario.expected[0].qty,4)
 assert.equal(f.count(),6)
 assert.equal(f.write(e),false)
 f.deny(f.event('in',{part:'more',qty:5,expectedId:announcement.id,reason}))
 f.put('inspect',{part:null,result:'pass'})
 f.put('split',{qty:2,part,newPart:'split'})
 f.put('state',{part:'split',state:'repair',plannedEnd:'2027-01-15',reason})
 assert.equal(f.lots('2027-02-01')[1].state,'repair')
 f.put('state',{part:'split',state:'lost',date:'2027-02-01',reason})
 f.put('state',{part:'split',state:'ready',date:'2027-02-02',reason})
 assert.equal(f.lots()[1].checkStatus,'Kontrolle offen')
 f.put('inspect',{part:null,date:'2027-02-03',result:'pass'})
 assert.equal(f.lots('2027-02-03')[1].checkStatus,'Geprüft')
 assert.equal(f.count(),6)
})
test('J04 usage first, then time first',t=>{
 const f=setup(t,'single',{months:12,uses:1,count:'day'})
 f.add()
 f.put('inspect',{part,result:'pass'})
 f.put('use',{date:'2027-01-02',part,start:'2027-01-02',end:'2027-01-02',issued:true})
 assert.equal(f.lots('2027-01-02')[0].checkStatus,'Nutzungsgrenze erreicht')
 f.put('inspect',{date:'2027-01-03',part,result:'pass'})
 assert.equal(f.lots('2028-01-03')[0].checkStatus,'Heute fällig')
 assert.equal(f.lots('2028-01-04')[0].checkStatus,'Überfällig')
})
import {previewAt,exportAt} from './adapter.mjs'
function scenario(asOf=date){
 const from=Date.parse(asOf)+3600000
 return {asOf,from,to:from+3600000,request:{ref:'SYN',selection:{extra:[{id:articleId,qty:1}]}},stock:{x:[{qty:10}]}}
}
function row(f,d){return previewAt(f,scenario(d)).rows[0]}
for(const state of ['lost','retired']){
 test('adapter '+state+' single excluded and controlled after return',t=>{
  const f=setup(t,'single',null)
  f.add()
  f.put('state',{state,part,reason})
  f.deny(f.event('inspect',{part,result:'pass'}))
  f.deny(f.event('use',{part,start:date,end:date,issued:true}))
  const inactive=row(f)
  assert.deepEqual(inactive.continuity.ids,[])
  assert.equal(inactive.segments[0].checked,0)
  assert.equal(inactive.segments[0].free,0)
  f.put('state',{state:'ready',part,reason})
  assert.equal(row(f).segments[0].free,0)
  f.put('inspect',{part,result:'pass'})
  assert.equal(row(f).segments[0].free,1)
  assert.deepEqual(row(f).continuity.ids,[part])
 })
 test('adapter '+state+' bulk excluded from inspection after split',t=>{
  const f=setup(t)
  f.add(12)
  f.put('split',{qty:5,part,newPart:'absent'})
  f.put('state',{part:'absent',state,reason})
  f.put('inspect',{part:null,result:'pass'})
  assert.equal(row(f).segments[0].free,7)
  assert.equal(row(f).segments[0].checked,7)
  assert.equal(f.lots()[1].last,undefined)
  f.put('state',{part:'absent',state:'ready',reason})
  assert.equal(row(f).segments[0].free,7)
  f.put('inspect',{part:null,result:'pass'})
  assert.equal(row(f).segments[0].free,12)
 })
}
for (const months of [0,2]) test('adapter usage + months='+months,t=>{
 const policy={uses:1,count:'rental',...(months?{months}:{})}
 const f=setup(t,'single',policy)
 f.add()
 function check(valid,d=date){
  const r=row(f,d)
  const p=r.parts[0]
  assert.deepEqual(r.article.inspection,{...policy,unit:months?'Monate':'Vermietungen',value:months||1})
  assert.equal(p.checked,valid)
  assert.equal(r.segments[0].checked,+valid)
  assert.equal(r.segments[0].free,+valid)
  assert.deepEqual(r.continuity.ids,valid?[part]:[])
  if(!months){
    assert.equal(p.due??null,null)
    assert.equal(p.days,null)
    assert.deepEqual(p.reminders,[])
    assert.doesNotMatch(JSON.stringify(r),/prüffrei|Keine Prüfpflicht/i)
  }
 }
 check(false)
 f.put('inspect',{part,result:'pass'})
 check(true)
 check(!months,'2030-01-01')
 f.put('use',{part,start:date,end:date,issued:true})
 check(false)
 f.put('inspect',{part,result:'fail'})
 check(false)
 f.put('inspect',{part,result:'pass'})
 check(true)
})
test('adapter excludes caller stock and no snapshot mutation',t=>{
 const f=setup(t,'bulk',null)
 f.add(3)
 const input=scenario(),prev=structuredClone(input)
 const out=exportAt(f,input)
 assert.deepEqual(input,prev)
 assert.equal(out.scenario.stock.x[0].qty,3)
 out.scenario.stock.x[0].qty=17
 assert.equal(row(f).segments[0].free,3)
 assert.throws(()=>exportAt(f,{...scenario(),asOf:'2027-01-05'}))
})
test('A02 J02 day-by-day availability after restart',t=>{
 const f=setup(t)
 const announcement=f.put('expected',{qty:11,expectedAt:'2027-01-02'})
 const e=f.add(6,{date:'2027-01-03',expectedId:announcement.id})
 assert.equal(f.write(e),false)
 f.put('inspect',{part:null,date:'2027-01-04',result:'pass'})
 f.put('split',{qty:2,date:'2027-01-05',part,newPart:'split'})
 f.put('state',{part:'split',state:'repair',date:'2027-01-05',plannedEnd:'2027-01-06',reason})
 f.put('state',{part:'split',state:'lost',date:'2027-01-07',reason})
 f.put('state',{part:'split',state:'ready',date:'2027-01-08',reason})
 f.put('inspect',{part:null,date:'2027-01-09',result:'pass'})
 f.restart()
 for(const [i,n] of [null,null,0,6,4,4,4,4,6].entries()) assert.equal(row(f,'2027-01-0'+(i+1)).segments[0].free,n)
})
test('LAG-N03 bulk counts no usage and refuses usage rule',t=>{
 const f=setup(t)
 f.add(11)
 f.put('inspect',{part:null,result:'pass'})
 f.put('use',{date:'2027-01-03',part,start:date,end:'2027-01-03',issued:true})
 assert.equal(f.lots()[0].uses,undefined)
 f.deny(f.event('edit',{fields:{inspection:{uses:1,count:'day'}}}))
})
test('unknown proof vs explicitly exempt',t=>{
 const f=setup(t,'bulk',()=>{})
 f.add(2)
 assert.equal(row(f).segments[0].free,0)
 f.put('edit',{fields:{inspection:null}})
 assert.equal(row(f).segments[0].free,2)
 f.put('inspect',{part:null,result:'fail'})
 assert.equal(row(f).segments[0].free,0)
})
test('retroactive correction validates later events',t=>{
 const f=setup(t)
 f.add(3)
 f.put('out',{part,date:'2027-01-05',qty:-3,reason})
 f.deny(f.event('correction',{part,date:'2027-01-04',qty:-1,reason}))
 assert.equal(f.count('2027-01-04'),3)
 assert.deepEqual(f.lots('2027-01-05'),[])
})
