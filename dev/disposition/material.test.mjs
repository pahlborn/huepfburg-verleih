import {packOrder} from '../../tests/pack-order.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openDesk} from './desk.mjs'
import {received,seed,slot} from './examples.mjs'
import {sample} from './online.mjs'

function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'ms2-'))
  const path=join(dir,'desk.db')
  seed(path)
  let now=received
  const desk=openDesk(path,{now:()=>now,actor:'Prüfung'})
  const db=new DatabaseSync(path)
  t.after(async()=>{await desk.close();db.close();rmSync(dir,{recursive:true})})
  async function run(c) {
    const r=await desk.run(c)
    assert.equal(r.ok,true,c.action+' '+r.code+' '+r.message)
    return r.order
  }
  return {desk,db,run,time:at=>{now=at}}
}

test('MS2 · offene Onlinewirkung blockiert das Packen, Vorschau erzeugt keinen Beleg',async t=>{
  const {desk,db,run,time}=fixture(t)
  const payload=await sample('M',slot,[])
  const {ref}=await run({action:'online',slot,payload})
  const booked=await run({action:'confirm',ref,key:'confirm',version:1})
  const ids=booked.lines.map(l=>l.positionId)
  const row=db.prepare("SELECT * FROM booking_objects WHERE object_key GLOB 'test/orders/*'").get()
  const put=db.prepare('UPDATE booking_objects SET body=? WHERE object_key=?')
  const book=JSON.parse(row.body)
  assert.equal(book.status,'gebucht')
  const pack={action:'pack',ref,key:'p0',version:2,positionIds:[ids[0]]}
  put.run(JSON.stringify({...book,dispatchEffects:[{calendar:false}]}),row.object_key)
  assert.equal((await desk.run(pack)).code,'CONFLICT')
  put.run(row.body,row.object_key)
  time(slot.pack)
  const preview=await run({...pack,preview:true})
  assert.equal(preview.lines.filter(l=>l.packed).length,1)
  assert.deepEqual(await run({action:'read',ref}),booked)
  for(const [i,id] of ids.entries()) await run({...pack,key:'p'+i,version:2+i,positionIds:[id]})
  const done=await run({action:'finishPack',ref,version:5,key:'done'})
  assert.equal(done.packComplete,true)
  time(slot.start)
  const issue={action:'issue',ref,key:'issue',version:6,positionIds:ids}
  const out=await run({...issue,preview:true})
  assert.deepEqual(await run({action:'read',ref}).then(o=>o.lines.map(l=>l.issued)),[0,0,0])
  assert.deepEqual(await run(issue),out)
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM local_mail WHERE ref=? AND id>'2'").get(ref).n,0)
  assert.equal((await desk.run({...issue,positionIds:ids.slice(1)})).code,'KEY')
})

test('MS2 · frühere Belegung eines gemeinsamen Stücks verhindert vorzeitiges Packen',async t=>{
  const {desk,run}=fixture(t)
  const next=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+604800000:v]))
  for(const [ref,dates] of [['früh',slot],['spät',next]]) {
    await run({action:'reserve',ref,slot:dates,model:'M',kit:true,noise:ref==='früh',key:'r'+ref})
    await run({action:'confirm',ref,version:1,key:'c'+ref})
  }
  const later=await run({action:'read',ref:'spät'})
  const command={action:'pack',ref:later.ref,version:2,key:'p',positionIds:[later.lines[0].positionId]}
  assert.equal((await desk.run(command)).code,'CONFLICT')
})

test('MS2 · offene Restmenge erzeugt keinen zweiten Verlauf für bereits zurückgegebene Tasche',async t=>{
  const {desk,run,time}=fixture(t)
  const ref='Restmenge'
  await run({action:'reserve',ref,slot,model:'P',kit:true,key:'p'})
  await run({action:'confirm',ref,version:1,key:'confirm'})
  time(slot.start)
  assert.equal((await desk.run({action:'issue',ref,version:2,key:'out',all:true})).ok,false)
  const {version,positionIds}=await packOrder(c=>desk.run(c),ref)
  await run({action:'issue',ref,version,key:'out',positionIds})
  time(slot.end)
  await run({action:'return',ref,version:version+1,key:'bag',positionIds:[JSON.stringify([ref,'bag-P'])]})
  await run({action:'return',ref,version:version+2,key:'rest',positionIds:positionIds.filter(id=>JSON.parse(id)[1]!=='bag-P')})
  const read=await desk.stock({action:'read'})
  assert.deepEqual(read.material.find(x=>x.part==='bag-P').history.map(e=>e.action),['pack','finishPack','issue','return'])
})
