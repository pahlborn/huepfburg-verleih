// Nur eine frisch erzeugte lokale Instanz mit synthetischen Daten. Keine Anwendung.
import {spawn,execFileSync} from 'node:child_process'
import {randomBytes} from "node:crypto"
import {writeFileSync,mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
if(!process.argv[2]||!process.argv[3])throw Error('MySQL-Basis und lokales Paket angeben')
const base=resolve(process.argv[2]),bin=join(base,'sbin','mysqld')
const mysql=createRequire(resolve(process.argv[3],'app.js'))('mysql2/promise')
const work=mkdtempSync(join(tmpdir(),'hb-sql-'))
const args=['--no-defaults','--basedir='+base,'--datadir='+work+'/data','--socket=',
 '--bind-address=127.0.0.1','--port=33749','--mysqlx=OFF','--pid-file='+work+'/mysql.pid',
 '--secure-file-priv=NULL','--skip-log-bin','--innodb-buffer-pool-size=32M','--log-error='+work+'/mysql.log']
const password=randomBytes(32).toString('hex')
const conns=[]
async function connect(){
 const c=await mysql.createConnection({host:'127.0.0.1',port:33749,user:'root',password,serverPublicKey:readFileSync(work+'/data/public_key.pem','utf8'),connectTimeout:2000})
 conns.push(c)
 const [[r]]=await c.query('SELECT @@datadir AS dir,@@version AS version')
 assert.equal(r.dir,work+'/data/')
 return c
}
const req=(id,castle='A',via='Anfrage',start=1,end=1,count=6)=>({id,castle,via,start,end,count})
async function book(db,x,stop=false){
 const contents=JSON.stringify(x)
 await db.beginTransaction()
 try{
  // Eine Primärschlüsselzeile je Auftrag. Festgelegte Reihenfolge je Tag und Artikel.
  await db.execute("INSERT INTO jobs VALUES(?,?,'hold')",[x.id,contents])
  for(let day=x.start;day<=x.end;day++)for(const [item,qty] of [[x.castle,1],['M',x.count]]){
   const [r]=await db.execute('UPDATE stock SET avail=avail-? WHERE dayNo=? AND item=? AND avail>=?',[qty,day,item,qty])
   if(!r.affectedRows){await db.rollback();return 'conflict'}
   await db.execute('INSERT INTO allocations VALUES(?,?,?,?)',[x.id,day,item,qty])
   if(stop){db.destroy();return 'lost'}
  }
  await db.commit()
  return 'reserved'
 }catch(e){
  await db.rollback()
  if(e.code!=='ER_DUP_ENTRY')throw e
  const [[r]]=await db.execute('SELECT * FROM jobs WHERE id=?',[x.id])
  if(!r)throw e
  return r.body===contents && r.state==='hold'?'replay':'conflict'
 }
}
async function release(db,id){
 await db.beginTransaction()
 try{
  const [r]=await db.execute("UPDATE jobs SET state='closed' WHERE id=? AND state='hold'",[id])
  if(r.affectedRows){
   const [rows]=await db.execute('SELECT * FROM allocations WHERE id=? ORDER BY dayNo,item',[id])
   for(const a of rows)await db.execute('UPDATE stock SET avail=avail+? WHERE dayNo=? AND item=?',[a.qty,a.dayNo,a.item])
   await db.execute('DELETE FROM allocations WHERE id=?',[id])
  }
  await db.commit()
  return r.affectedRows
 }catch(e){await db.rollback();throw e}
}
async function run(){
 let a=await connect(), b=await connect()
 const [[v]]=await a.query('SELECT @@version AS v,@@transaction_isolation AS iso')
 console.log(v)
 let t=0
 async function fresh(mats=10){
  const name='synthetic'+(++t)
  if(t>1){await a.end();await b.end();a=await connect();b=await connect()}
  await a.query('CREATE DATABASE '+name)
  for(const db of [a,b])await db.query('USE '+name)
  await a.query('CREATE TABLE jobs(id VARCHAR(24) PRIMARY KEY,body TEXT,state VARCHAR(16)) ENGINE=InnoDB')
  await a.query('CREATE TABLE stock(dayNo INT,item CHAR(1),avail INT NOT NULL CHECK(avail>=0),PRIMARY KEY(dayNo,item)) ENGINE=InnoDB')
  await a.query('CREATE TABLE allocations(id VARCHAR(24),dayNo INT,item CHAR(1),qty INT,PRIMARY KEY(id,dayNo,item)) ENGINE=InnoDB')
  for(const d of [1,2,3])await a.execute("INSERT INTO stock VALUES(?,'A',1),(?,'B',1),(?,'M',?)",[d,d,d,mats])
  return name
 }
 async function check(remaining,held,entries){
  const [r]=await a.query('SELECT avail FROM stock ORDER BY dayNo,item')
  assert.deepEqual(r.map(q=>q.avail),remaining)
  const [[s]]=await a.query("SELECT (SELECT COUNT(*) FROM jobs WHERE state='hold') AS n,(SELECT COUNT(*) FROM allocations) AS m")
  assert.deepEqual([s.n,s.m],[held,entries])
 }
 const full=[1,1,10],busy=[0,1,4]
 for(const x of ['Anfrage','Direkt'])for(const y of ['Anfrage','Direkt']){
  await fresh()
  assert.equal(await book(a,req('first','A',x)),'reserved')
  assert.equal(await book(b,req('next','A',y)),'conflict')
  await check([...busy,...full,...full],1,2)
  console.log('S0'+t,x,y,'OK')
 }
 for(let i=0;i<20;i++){
  await fresh()
  const callers=i%2?[a,b]:[b,a]
  const result=await Promise.all([book(callers[0],req('first','A')),book(callers[1],req('next','B','Direkt'))])
  assert.deepEqual([...result].sort(),['conflict','reserved'])
  await check([result[0]==='reserved'?0:1,result[1]==='reserved'?0:1,4,...full,...full],1,2)
 }
 console.log('S05 20/20 OK')
 await fresh(12)
 assert.deepEqual(await Promise.all([book(a,req('a')),book(b,req('b','B'))]),['reserved','reserved'])
 await check([0,0,0,1,1,12,1,1,12],2,4)
 console.log('S06 OK')
 await fresh()
 assert.equal(await book(a,req('a','A','Direkt',3,3)),'reserved')
 assert.equal(await book(b,req('b','B','Anfrage',1,3)),'conflict')
 await check([...full,...full,...busy],1,2)
 console.log('S07 OK')
 const name=await fresh(),dead=await connect()
 await dead.query('USE '+name)
 assert.equal(await book(dead,req('a'),true),'lost')
 assert.equal(await book(b,req('a')),'reserved')
 await check([...busy,...full,...full],1,2)
 console.log('S08 OK')
 await fresh()
 assert.equal(await book(a,req('old')),'reserved')
 assert.equal(await release(a,'old'),1)
 assert.equal(await book(b,req('new')),'reserved')
 assert.equal(await release(b,'old'),0)
 assert.equal(await book(a,req('old')),'conflict')
 await check([...busy,...full,...full],1,2)
 console.log('S09 OK')
 await fresh()
 await book(a,req('a'))
 assert.equal(await book(b,req('a')),'replay')
 assert.equal(await book(b,req('a','B')),'conflict')
 await check([...busy,...full,...full],1,2)
 console.log('S10 OK')
}
let child
try{
 execFileSync(bin,[...args,'--initialize-insecure'])
 writeFileSync(work+'/init.sql', "ALTER USER 'root'@'localhost' IDENTIFIED BY '"+password+"';\n",{mode:0o600})
 child=spawn(bin,[...args,'--init-file='+work+'/init.sql'],{stdio:'inherit'})
 let ready=false
 for(let i=0;i<200;i++){
  if(child.exitCode!==null)break
  if(existsSync(work+'/mysql.pid') && Number(readFileSync(work+'/mysql.pid','utf8'))===child.pid &&
    readFileSync(work+'/mysql.log','utf8').includes('ready for connections')){ready=true;break}
  await wait(100)
 }
 assert.ok(ready,'Keine eigene Testinstanz verfügbar')
 await run()
}finally{
 for(const c of conns)c.destroy()
 if(child && child.exitCode===null){const done=once(child,'exit');child.kill('SIGTERM');await done}
 rmSync(work,{force:true,recursive:true})
}
