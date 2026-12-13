// Nur lokaler Prüfaufbau. Kein Modul der Anwendung.
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { fork, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const here=fileURLToPath(import.meta.url)
const hash=v=>createHash('sha256').update(v).digest('hex')

export class Probe {
  constructor(file,setup=true) {
    this.db=new DatabaseSync(file)
    this.db.exec('PRAGMA busy_timeout=2000')
    if(setup)this.db.exec(`CREATE TABLE IF NOT EXISTS slot(
      id TEXT PRIMARY KEY, digest TEXT, castle TEXT, firstDay TEXT, lastDay TEXT, phase TEXT
    )`)
  }
  close(){ this.db.close() }
  claim(order) {
    const {key,selection:{slug,date,endDate}}=order
    if(!key||!slug||!date||!endDate||date>endDate)throw Error('Eingabe')
    const digest=hash(JSON.stringify(order))
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const row=this.db.prepare('SELECT * FROM slot WHERE id=?').get(key)
      let status
      if(row)status=row.digest!==digest||row.phase==='closed' ? 409 : row.phase==='held'?200:503
      else if(this.db.prepare("SELECT 1 FROM slot WHERE castle=? AND phase!='closed' AND firstDay<=? AND lastDay>=?").get(slug,endDate,date))status=409
      else {
        this.db.prepare("INSERT INTO slot VALUES(?,?,?,?,?,'pending')").run(key,digest,slug,date,endDate)
        status=201
      }
      this.db.exec('COMMIT')
      return status
    }catch(e){this.db.exec('ROLLBACK');throw e}
  }
  change(key,from,to){
    return this.db.prepare('UPDATE slot SET phase=? WHERE id=? AND phase=?').run(to,key,from).changes
  }
  release(key){return this.change(key,'held','closed')}
  async via(order,send){
    let state
    try{state=this.claim(order)}catch{return new Response(null,{status:503})}
    if(state===200)return new Response(JSON.stringify({alreadyHeld:true}),{status:200})
    if(state!==201)return Response.json({code:'availability'},{status:state})
    try{
      const answer=await send(order)
      // Nur im Versuch ist HTTP 400 als folgenlose Vorprüfung festgelegt.
      if(answer.status===400)this.change(order.key,'pending','closed')
      else if(answer.status===200)this.change(order.key,'pending','held')
      return answer
    }catch{return new Response(null,{status:503})}
  }
}
const sample=(key,first='01',last='01',slug='mini')=>({key,selection:{slug,date:'2027-07-'+first,endDate:'2027-07-'+last}})
async function standalone(dir) {
  const file=join(dir,'probe.db')
  let p=new Probe(file)
  const claim=(key,...args)=>p.claim(sample(key,...args))
  assert.equal(claim('a','01','03'),201)
  assert.equal(claim('b','03','05'),409)
  assert.equal(claim('c','04','05'),201)
  console.log('G01 OK')
  let count=0
  const send=async()=>{count++;return new Response()}
  assert.equal((await p.via(sample('d','06','06'),send)).status,200)
  assert.equal((await p.via(sample('d','06','06'),send)).status,200)
  assert.equal(claim('d','06','07'),409)
  assert.equal(count,1)
  console.log('G02 OK')
  assert.equal((await p.via(sample('bad','07','07'),async()=>new Response(null,{status:400}))).status,400)
  assert.equal(claim('good','07','07'),201)
  console.log('G03 OK')
  const lost=sample('lost','08','08')
  assert.equal((await p.via(lost,async()=>{count++;throw Error('Antwortverlust')})).status,503)
  p.close()
  p=new Probe(file)
  assert.equal((await p.via(lost,send)).status,503)
  assert.equal(claim('rival','08','08'),409)
  assert.equal(count,2)
  console.log('G04 OK')
  assert.equal(p.release('d'),1)
  assert.equal((await p.via(sample('e','06','06'),send)).status,200)
  assert.equal(p.release('d'),0)
  assert.equal(claim('d','06','06'),409)
  assert.equal(claim('f','06','06'),409)
  console.log('G05 OK')
  assert.equal(claim('g','06','06','party'),201)
  console.log('G06 OK')
  const kids=[0,1].map(()=>fork(here,['child',file],{execArgv:['--no-warnings']}))
  try{
    await Promise.all(kids.map(x=>once(x,'message')))
    for(let i=0;i<20;i++){
      const reads=kids.map(x=>once(x,'message'))
      kids.forEach((x,j)=>x.send(sample('w'+i+'-'+j,'01','02','race'+i)))
      assert.deepEqual((await Promise.all(reads)).map(r=>r[0]).sort(),[201,409])
      assert.equal(p.db.prepare('SELECT COUNT(*) n FROM slot WHERE castle=?').get('race'+i).n,1)
    }
    console.log('G08 OK 20/20')
  }finally{kids.forEach(x=>x.kill())}
  const other=new Probe(file,false)
  other.db.exec('BEGIN IMMEDIATE')
  p.db.exec('PRAGMA busy_timeout=10')
  const before=count
  assert.equal((await p.via(sample('h','09','09'),send)).status,503)
  assert.equal(count,before)
  other.db.exec('ROLLBACK')
  other.close()
  assert.equal((await p.via(sample('h','09','09'),send)).status,200)
  assert.equal(count,before+1)
  console.log('G09 OK')
  p.close()
}
if(resolve(process.argv[1])===here){
  if(process.argv[2]==='child'){
    const p=new Probe(process.argv[3],false)
    process.on('message',x=>process.send(p.claim(x)))
    process.send('ready')
  }else{
    if(!process.argv[2])throw Error('Pfad zum lokal vorbereiteten Testpaket fehlt')
    const root=new URL('../../',import.meta.url)
    const fixture=readFileSync(new URL('tests/booking.mjs',root),'utf8')
    assert.equal(hash(fixture),'febbe601cff81a44b8691fca56c96c4d4c98541b718f68359806243d793cf17f')
    const prefix=fixture.split('\n').slice(0,152).join('\n')
    const extra=readFileSync(new URL('Zusatztests.md',import.meta.url),'utf8').split('## D · feste Reihenfolge')[1].split('```js\n')[1].split('\n```')[0]
    const hook=`
import {Probe} from '${import.meta.url}'
async function wrapped(t) {
 const f=await fixture(t), p=new Probe(':memory:')
 t.after(()=>p.close())
 return {...f,book:data=>p.via(data,f.book)}
}
for(const direct of [true,false]){
 test('G07 Start direkt='+direct,async t=>{
  const f=await wrapped(t)
  const other={...f.order,key:randomUUID(),paymentMethod:undefined}
  const r=await Promise.all((direct?[f.order,other]:[other,f.order]).map(f.book))
  assert.deepEqual(r.map(x=>x.status),[200,409])
  assert.deepEqual([f.events.length,f.posts.length,f.mails.length],[1,direct?1:0,direct?0:2])
 })
}
`
    const base=mkdtempSync(join(tmpdir(),'hb-qa-'))
    try{
      for(const protectedRun of [false,true]){
        const script=join(base,'suite.mjs')
        writeFileSync(script,prefix+'\n'+(protectedRun?hook+extra.replaceAll('await fixture(t)','await wrapped(t)'):extra))
        const run=spawnSync(process.execPath,['--no-warnings','--test-reporter=tap',script,resolve(process.argv[2])],{encoding:'utf8'})
        const lines=run.stdout.split('\n').filter(l=>/^(?:not )?ok /.test(l))
        console.log(protectedRun?'Versuch':'Kontrolle',lines.join('\n'))
        if(lines.length!==(protectedRun?15:13)||run.status!==(protectedRun?0:1))throw Error(run.stdout+run.stderr)
        assert.deepEqual(lines.filter(l=>l.startsWith('not ok')).map(l=>l.match(/D\d+/)?.[0]),protectedRun?[]:['D05','D06'])
      }
      await standalone(base)
    }finally{rmSync(base,{recursive:true,force:true})}
  }
}
