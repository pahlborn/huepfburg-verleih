import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openDispatch} from '../dev/disposition/service.mjs'
import {seed,received,slot} from '../dev/disposition/examples.mjs'
import {stock} from '../dev/disposition/stock.mjs'

function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'stock16-'))
  const path=join(dir,'journal.db')
  seed(path,{mats:6})
  const db=new DatabaseSync(path)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  let at=received
  const dispatch=openDispatch(db,{now:()=>at})
  db.exec('PRAGMA busy_timeout=0; BEGIN IMMEDIATE')
  let version
  function command(action,values={}) {
    const order=dispatch.run({action,ref:'D3',key:action,version,...values})
    version=order.version
    return order
  }
  const scenario={asOf:'2027-06-10',from:slot.pack,to:slot.ready,request:{ref:'D3'},bindings:[]}
  const query=(args={},rights=['read'])=>stock(db,{action:'read',scenario,...args},rights,at)
  return {query,scenario,command,db,setTime:value=>{at=value}}
}
test('Lager zeigt verbindliche Mengen auch bei gleichnamiger Anfrage und ignoriert fremde Belegungsdaten',t=>{
  const {query,command,db}=setup(t)
  command('reserve',{model:'P',slot})
  assert.equal(query().summary.P.free,0)
  assert.equal(query().summary.mat.free,6)
  command('edit',{mats:4,reason:'Teilmenge'})
  const result=query()
  assert.equal(result.summary.mat.free,2)
  assert.equal(result.preview.rows.find(r=>r.id==='mat').segments[0].bound,4)
  assert.equal(db.prepare('PRAGMA busy_timeout').get().timeout,0)
  command('reject',{reason:'Abgesagt'})
  assert.equal(query().summary.mat.free,6)
  assert.equal(query().summary.P.free,1)
  db.exec('ROLLBACK')
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dis_orders').get().n,0)
  assert.throws(()=>query(),/Transaktion/)
})
test('PK-27 · Lagergesamtmenge bleibt 6, nach Puffer sind nur ausgegebene offene Mengen gesperrt',t=>{
  const {query,command,setTime,scenario}=setup(t)
  command('reserve',{model:'P',slot,mats:6,kit:true,reason:'Paket'})
  command('confirm')
  setTime(slot.start)
  command('issue',{items:[{part:'mat-1',qty:4}]})
  const order=command('return',{items:[{part:'mat-1',qty:3}]})
  const mat=order.lines.find(l=>l.id==='mat')
  assert.equal(mat.outside,1)
  assert.equal(mat.toIssue,2)
  assert.equal(query().summary.mat.free,0)
  const after=()=>query({scenario:{...scenario,from:slot.ready,to:slot.ready+1000}}).summary.mat
  setTime(slot.ready)
  assert.equal(after().free,2)
  command('check',{all:true,reason:'Geprüft'})
  assert.equal(after().free,2)
  command('release',{all:true})
  assert.equal(after().free,5)
  assert.equal(after().total,6)
  assert.equal(query().summary.mat.free,0)
})
test('Schreibrechte, Vorschau, Konflikt, Wiederholung und Bestandssperre im selben Auftrag',t=>{
  const {query,command}=setup(t)
  command('reserve',{model:'P',slot,mats:6,reason:'Paket'})
  const event={id:'defect',articleId:'mat',part:'mat-1',date:'2027-06-10',kind:'state',state:'repair',reason:'Schaden'}
  const change={action:'write',events:[event]}
  const owner=['read','stock','inspect']
  assert.throws(()=>query({},[]),{code:'FORBIDDEN'})
  for (const role of [['read'],['read','inspect'],['read','plan']])
    assert.throws(()=>query(change,role),{code:'FORBIDDEN'})
  assert.equal(query({...change,action:'preview'},owner).summary.mat.ready,0)
  assert.equal(query().summary.mat.ready,6)
  assert.equal(query(change,owner).status,'saved')
  assert.equal(query(change,owner).status,'duplicate')
  assert.throws(()=>query({...change,events:[{...event,state:'ready'}]},owner),{code:'CONFLICT'})
  assert.equal(command('read').conflict,true)
  assert.throws(()=>command('confirm'),{code:'CONFLICT'})
})
