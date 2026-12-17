import {resolve,dirname,join} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const mod=name=>import(resolve('dev/'+name+'.mjs'))
const {startLocal,connection}=await mod('innodb/local')
const {install,importFixture}=await mod('innodb/migrate')
const {openInnoDesk}=await mod('innodb/desk')
const {seed,slot,received}=await mod('disposition/examples')
const {sample}=await mod('disposition/online')
const mysql=createRequire(join(process.env.HB_DEV_PACKAGE,'app.js'))('mysql2/promise')
const open=mysql.createConnection
const server=await startLocal(),socket=server.socket
const db=await connection(socket)
try {
 const file=join(dirname(socket),'fixture.db')
 seed(file,{mats:12})
 await install(db)
 await importFixture(db,file)
 const d=await openInnoDesk({socket,now:()=>received})
 const plan={...slot,delivery:true,collection:true,end:slot.end-7200000}
 const payload=await sample('P',plan)
 const x=await d.run({action:'online',payload})
 const ref=x.order.ref
 assert((await d.run({action:'plan',ref,slot:plan,key:'p',version:1,reason:'TEST'})).ok)
 const command={action:'confirm',ref,key:'ok',version:2}
 const y=await d.run(command)
 assert(y.ok)
 const snapshot=async()=>Promise.all(['dis_orders','business','local_calendar','local_reminders','local_mail','web_receipts','dis_keys','dis_log','events','booking_objects'].map(async table=>(await db.query('SELECT * FROM '+table+' ORDER BY 1,2'))[0]))
 const state=await snapshot()
 for(const ms of [0,500,3300,0]){
   let observed=null
   mysql.createConnection=async(...args)=>{
     const p=open(...args)
     if(ms)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)
     try{return await p}catch(e){observed=e.code;throw e}
   }
   const t=performance.now()
   const r=await d.run({action:'read',ref})
   console.log(process.version,'pause',ms,'elapsed',Math.round(performance.now()-t),'mysql',observed,'reader',r.code??r.order.status,r.order?.version)
   if(ms!==3300)assert.deepEqual(r.order,y.order)
   if(observed)assert.equal(r.code,'STORAGE')
 }
 mysql.createConnection=open
 assert.deepEqual((await d.run(command)).order,y.order)
 assert.deepEqual(await snapshot(),state)
 console.log('Same key and 10 tables unchanged')
 await d.close()
} finally{mysql.createConnection=open;db.destroy();await server.close()}
