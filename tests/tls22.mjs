// HB-DEV-022. Run from repository root with HB_MARIADB_BASE and HB_DEV_PACKAGE
// as in dev/innodb/local.md. Only a disposable datadir and IPv4 loopback.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {randomUUID,createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createConnection,createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
import {install} from '../dev/innodb/migrate.mjs'
import {proof,migrateLegacy} from '../dev/innodb/legacy-lag.mjs'
import {upgrade22,rollback22,verify22,checkTriggers} from '../dev/innodb/upgrade22.mjs'

const loopback='127.0.0.1'
async function freePort(){
  const probe=createServer()
  await new Promise((ok,fail)=>probe.once('error',fail).listen(0,loopback,ok))
  const {port}=probe.address()
  await new Promise(ok=>probe.close(ok))
  return port
}

function certificates(dir){
  const openssl=(...args)=>execFileSync('openssl',args,{cwd:dir,stdio:'pipe'})
  for(const name of ['issuer','untrusted']) {
    openssl('req','-new','-newkey','rsa:2048','-x509','-days','1','-nodes',
      '-subj','/CN='+name,'-addext','basicConstraints=critical,CA:TRUE',
      '-keyout',name+'.key','-out',name+'.pem')
  }
  openssl('req','-new','-newkey','rsa:2048','-nodes','-subj','/CN=localhost',
    '-keyout','server.key','-out','server.csr')
  writeFileSync(join(dir,'ext'),'subjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\n')
  openssl('x509','-req','-days','1','-in','server.csr','-CA','issuer.pem',
    '-CAkey','issuer.key','-CAcreateserial','-extfile','ext','-out','server.pem')
}

test('HB22 · gepackter Adapter mit eigenem TLS-Server und getrennten Rollen', async t=>{
  const mysql=createRequire(resolve(process.env.HB_DEV_PACKAGE,'app.js'))('mysql2/promise')
  const oracle=!!process.env.HB_MYSQL_BASE
  const base=resolve(process.env.HB_MYSQL_BASE||process.env.HB_MARIADB_BASE||'/usr')
  const dir=mkdtempSync(join(tmpdir(),'hb22-tls-'))
  const pkg=join(dir,'pkg'),data=join(dir,'data')
  const pem=name=>readFileSync(join(dir,name+'.pem'),'utf8')
  let server,done
  t.after(async()=>{
    if(server?.exitCode===null && !server.signalCode) server.kill('SIGTERM')
    await done
    rmSync(dir,{recursive:true,force:true})
  })
  certificates(dir)
  const args=['--no-defaults','--basedir='+base,'--tmpdir='+dir,'--datadir='+data]
  if(oracle) execFileSync(join(base,'sbin/mysqld'),[...args,'--initialize-insecure','--mysqlx=OFF','--secure-file-priv=NULL'],{stdio:'pipe'})
  else execFileSync(join(base,'bin/mariadb-install-db'),[...args,'--skip-test-db',
    '--auth-root-authentication-method=socket'],{stdio:'pipe'})
  const port=await freePort(),database='hb_tls22',password=randomUUID(),admin=randomUUID()
  const init=join(dir,'init.sql')
  writeFileSync(init,[
    'CREATE DATABASE hb_dev18 CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;',
    ...['visible','hidden'].flatMap(role=>[
      "CREATE USER '"+role+"'@'127.0.0.1' IDENTIFIED BY '"+admin+"' REQUIRE SSL;",
      "GRANT SELECT, CREATE, INSERT, UPDATE, REFERENCES"+(role==='visible'?', TRIGGER':'')+
        " ON "+(oracle?'`hb\\_dev18`':'hb_dev18')+".* TO '"+role+"'@'127.0.0.1';"
    ]),
    'CREATE DATABASE hb_tls22 CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;',
    "CREATE USER 'setup22'@'127.0.0.1' IDENTIFIED BY '"+admin+"' REQUIRE SSL;",
    "GRANT ALL ON hb_tls22.* TO 'setup22'@'127.0.0.1' WITH GRANT OPTION;",
    "CREATE USER 'client22'@'127.0.0.1' IDENTIFIED BY '"+password+"' REQUIRE SSL;",

  ].join('\n'),{mode:0o600})
  server=spawn(join(base,oracle?'sbin/mysqld':'sbin/mariadbd'),[...args,...oracle?['--mysqlx=OFF','--secure-file-priv=NULL','--skip-log-bin']:[],'--socket=','--bind-address='+loopback,
    '--port='+port,'--skip-name-resolve','--local-infile=0','--pid-file='+join(dir,'server.pid'),
    '--log-error='+join(dir,'server.log'),'--innodb-buffer-pool-size=32M','--init-file='+init,
    '--require-secure-transport','--ssl-ca='+join(dir,'issuer.pem'),
    '--ssl-cert='+join(dir,'server.pem'),'--ssl-key='+join(dir,'server.key')],{stdio:'ignore'})
  done=new Promise(ok=>server.once('close',ok))
  // Host controls certificate verification, never routing. No external DNS lookup.
  function options(host='localhost',ca='issuer'){
    return {host,port,stream:()=>createConnection({host:loopback,port}),
      database,user:'client22',password,connectTimeout:3000,
      ssl:{verifyIdentity:true,rejectUnauthorized:true,ca:pem(ca)}}
  }
  let setup
  for(let i=0;;i++){
    if(server.exitCode!==null) throw Error('Lokaler TLS-Server beendet.')
    try {
      setup=await mysql.createConnection({...options(),user:'setup22',password:admin})
      break
    } catch(e) {
      if(e.code!=='ECONNREFUSED'||i>=150) throw e
      await wait(100)
    }
  }
  try {
    const [[info]]=await setup.query('SELECT @@datadir AS path,VERSION() AS version')
    assert.equal(resolve(info.path),resolve(data))
    t.diagnostic(info.version)
    await t.test('WEB01-DB-01 · Sicht vor der ersten Änderung',async t=>{
      const open=user=>mysql.createConnection({...options(),database:'hb_dev18',user,password:admin})
      const visible=await open('visible')
      t.after(()=>visible.end())
      const hidden=await open('hidden')
      t.after(()=>hidden.end())
      await migrationChecks(visible,hidden)
    })
    await setup.query(readFileSync('deploy/netcup/schema.sql','utf8'))
    await upgrade22(setup,{database})
    for(const [rights,tables] of [
      ['SELECT, UPDATE',['hb_gate']],
      ['SELECT, INSERT',['events','batch_members','dis_log','dis_keys','web_receipts']],
      ['SELECT, INSERT, UPDATE',['booking_objects','dis_orders','business','local_calendar','local_mail','local_reminders']],
      ['SELECT',['lag_product','lag_set','lag_role','lag_component']],
      ['SELECT, INSERT',['lag_override','lag_links','lag_article','lag_part','lag_movement','lag_inspection']],
      ['SELECT, INSERT, UPDATE',['lag_reservation']],
      ['SELECT, INSERT, DELETE',['dis_blocks','lag_set_use','lag_product_use','lag_assignment','lag_equipment','lag_stock','lag_master','lag_line','lag_place','lag_expected','lag_reminder']]
    ]) for(const table of tables)
      await setup.query("GRANT "+rights+" ON hb_tls22."+table+" TO 'client22'@'127.0.0.1'")
  } finally {await setup.end()}

  execFileSync(process.execPath,['scripts/pack-adapter.mjs',pkg],{stdio:'pipe'})
  const {connect}=await import(pathToFileURL(join(pkg,'adapter.mjs')))
  async function use(config,fn){
    const pool=mysql.createPool({...config,connectionLimit:2})
    const env={DB_HOST:config.host,DB_USER:config.user,DB_PASSWORD:config.password,DB_NAME:database}
    try {await fn(pool,env)} finally {await pool.end()}
  }
  await t.test('Gültige CA und localhost · TLS und echte Dispositionsabfrage',()=>use(options(),async(pool,env)=>{
    const adapter=await connect(pool,env)
    try {
      const [[tls]]=await pool.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
      assert.ok(tls.Value)
      t.diagnostic(tls.Value)
      await assert.rejects(pool.query('CREATE TABLE no_grant(id INT)'),{code:'ER_TABLEACCESS_DENIED_ERROR'})
      const result=await adapter.availability('mini-zirkus')
      assert.equal(result.ok,true)
      assert.deepEqual(result.days,[])
    } finally {await adapter.close()}
  }))
  await t.test('Zeitfenster · Versionsabgleich und Neuladen',()=>use(options(),async(pool,env)=>{
    const adapter=await connect(pool,env)
    const times={pickup:['09:00','10:00'],back:['19:00'],delivery:['11:00'],collection:['18:00']}
    try {
      const initial=await adapter.offers.read()
      assert.equal(initial.version,0)
      const input={version:0,times}
      assert.deepEqual(await adapter.offers.save(input),{version:1,times})
      assert.deepEqual(await adapter.offers.save(input),{version:1,times})
      await assert.rejects(adapter.offers.save(initial),{code:'VERSION'})
      await assert.rejects(adapter.offers.save({version:1,times:{...times,back:['27:00']}}),{code:'INVALID'})
    } finally {await adapter.close()}
    const next=await connect(pool,env)
    try {assert.deepEqual(await next.offers.read(),{version:1,times})} finally {await next.close()}
  }))
  await t.test('Rollen · Lager lesen und Verfügbarkeit nach Sperre prüfen',()=>use(options(),async(pool,env)=>{
    const adapter=await connect(pool,env)
    const reader={actor:'reader',rights:['read']},planner={actor:'planner',rights:['read','plan']}
    try {
      await assert.rejects(adapter.submit(true,{action:'read'}),{code:'DENIED'})
      const stock=await adapter.submit(true,{action:'read'},reader)
      assert.equal(stock.ok,true)
      assert.deepEqual(stock.catalog.articles,[])
      assert.equal((await adapter.submit(false,{action:'list'})).code,'DENIED')
      assert.equal((await adapter.submit(false,{action:'online'},planner)).code,'DENIED')
      const write={action:'write',events:[{kind:'article',articleId:'M',date:'2026-01-01',id:'actor-test',
        fields:{number:'M',name:'Mini-Zirkus',mode:'single',unit:'Stück',kind:'Burg'}}]}
      await assert.rejects(adapter.submit(true,write,reader),{code:'FORBIDDEN'})
      const role={actor:'warehouse22',rights:['read','stock']}
      assert.equal((await adapter.submit(true,write,role)).ok,true)
      assert.equal((await pool.query('SELECT actor FROM events'))[0][0].actor,role.actor)
      await assert.rejects(pool.query('DELETE FROM events'),{code:'ER_TABLEACCESS_DENIED_ERROR'})
      const from=Date.now()+3*86400000
      const block={action:'block',key:'tls22',ref:'tls22',type:'full',from,to:from+60000,reason:'TLS'}
      assert.equal((await adapter.submit(false,{...block,...planner},reader)).code,'DENIED')
      assert.equal((await adapter.submit(false,block,planner)).ok,true)
      const days=(await adapter.availability('mini-zirkus')).days
      assert.ok(days.includes(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(from)))
      assert.equal((await adapter.submit(false,{action:'unblock',key:'undo22',ref:block.ref,
        blockKey:block.key,reason:'TLS'},planner)).ok,true)
      assert.deepEqual((await adapter.availability('mini-zirkus')).days,[])
    } finally {await adapter.close()}
  }))
  await t.test('Unsichere Konfiguration abweisen',async()=>{
    for(const config of [options('127.0.0.1'),{...options(),multipleStatements:true},
      {...options(),ssl:false},...['verifyIdentity','rejectUnauthorized'].map(key=>({
        ...options(),ssl:{...options().ssl,[key]:false}
      }))]) await use(config,(pool,env)=>assert.rejects(connect(pool,env),{code:'STORAGE'}))
    await use(options(),async(pool,env)=>{
      for(const change of [{BOOKING_LIVE:'yes'},{DB_PASSWORD:''},{DB_NAME:'wrong'}])
        await assert.rejects(connect(pool,{...env,...change}),{code:'STORAGE'})
    })
  })
  for(const [label,config,error] of [
    ['Falscher Hostname',options('wrong.invalid'),/does not match|altname/i],
    ['Fremde CA',options('localhost','untrusted'),/self.signed|unable to verify|unable to get local issuer/i]
  ]) await t.test(label+' verhindert Anmeldung',()=>use(config,async(pool,env)=>{
    await assert.rejects(pool.getConnection(),error)
    await assert.rejects(connect(pool,env))
  }))
})

// Same disposable schema, same trigger, two independent authenticated sessions.
async function migrationChecks(full,limited) {
  const database='hb_dev18'
  const rows=async(c,sql)=>(await c.query(sql))[0]
  async function snapshot(){
    const data={}
    for(const row of await rows(full,'SHOW TABLES')){
      const table=Object.values(row)[0]
      data[table]=await rows(full,'SELECT * FROM '+table)
    }
    return data
  }
  async function blocked(c,run){
    const before=await snapshot()
    await assert.rejects(run(c),c===full?/Trigger vor Migration/:/Trigger-Sicht/)
    assert.deepEqual(await snapshot(),before)
  }
  async function both(run){
    await full.query('CREATE TRIGGER marker BEFORE UPDATE ON booking_objects FOR EACH ROW SET NEW.etag=NEW.etag')
    const list='SELECT 1 FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()'
    assert.equal((await rows(full,list)).length,1)
    assert.equal((await rows(limited,list)).length,0)
    await blocked(full,run)
    await blocked(limited,run)
    await full.query('DROP TRIGGER marker')
  }
  const up=c=>upgrade22(c,{database})
  await blocked(limited,install)
  await assert.rejects(up(full),/booking_objects/)
  assert.deepEqual(await snapshot(),{})
  await checkTriggers(full)
  await full.query(readFileSync('deploy/netcup/schema.sql','utf8'))
  await blocked(limited,up)
  await both(up)
  for(const sql of readFileSync('dev/innodb/schema.sql','utf8').split(';'))
    if(sql.trim()) await full.query(sql)
  await full.query('INSERT INTO hb_gate VALUES (1,1)')
  const {digest}=await proof(full,database)
  const legacy=c=>migrateLegacy(c,{database,digest,mapping:[]})
  await both(legacy)
  await legacy(full)
  await verify22(full)
  await both(install)
  // SHA-256 of the empty booking_objects inventory.
  const down=c=>rollback22(c,{database,fingerprint:createHash('sha256').digest('hex')})
  await both(down)
}
