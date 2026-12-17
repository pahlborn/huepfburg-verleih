// #66 · EP-03 R01. Preload only in the synthetic InnoDB calendar server.
// HB_TRACE20=/absolute/private/file NODE_OPTIONS="--import=file:///.../trace20.mjs" python dev/kalender/ablauf19_test.py innodb
import {createRequire,syncBuiltinESMExports} from 'node:module'
import {appendFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {Server} from 'node:http'
import {AsyncLocalStorage} from 'node:async_hooks'
import threads from 'node:worker_threads'
import {monitorEventLoopDelay} from 'node:perf_hooks'

if(threads.isMainThread && process.argv[1]?.endsWith('/dev/kalender/server.mjs') &&
   process.argv[2]==='innodb' && process.env.HB_TRACE20) trace()

function trace() {
  const local=new AsyncLocalStorage()
  const file=process.env.HB_TRACE20
  const refs=new Map()
  const delay=monitorEventLoopDelay({resolution:20})
  delay.enable()
  let sequence=0
  function save(item) {
    appendFileSync(file,JSON.stringify(item)+'\n',{mode:0o600})
  }
  function resources(){
    const {maxRSS,userCPUTime,systemCPUTime}=process.resourceUsage()
    const availKiB=Number(readFileSync('/proc/meminfo','utf8').match(/MemAvailable:\s+(\d+)/)[1])
    return {pid:process.pid,epoch:Date.now(),maxRSS,userCPUTime,systemCPUTime,availKiB,
      lagMs:Math.round(delay.max/1e6),rss:process.memoryUsage.rss()}
  }
  setInterval(()=>{save({kind:'process',...resources()});delay.reset()},200).unref()
  const emit=Server.prototype.emit
  Server.prototype.emit=function(name,...args) {
    if(name!=='request') return emit.call(this,name,...args)
    const [req,res]=args
    const path=req.url.split('?')[0]
    if(!['/api/bestellen','/api/dispo','/api/lager','/api/termine'].includes(path))
      return emit.call(this,name,...args)
    const row={kind:'command',n:++sequence,path,start:Date.now(),...resources()}
    res.once('close',()=>save({...row,end:Date.now(),http:res.statusCode,finished:res.writableFinished}))
    return local.run(row,()=>emit.call(this,name,...args))
  }
  const mysql=createRequire(resolve(process.env.HB_DEV_PACKAGE,'app.js'))('mysql2/promise')
  const connect=mysql.createConnection
  mysql.createConnection=async(...args)=>{
    const row=local.getStore()
    if(!row)return connect(...args)
    row.connect=Date.now()
    const c=await connect(...args).catch(e=>{row.connectError=e.code;throw e})
    row.open=Date.now()
    row.thread=c.threadId
    row.sqlCount=0
    for(const key of ['query','execute','beginTransaction','commit','rollback']){
      const original=c[key].bind(c)
      c[key]=async(...params)=>{
        const gate=key==='query' && String(params[0]).includes('hb_gate')
        if(gate)row.wait=Date.now()
        if(key==='query'||key==='execute')row.sqlCount++
        try {
          const result=await original(...params)
          if(gate)row.acquired=Date.now()
          if(!['query','execute'].includes(key)){
            row[key]=Date.now()
            row[key+'Active']=Boolean(result[0].serverStatus&1)
          }
          return result
        } catch(e) {row.sqlError=e.code;row.failedMethod=key;throw e}
      }
    }
    return c
  }
  threads.Worker=class extends threads.Worker{
    constructor(entry,options) {
      super(entry,options)
      const row=local.getStore()
      if(!row || !String(entry).endsWith('/innodb/command.mjs'))return
      const {input,method}=options.workerData
      row.action=input.action
      row.method=method
      row.preview=!!input.preview
      row.worker=Date.now()
      const remember=ref=>{
        if(!ref)return
        if(!refs.has(ref))refs.set(ref,refs.size+1)
        row.reference=refs.get(ref)
      }
      remember(input.ref)
      this.on('message',({result,error,outcome})=>{
        if(!result && !error)return
        row.outcome=outcome
        row.workerDone=Date.now()
        row.failed=error?.code??result?.code
        row.ok=result?.ok
        const order=result?.order
        if(order){
          remember(order.ref)
          row.model=order.model
          row.delivery=order.slot?.delivery??order.wish?.delivery
          row.version=order.version
          row.status=order.status
        }
      })
      this.on('error',e=>{row.workerError=e.code??e.name})
    }
  }
  syncBuiltinESMExports()
  save({kind:'start',node:process.version,...resources()})
}
