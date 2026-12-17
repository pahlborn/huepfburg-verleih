import test from 'node:test'
import {mkdtempSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
test('Argus · Verbindungsverlust unmittelbar vor und nach Commit',async()=>{
  const mod=name=>import(process.cwd()+'/dev/'+name+'.mjs')
  const {startLocal,connection}=await mod('innodb/local')
  const {install,importFixture}=await mod('innodb/migrate')
  const {openInnoDesk}=await mod('innodb/desk')
  const {received,seed,slot}=await mod('disposition/examples')
  const {sample}=await mod('disposition/online')
  const dir=mkdtempSync('/tmp/argus18-')
  const file=dir+'/source.db'
  const server=await startLocal(),socket=server.socket
  let c=await connection(socket)
  const mysql=createRequire(process.env.HB_DEV_PACKAGE+'/app.js')('mysql2/promise')
  const original=mysql.createConnection
  let mode
  try {
    seed(file,{mats:12});await install(c);await importFixture(c,file)
    const desk=await openInnoDesk({socket,now:()=>received})
    const request={action:'online',payload:{...await sample('P',slot),wish:{start:'09:00'}}}
    mysql.createConnection=async(...args)=>{
      const db=await original(...args)
      const commit=db.commit.bind(db)
      if(mode) db.commit=async()=>{
        if(mode==='after') await commit()
        db.destroy()
        throw Error('simulated reporting failure')
      }
      return db
    }
    const counts=async n=>{
      for(const table of ['business','local_calendar','dis_orders','dis_keys','web_receipts','dis_log']){
        const [[{cnt}]]=await c.query('SELECT COUNT(*) AS cnt FROM '+table)
        assert.equal(cnt,n,table)
      }
    }
    mode='before';assert.equal((await desk.run(request)).code,'UNKNOWN');await counts(0)
    mode='after';assert.equal((await desk.run(request)).code,'UNKNOWN');await counts(1)
    mode=null;await c.end(); c=null;await server.restart(); c=await connection(socket)
    const hold=await desk.run(request)
    assert(hold.ok,hold.message); await counts(1)
    assert.equal(hold.order.version,1);assert.equal(hold.order.ref,hold.receipt.reference)
    const plan={action:'plan',ref:hold.order.ref,version:1,key:'plan',reason:'TEST',slot}
    mode='after';assert.equal((await desk.run(plan)).code,'UNKNOWN')
    mode=null;assert.equal((await desk.run(plan)).order.version,2)
    assert.equal((await desk.run({action:'history',ref:hold.order.ref})).history.length,2)
    const [[{cnt}]]=await c.query('SELECT COUNT(*) AS cnt FROM local_mail')
    assert.equal(cnt,1)
    console.log(process.version,'UNKNOWN before/after commit, same-key retry through restart: PASS')
    await desk.close()
  }finally{mysql.createConnection=original;c?.destroy();await server.close();rmSync(dir,{recursive:true})}
})
