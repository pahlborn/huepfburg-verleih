// EP-03 #62. Disposable MariaDB with an isolated account, local socket or sandbox loopback.
import {execFileSync,spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {lstatSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:net'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

const database='hb_dev18'
const root=realpathSync(tmpdir())

const connectBudget=3000
const unavailable=()=>Object.assign(Error('Lokale Verbindung nicht hergestellt. Bitte den Stand erneut lesen.'),{code:'STORAGE'})

// Only the driver dial may be repeated. Isolation checks and SQL are outside
// this boundary. Never pass zero to mysql2 (it would disable the timer).
async function connect(mysql,options,policy) {
  if(!policy) return mysql.createConnection({...options,connectTimeout:connectBudget})
  const deadline=Math.min(policy.deadline,performance.now()+connectBudget)
  for(;;) {
    const remaining=Math.floor(deadline-performance.now())
    if(remaining<1) throw unavailable()
    const connectTimeout=policy.retried ? remaining : Math.min(remaining,connectBudget/2)
    let db
    try {
      db=await mysql.createConnection({...options,connectTimeout})
    } catch(e) {
      if(e.code!=='ETIMEDOUT' || e.syscall!=='connect') throw e
      if(policy.retried) throw unavailable()
      policy.retried=true
      continue
    }
    if(performance.now()<=deadline) return db
    db.destroy()
    throw unavailable()
  }
}

export function connection(socket=process.env.HB_DEV_SOCKET) {
  return open(socket)
}

export function readConnection(socket=process.env.HB_DEV_SOCKET) {
  return open(socket,{deadline:performance.now()+connectBudget,retried:false})
}

async function open(socket,policy) {
  // Only our private, disposable test instances. Never accept a hostname.
  const dir=dirname(socket||'.')
  if(dirname(dir)!==root || !/^hb18-[a-zA-Z0-9]{6}$/.test(basename(dir)) ||
      !['dev.sock','loopback'].some(name=>socket===join(dir,name)) || realpathSync(dir)!==dir)
    throw Error('Nur der Socket der eigenen DEV-Instanz ist zulässig.')
  const home=lstatSync(dir)
  if(home.uid!==process.getuid() || (home.mode&0o077)!==0)
    throw Error('Lokales DEV-Verzeichnis prüfen.')
  const pkg=process.env.HB_DEV_PACKAGE
  if(!pkg) throw Error('HB_DEV_PACKAGE muss auf das entpackte lokale Paket zeigen.')
  const mysql=createRequire(resolve(pkg,'app.js'))('mysql2/promise')
  const password=readFileSync(join(dir,'token'),'utf8')
  const stat=lstatSync(socket)
  const target={socketPath:socket}
  if(basename(socket)==='loopback'){
    if(!stat.isFile() || stat.uid!==home.uid || (stat.mode&0o077)!==0) throw Error('DEV-Verweis prüfen.')
    const port=Number(readFileSync(socket,'utf8'))
    if(!Number.isInteger(port) || port<1024 || port>65535) throw Error('Ungültiger DEV-Port.')
    delete target.socketPath
    Object.assign(target,{host:'127.0.0.1',port})
  } else if(!stat.isSocket()) throw Error('Ungültiger DEV-Socket.')
  if(process.env.HB_MYSQL_BASE) target.serverPublicKey=readFileSync(join(dir,'data/public_key.pem'),'utf8')
  const db=await connect(mysql,{...target,user:database,database,password,charset:'utf8mb4'},policy)
  try {
    const [[info]]=await db.query('SELECT @@skip_networking AS isolated, @@datadir AS folder')
    if(Boolean(info.isolated)!==!!target.socketPath || realpathSync(info.folder)!==join(dir,'data'))
      throw Error('Lokale Datenbank nicht isoliert.')
    return db
  } catch(e) {db.destroy();throw e}
}

async function probe(options){
  const server=createServer()
  await new Promise((ok,fail)=>server.once('error',fail).listen(options,ok))
  const result=server.address()
  await new Promise(ok=>server.close(ok))
  return result
}

export async function startLocal() {
  const oracle=!!process.env.HB_MYSQL_BASE
  const base=resolve(process.env.HB_MYSQL_BASE||process.env.HB_MARIADB_BASE||'/usr')
  const dir=mkdtempSync(join(root,'hb18-'))
  let socket=join(dir,'dev.sock')
  const network=[]
  const init=join(dir,'init.sql')
  const args=['--no-defaults','--basedir='+base,'--tmpdir='+dir,'--datadir='+join(dir,'data')]
  let server,done,closed=false

  async function stop(){
    if(server?.exitCode===null && !server.signalCode) server.kill('SIGTERM')
    await done
  }
  async function close(){
    closed=true
    await stop()
    rmSync(dir,{recursive:true,force:true})
  }
  async function boot(first){
    if(closed) throw Error('Die lokale Instanz wurde entfernt.')
    server=spawn(join(base,oracle?'sbin/mysqld':'sbin/mariadbd'),[...args,...oracle?['--mysqlx=OFF','--secure-file-priv=NULL','--skip-log-bin']:[],...network,
      '--skip-name-resolve','--local-infile=0','--pid-file='+join(dir,'server.pid'),
      '--log-error='+join(dir,'server.log'),'--innodb-buffer-pool-size=32M',
      ...(first?['--init-file='+init]:[])],{stdio:'ignore'})
    let error
    done=new Promise(resolve=>{
      server.once('error',e=>{error=e})
      server.once('close',resolve)
    })
    // Share one timeout retry across the entire readiness poll.
    const policy={deadline:performance.now()+15000,retried:false}
    for(let i=0;;i++){
      if(performance.now()>=policy.deadline) throw unavailable()
      if(error) throw error
      if(server.exitCode!==null || server.signalCode) throw Error('Lokale Datenbank unerwartet beendet.')
      try {
        const db=await open(socket,policy)
        await db.end()
        return
      }catch(e){
        if(i>=150 || !['ENOENT','ECONNREFUSED','ER_ACCESS_DENIED_ERROR','ER_BAD_DB_ERROR'].includes(e.code))
          throw e
        await wait(Math.min(100,policy.deadline-performance.now()))
      }
    }
  }
  try {
    let host='localhost'
    try {
      await probe(socket)
      network.push('--socket='+socket,'--skip-networking')
    } catch(e) {
      // Some sandboxes forbid binding Unix sockets. Use the same isolated
      // loopback setup as pk04, never a configurable host or inherited DSN.
      if(e.code!=='EPERM') throw e
      host='127.0.0.1'
      const {port}=await probe({host,port:0})
      socket=join(dir,'loopback')
      writeFileSync(socket,String(port),{mode:0o600})
      network.push('--socket=','--bind-address='+host,'--port='+port)
    }
    if(oracle) execFileSync(join(base,'sbin/mysqld'),[...args,'--initialize-insecure','--mysqlx=OFF','--secure-file-priv=NULL'],{stdio:'pipe'})
  else execFileSync(join(base,'bin/mariadb-install-db'),[...args,'--skip-test-db',
      '--auth-root-authentication-method=socket'],{stdio:'pipe'})
    const token=randomUUID()
    writeFileSync(join(dir,'token'),token,{mode:0o600})
    writeFileSync(init,[
      'CREATE DATABASE hb_dev18 CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;',
      "CREATE USER 'hb_dev18'@'"+host+"' IDENTIFIED BY '"+token+"';",
      ...oracle?["GRANT SELECT ON performance_schema.events_errors_summary_global_by_error TO 'hb_dev18'@'"+host+"';"]:[],
      "GRANT ALL ON hb_dev18.* TO 'hb_dev18'@'"+host+"';"
    ].join('\n'),{mode:0o600})
    await boot(true)
    rmSync(init)
    return {socket,close,async restart(){await stop();await boot(false)},get stopped(){return done}}
  } catch(e) {await close();throw e}
}

async function main(){
  const {install,importFixture,exportFixture}=await import('./migrate.mjs')
  const {seed}=await import('../disposition/examples.mjs')
  const [mode,path,...extra]=process.argv.slice(2)
  if(mode && !(mode==='--empty'&&!path) && (!['--import','--export'].includes(mode) || !path || extra.length))
    throw Error('Aufruf ohne Parameter, mit --empty oder mit --import bzw. --export und einer neuen DEV-Datei.')
  if(mode==='--export'){
    const db=await connection()
    try {await exportFixture(db,path)} finally {await db.end()}
    return
  }
  const stop=new Promise(resolve=>{
    process.once('SIGINT',resolve)
    process.once('SIGTERM',resolve)
  })
  const instance=await startLocal()
  try {
    const db=await connection(instance.socket)
    try {
      await install(db)
      if(mode==='--import') await importFixture(db,path)
      else if(!mode) {
        const sample=join(dirname(instance.socket),'seed.db')
        seed(sample,{mats:Number(process.env.HB_MATS||12)})
        await importFixture(db,sample)
        rmSync(sample)
      }
    } finally {await db.end()}
    console.log(instance.socket)
    await Promise.race([stop,instance.stopped.then(()=>{throw Error('Lokale Datenbank beendet.')})])
  } finally {await instance.close()}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main()
