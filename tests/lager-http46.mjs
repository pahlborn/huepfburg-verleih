import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import {request} from 'node:http'
const dir=import.meta.dirname+'/..'
function setup(t) {
 const base=mkdtempSync(join(tmpdir(),'qa46-')),db=join(base,'state.sqlite')
 let child, origin
 function rows(){
  const cx=new DatabaseSync(db,{readOnly:true})
  try{return cx.prepare('select id,actor,body from events order by seq').all().map(row=>({...row,body:JSON.parse(row.body)}))}
  finally{cx.close()}
 }
 async function stop(){
  if(!child||child.exitCode!==null||child.signalCode!==null)return
  const exit=once(child,'exit')
  child.kill('SIGKILL')
  await exit
 }
 async function start(args,env={}) {
  await stop()
  let out=''
  child=spawn(process.execPath,args,{cwd:dir,stdio:['ignore','pipe','pipe'],env:{...process.env,LAGER_ROLE:'owner',...env}})
  child.stdout.on('data',d=>out+=d)
  child.stderr.on('data',d=>out+=d)
  for(let i=0;i<200;++i){
   const url=out.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
   if(url){origin=url;return url}
   if(child.exitCode!==null)break
   await delay(25)
  }
  throw Error('Start failed '+out)
 }
 t.after(async()=>{await stop();rmSync(base,{recursive:true})})
 async function call(path,body,drop=false){
  const headers={'content-type':'application/json',origin}
  if(drop)return new Promise((ok,no)=>{
    const req=request(origin+path,{method:'POST',headers},res=>{
     res.destroy()
     ok()
    })
    req.on('error',no)
    req.end(JSON.stringify(body))
  })
  const r=await fetch(origin+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
  const text=await r.text()
  try{return {status:r.status,data:JSON.parse(text)}}catch{throw Error(r.status+' '+text.slice(0,200))}
 }
 return {rows,stop,start,db,call}
}
const date='2027-01-03', reason='QA46',part='lot', articleId='wind'
const fields={number:'W-01',name:'Windmesser',mode:'single',kind:'Zubehör',unit:'Stück'}
const mat={number:'M-01',name:'Matte',mode:'bulk',kind:'Zubehör',unit:'Stück',inspection:null}

import test from 'node:test'
import assert from 'node:assert/strict'
const from=Date.parse('2027-01-03T11:00:00+01:00'),to=from+3600000
const when={asOf:date,from,to}
const base={date,articleId:'mat'}
const article={...base,id:'a',kind:'article',fields:mat}
const add={...base,id:'b',kind:'in',qty:12,part,reason}
const out={...base,id:'c',kind:'out',qty:-2,part,reason}
const correct={...base,id:'d',kind:'correction',qty:1,part,reason}
const init=[article,add]
async function setup46(t){
 const {start,call,db,...f}=setup(t)
 async function restart(role=''){
  const port='0'
  await start(['dev/lager-journal/server.mjs',db,port],role?{LAGER_ROLE:role}:{})
 }
 const send=(action,events,extra={},drop=false)=>call('/api/lager',{action,events,scenario:when,...extra},drop)
 async function ok(action,events,extra,status=action){
  const r=await send(action,events,extra)
  assert.equal(r.data.ok,true,JSON.stringify(r.data))
  assert.equal(r.data.revision,'R02')
  assert.equal(r.data.status,status)
  return r.data
 }
 async function reject(events,extra){
  const before=f.rows()
  const r=await send('write',events,extra)
  assert.equal(r.data.ok,false,JSON.stringify(r.data))
  assert.ok(r.data.code&&r.data.message)
  assert.deepEqual(f.rows(),before)
  return r
 }
 const write=(events,extra,status='saved')=>ok('write',events,extra,status)
 const read=(extra)=>ok('read',undefined,extra)
 await restart()
 return {...f,restart,send,read,write,reject,ok}
}
test('K05 lost response repeated sequence, hard restart and equality',async t=>{
 const f=await setup46(t)
 const check=(r,total,n)=>{
  assert.equal(r.summary.mat.total,total)
  assert.deepEqual(r.movements.map(({qty,reason,date})=>[qty,reason,date]),[12,-2,1].slice(0,n).map(q=>[q,'QA46',date]))
 }
 check(await f.write(init),12,1)
 check(await f.write([out]),10,2)
 await f.send('write',[correct],{},true)
 assert.equal(f.rows().length,4)
 check(await f.read(),11,3)
 check(await f.write([correct],{},'duplicate'),11,3)
 await f.restart()
 check(await f.read(),11,3)
 check(await f.write([correct],{},'duplicate'),11,3)
 assert.equal(f.rows().length,4)
})
test('K05 discard preview and rollback partial writes',async t=>{
 const f=await setup46(t)
 assert.equal((await f.ok('preview',init)).summary.mat.total,12)
 assert.deepEqual((await f.read()).catalog.articles,[])
 assert.deepEqual(f.rows(),[])
 await f.reject([...init,{...out,qty:-13}])
 await f.write(init)
 await f.reject([out,{...correct,reason:''}])
 await f.reject([{...out,qty:-13}])
 await f.reject([{...add,qty:2}])
 assert.equal((await f.read()).summary.mat.total,12)
})
test('K05 concurrent same request, one commit',async t=>{
 const f=await setup46(t)
 await f.write(init)
 const statuses=(await Promise.all(Array.from({length:6},()=>f.send('write',[out])))).map(x=>x.data.status)
 assert.deepEqual(statuses.sort(),[...Array(5).fill('duplicate'),'saved'])
 assert.equal((await f.read()).summary.mat.total,10)
})
test('K05 readonly persists throughout, payload cannot grant rights',async t=>{
 const f=await setup46(t)
 await f.write(init)
 await f.restart('read')
 const r=await f.reject([out],{rights:['stock'],role:'owner',actor:'owner'})
 assert.equal(r.status,403)
 assert.equal((await f.read()).summary.mat.total,12)
})
test('K05 invalid preview window must not return error after commit',async t=>{
 const f=await setup46(t)
 await f.reject(init,{scenario:{asOf:date,from,to:from}})
})
test('GA04 plan no implied stock, K04, minimum clearing',async t=>{
 const f=await setup46(t)
 const r=await f.write([mat,{...mat,number:'V-01',name:'Weste'},fields].map((x,i)=>({...article,id:'a'+i,articleId:['mat','vest','wind'][i],fields:{...x,target:[6,2,1][i]}})))
 for(const [id,n] of Object.entries({mat:6,vest:2,wind:1})){
  const s=r.summary[id]
  assert.equal(s.target,n)
  assert.equal(s.minimum,null)
  for(const key of ['ready','total','free'])assert.equal(s[key],null)
  assert.equal(s.warning,false)
 }
 assert.deepEqual(r.movements,[])
 const z=await f.write([{...base,id:'z',kind:'zero'}])
 assert.equal(z.summary.mat.total,0)
 await f.reject([{...base,id:'q',kind:'edit',fields:{target:2.5}}])
 await f.reject([{...base,id:'q',kind:'edit',fields:{minimum:-1}}])
})
test('MIN01 five bound, ready independent from free',async t=>{
 const f=await setup46(t)
 const extra={scenario:{...when,bindings:[{ref:'RENT',from,to,items:[{id:'mat',qty:5,part}]}]}}
 const check=(r,n,w)=>{
  const s=r.summary.mat
  assert.deepEqual([s.total,s.ready,s.free,s.warning],[12,n,n-5,w])
 }
 check(await f.write([{...article,fields:{...mat,minimum:12}},add],extra),12,false)
 const split={...base,id:'s',kind:'split',part,newPart:'damage',qty:1}
 const damage={...base,id:'d',kind:'state',part:'damage',state:'defect',reason}
 check(await f.write([split,damage],extra),11,true)
 await f.restart()
 check(await f.read(extra),11,true)
 check(await f.write([{...base,id:'e',kind:'edit',fields:{minimum:null}}],extra),11,false)
 check(await f.write([{...base,id:'f',kind:'edit',fields:{minimum:12}},{...damage,id:'r',state:'ready'},{...base,id:'i',kind:'inspect',part:null,result:'pass'}],extra),12,false)
})
for(const rule of [{days:180},{months:6},{uses:2,count:'rental'},null,{months:12,uses:2,count:'day',fixed:true,fixedAllowed:true,reminders:[18,1]}]){
 test('K02/K03 '+JSON.stringify(rule),async t=>{
  const f=await setup46(t)
  const extra={query:'INV-777',scenario:{...when,request:{ref:'Q',selection:{extra:[{id:'wind',qty:1}]}}}}
  const ref={date:'2027-01-01',articleId}
  await f.write([{...ref,id:'A',kind:'article',fields:{...fields,inspection:rule}},{...ref,id:'B',kind:'in',qty:1,part,reason,inventory:'INV-777'},{...ref,id:'C',kind:'inspect',part,result:'pass'}],extra)
  for(let i=0;i<3;i++){
   const day='2027-01-0'+(i+1)
   if(i) await f.write([{...ref,id:'U'+i,kind:'use',date:day,start:day,end:day,part,issued:true}])
   const r=await f.read(extra)
   assert.deepEqual(r.matches,['wind'])
   assert.equal(r.scenario.stock.wind[0].id,part)
   assert.equal(r.scenario.stock.wind[0].inventory,'INV-777')
   assert.equal(r.summary.wind.free,rule?.uses&&i===2?0:1)
  }
  await f.write([{...ref,date,id:'D',kind:'edit',fields:{name:'Neu'}}])
  await f.restart()
  const r=await f.read(extra)
  const a=r.catalog.articles.find(x=>x.id==='wind')
  assert.equal(a.name,'Neu')
  if(rule)for(const k in rule)assert.deepEqual(a.inspection[k],rule[k])
  else assert.equal(a.inspection,null)
  assert.equal(r.summary.wind.free,rule?.uses?0:1)
 })
}
test('K01 / GA03 current and historic from HTTP',async t=>{
 const f=await setup46(t)
 await f.write(['M','P','C','mat','vest','wind'].map(id=>({...article,id,articleId:id,fields:{...fields,number:id,bookingRole:id,mode:['mat','vest'].includes(id)?'bulk':'single'}})))
 for(const model of ['M','P','C'])for(const set of [null,'S1','S2']){
  const selection={model,offers:set?[set]:[]}
  const {preview}=await f.read({scenario:{...when,request:{ref:'Q',selection}}})
  const row=id=>preview.rows.find(r=>r.id===id)
  assert.equal(row('vest')?.gross??0,set?2:0)
  assert.equal(row('mat')?.gross??0,set?model==='M'?5:6:0)
  if(set==='S2')assert.equal(row('water').gross,null)
 }
 const prev=await f.read({scenario:{...when,request:{ref:'Q',selection:{model:'M',version:1}}}})
 assert.equal(prev.preview.rows.find(r=>r.id==='vest').gross,2)
})
test('K04 wind only, shortage without mats, K03 unknown vs exempt',async t=>{
 const f=await setup46(t)
 const extra={scenario:{...when,request:{ref:'W',selection:{extra:[{id:'wind',qty:2}]}}}}
 const r=await f.write([{...article,articleId,fields},{...add,articleId,qty:1,inventory:'INV-777'}],extra)
 assert.equal(r.summary.wind.free,0)
 assert.equal(r.preview.rows.length,1)
 assert.equal(r.preview.rows[0].segments[0].missing,2)
 const s=await f.write([{...base,id:'c',articleId,kind:'edit',fields:{inspection:null}}],extra)
 assert.equal(s.summary.wind.free,1)
 assert.equal(s.preview.rows[0].segments[0].missing,1)
})
test('K05 mixed group retry and duplicate keys',async t=>{
 const f=await setup46(t)
 await f.write(init)
 await f.reject([add,out])
 await f.reject([out,out])
 await f.reject([{...out,date:'2027-02-29'}])
 await f.write([out,correct])
 const r=await f.write([out,correct],{},'duplicate')
 assert.equal(r.summary.mat.total,11)
 assert.equal(r.movements.length,3)
})
test('K05 atomic mixed rights per area and repeated permission checks',async t=>{
 const f=await setup46(t)
 await f.restart('catalog')
 await f.reject(init)
 assert.deepEqual(f.rows(),[])
 await f.write([article])
 await f.restart('stock')
 await f.reject([article])
 await f.write([add])
 const inspect={...base,id:'i',kind:'inspect',part:null,result:'pass'}
 await f.reject([out,inspect])
 await f.restart('inspection')
 await f.write([inspect])
 await f.reject([out])
 assert.equal((await f.read()).summary.mat.total,12)
})
test('K03 crossing expiry, demand and unknown expiry',async t=>{
 const f=await setup46(t)
 const r=await f.write([{...article,fields:{...mat,inspection:{days:1},minimum:10}},add,{...base,id:'i',kind:'inspect',part:null,result:'pass'}],{scenario:{...when,to:to+24*3600000,request:{ref:'Q',selection:{extra:[{id:'mat',qty:1}]}}}})
 assert.equal(r.summary.mat.ready,12)
 assert.equal(r.summary.mat.free,0)
 assert.equal(r.summary.mat.warning,false)
 assert.deepEqual(r.preview.rows[0].segments.map(x=>x.missing),[0,1])
})
test('K05 rollback of invalid corrections across dates',async t=>{
 const f=await setup46(t)
 await f.write(init)
 await f.write([out,correct])
 const partial=await f.read({scenario:{asOf:'2027-01-02'}})
 assert.equal(partial.catalog.articles.length,0)
 await f.reject([{...correct,id:'e',qty:-11,date:'2027-01-03'}].concat([{...out,id:'f',qty:-1,date:'2027-01-05'}]))
 assert.equal((await f.read()).summary.mat.total,11)
})

test('K05 · Vorgang vollständig und in gleicher Reihenfolge wiederholen',async t=>{
  const f=await setup46(t)
  await f.write(init)
  await f.restart()
  await f.reject([article])
  await f.reject([add,article])
  await f.write(init,{},'duplicate')
})
test('K05 · späterer Zugang darf keine unlesbare Zeitangabe speichern',async t=>{
  const f=await setup46(t)
  await f.write([article])
  await f.reject([{...add,date:'2027-01-05',bought:'0001-01-01'}])
  assert.equal((await f.read({scenario:{asOf:'2027-01-06'}})).summary.mat.total,null)
})
