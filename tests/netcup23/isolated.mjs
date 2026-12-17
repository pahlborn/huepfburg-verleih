// Test process only. Exercise the packaged app.js behind a loopback TLS proxy.
// Bind the proposed adapter contract to the existing isolated InnoDB test service.
// Never install this module in the deliverable.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import http from 'node:http'
import https from 'node:https'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {openInnoDesk} from '../../dev/innodb/desk.mjs'
import {regularTimes} from '../../dev/kalender/offers.mjs'

const root=resolve(process.env.HB_DEV_PACKAGE)
const app=pathToFileURL(resolve(root,'app.js')).href
assert.ok(process.env.HB_DEV_SOCKET)
const here='127.0.0.1'
let server
const proxy=https.createServer({key:readFileSync(process.argv[2]),cert:readFileSync(process.argv[3])},(req,res)=>{
  const upstream=http.request({hostname:here,port:server.address().port,path:req.url,headers:req.headers,method:req.method},r=>{
    res.writeHead(r.statusCode,r.headers)
    r.pipe(res)
  })
  req.pipe(upstream)
})
proxy.listen(0,here)
await once(proxy,'listening')
const origin='https://'+here+':'+proxy.address().port
Object.assign(process.env,{PUBLIC_ORIGIN:origin,DB_HOST:'db.invalid',DB_USER:'test',DB_PASSWORD:'unused',DB_NAME:'test',PORT:'0'})
const listen=http.Server.prototype.listen
http.Server.prototype.listen=function(port){
  assert.equal(port,0)
  server=this
  return listen.call(this,0,here,()=>console.log(origin))
}
registerHooks({resolve(specifier,context,next) {
  if(context.parentURL===app&&specifier==='./adapter.mjs')return {url:import.meta.url,shortCircuit:true}
  return next(specifier,context)
}})
export async function connect(pool){
  assert.ok(pool.pool.config.connectionConfig.ssl.rejectUnauthorized)
  assert.ok(pool.pool.config.connectionConfig.ssl.verifyIdentity)
  return {
    bucket:{},hooks:{},offers:regularTimes('innodb'),
    async submit(stock,command,principal) {
      const desk=await openInnoDesk({...principal,now:()=>Date.parse('2027-05-01T10:00:00+02:00')})
      try{return await (stock?desk.stock(command):desk.run(command))}
      finally{await desk.close()}
    },
    close(){proxy.close();proxy.closeAllConnections()}
  }
}
// Defer until this module has finished evaluating.
setImmediate(()=>import(app))
