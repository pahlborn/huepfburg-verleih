// Run against the installed package only. No account, external request or production data.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {fixture,origin,reviewFixture} from './fixture.mjs'

const root=resolve(process.argv[2])
const load=name=>import(pathToFileURL(resolve(root,name)))
const {createRoutes}=await load('routes.mjs')
const {default:site}=await load('booking-site.mjs')
const key=randomBytes(32).toString('base64url')
const config={PUBLIC_ORIGIN:origin,OWNER_KEY_SHA256:createHash('sha256').update(key).digest('hex'),
  OWNER_RIGHTS:'read,plan,stock,inspect,handover'}
const times={pickup:['09:00'],back:[],delivery:[],collection:[]}
const paths=['/intern/','/intern/lager','/intern/anleitungen','/api/pruefen']
const apis=['/api/lager','/api/dispo','/api/zeiten','/api/review']
const submit={method:'POST',headers:{origin,'Content-Type':'application/json'},body:'{"action":"read"}'}
const form=data=>({method:'POST',headers:{origin},body:new URLSearchParams(data)})
function harness(options={},worker=site,routes=createRoutes){
  const calls=[]
  const record=(...params)=>{calls.push(params);return {ok:true}}
  const adapter={submit:record,offers:{read:()=>({times}),save:record},availability:()=>({ok:true,days:[],winter:[]})}
  const run=routes({...config,...options},adapter,worker)
  const call=(path,init)=>run(new Request(origin+path,init))
  const login=async()=>{
    const r=await call('/intern/login',form({key}))
    assert.equal(r.status,303)
    const cookie=r.headers.get('set-cookie').split(';')[0]
    const html=await (await call('/intern/',{headers:{cookie}})).text()
    const csrf=html.match(/name="csrf" value="([^"]+)"/)[1]
    return {cookie,csrf,headers:{cookie,'X-HB-CSRF':csrf,...submit.headers}}
  }
  return {call,calls,adapter,login}
}

test('Package boundaries and exact draft',async()=>{
  assert.deepEqual(readdirSync(resolve(root,'httpdocs')),[])
  assert.deepEqual(readdirSync(resolve(root,'internal')).sort(),['dispo.html','guides.html','lager.html'])
  const guide=readFileSync(resolve(root,'internal/guides.html'))
  assert.equal(createHash('sha256').update(guide).digest('hex'),'40eda0182a8e4a4b18f7c2039ee0fba0ac13641efd474987484e4c8d5c2994d5')
  for(const name of ['dispo','lager']){
    const html=readFileSync(resolve(root,'internal',name+'.html'),'utf8')
    assert.doesNotMatch(html,/HB_DEV_|LAGER_ROLE|127\.0\.0\.1|data-desk=|Lokale Testdaten|id="simulation"/)
  }
  for(const path of ['/internal/guides.html','/internal/lager.html','/internal/dispo.html','/docs/hb-dok-002/HB-DOK-002-R06.html','/app.js','/adapter.mjs','/api/dispo'])
    assert.notEqual((await harness().call(path)).status,200)
})
test('Missing configuration, direct access and proxy identity alone are denied',async()=>{
  for(const bad of [{OWNER_KEY_SHA256:''},{OWNER_RIGHTS:''},{OWNER_RIGHTS:'read,admin'},{BOOKING_LIVE:'yes'}]){
    const {call}=harness(bad)
    assert.equal((await call('/intern/login',form({key}))).status,503)
  }
  const {call,calls}=harness()
  for(const path of [...paths,...apis]){
    const response=await call(path,{headers:{authorization:'Basic Zm9vOmJhcg==','X-Role':'owner'}})
    assert.equal(response.status,paths.includes(path)?303:401)
    assert.match(response.headers.get('cache-control'),/no-store/)
  }
  assert.equal((await call('/intern/login',form({key:'wrong'}))).status,401)
  assert.equal((await call('/api/review-tick',submit)).status,403)
  assert.equal(calls.length,0)
})
test('Session, explicit rights, origin, CSRF, invalid input and logout',async()=>{
  const {call,calls,login,adapter}=harness()
  const {cookie,csrf,headers}=await login()
  for(const path of apis){
    for(const patch of [{'X-HB-CSRF':''},{origin:'https://other.invalid'},{'sec-fetch-site':'cross-site'}])
      assert.equal((await call(path,{...submit,headers:{...headers,...patch}})).status,403)
  }
  for(const body of ['{','null','[]','{"action":"online"}','{"action":"calendar","rights":["plan"]}'])
    assert.equal((await call('/api/dispo',{...submit,headers,body})).status,400)
  assert.equal(calls.length,0)
  assert.equal((await call('/api/lager',{...submit,headers})).status,200)
  assert.deepEqual(calls,[[true,{action:'read'},{actor:'vermietung',rights:config.OWNER_RIGHTS.split(',')}]])
  for(const [code,status] of Object.entries({KEY:409,VERSION:409,CONFLICT:409,BOM:409,INVALID:400,NOT_FOUND:404,
      DENIED:403,FORBIDDEN:403,UNKNOWN:503,STORAGE:503,BUSY:503})){
    adapter.submit=()=>({ok:false,code,message:'private stack'})
    const response=await call('/api/dispo',{...submit,headers})
    assert.equal(response.status,status)
    assert.doesNotMatch(await response.text(),/private stack/)
  }
  const logout=form({csrf})
  assert.equal((await call('/intern/logout',{...logout,headers:{cookie,origin}})).status,303)
  assert.equal((await call('/api/lager',{...submit,headers})).status,401)
  const read=harness({OWNER_RIGHTS:'read'})
  const viewer=await read.login()
  for(const path of apis)
    assert.equal((await read.call(path,{...submit,headers:viewer.headers,body:'{"action":"write"}'})).status,403)
  assert.equal(read.calls.length,0)
})
test('Calendar union with stock, no public inventory, fail closed on missing view',async t=>{
  const f=await fixture(t)
  const {call,adapter}=harness(f.env)
  adapter.availability=()=>({ok:true,days:['2027-05-01'],winter:[],private:'secret'})
  const r=await call('/api/termine?burg=mini-zirkus')
  assert.equal(r.status,200)
  const body=await r.json()
  assert.deepEqual(body.days,['2027-05-01'])
  assert.deepEqual(body.offers,times)
  assert.ok(!('private' in body))
  adapter.availability=()=>({ok:false})
  assert.equal((await call('/api/termine?burg=mini-zirkus')).status,503)
})
test('Review requires both authenticated session and previous review permission',async t=>{
  const f=await reviewFixture(t)
  const {call,login}=harness(f.env)
  const {cookie,csrf,headers}=await login()
  const html=await (await call('/api/pruefen',{headers:{cookie}})).text()
  assert.ok(html.includes('name="hb-csrf" content="'+csrf+'"')&&html.includes('X-HB-CSRF'))
  const list=k=>call('/api/review',{...submit,headers:{...headers,'X-Review-Key':k},body:'{"action":"list"}'})
  assert.equal((await list('wrong')).status,403)
  assert.equal((await list(f.adminKey)).status,200)
})
test('A denied warehouse edit is a definite rejection, not an ambiguous write',async()=>{
  const {call,login,calls}=harness({OWNER_RIGHTS:'read'})
  const {headers}=await login()
  const response=await call('/api/lager',{...submit,headers,body:'{"action":"write"}'})
  assert.equal(response.status,403)
  assert.deepEqual(await response.json(),{ok:false,code:'DENIED',message:'Für diese Aktion fehlt die Berechtigung.'})
  assert.equal(calls.length,0)
})
test('Idle expiry at 10 minutes and absolute expiry at eight hours despite activity',async t=>{
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const {call,login}=harness()
  const idle=await login(), active=await login()
  const status=async session=>(await call('/api/zeiten',{headers:session.headers})).status
  const interval=10*60*1000
  now+=interval-1
  assert.equal(await status(active),200)
  now++
  assert.equal(await status(idle),401)
  for(let i=0;i<94;i++){
    now+=interval/2
    assert.equal(await status(active),i===93?401:200)
  }
})
test('Authenticated preview fails closed for missing or altered R06 after installation',async t=>{
  const dir=mkdtempSync(resolve(tmpdir(),'hb-r06-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(resolve(dir,'internal'))
  for(const name of ['routes.mjs','internal.mjs','internal/dispo.html'])
    copyFileSync(resolve(root,name),resolve(dir,name))
  const {createRoutes:routes}=await import(pathToFileURL(resolve(dir,'routes.mjs')))
  const {call,login}=harness({},site,routes)
  const {cookie}=await login()
  const file=resolve(dir,'internal/guides.html')
  const preview=()=>call('/intern/anleitungen',{headers:{cookie}})
  assert.equal((await preview()).status,503)
  const draft=readFileSync(resolve(root,'internal/guides.html'))
  writeFileSync(file,Buffer.concat([draft,Buffer.from('altered')]))
  const denied=await preview()
  assert.equal(denied.status,503)
  assert.doesNotMatch(await denied.text(),/altered|<script/)
  writeFileSync(file,draft)
  assert.equal((await preview()).status,200)
})

test('Fresh workers share activity, CSRF, logout and the 10-minute deadline',async t=>{
  const dir=mkdtempSync(resolve(tmpdir(),'hb-workers-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(resolve(dir,'internal'))
  for(const name of ['internal.mjs','internal/dispo.html','internal/lager.html'])
    copyFileSync(resolve(root,name),resolve(dir,name))
  const {spawnSync}=await import('node:child_process')
  const program=`
    import {createInternal} from './internal.mjs'
    import {readFileSync} from 'node:fs'
    const {config,now,path,method,cookie,csrf,body,form}=JSON.parse(readFileSync(0,'utf8'))
    Date.now=()=>now
    const handle=createInternal(config,{submit:()=>({ok:true})})
    const origin=config.PUBLIC_ORIGIN
    const headers={origin,cookie,'X-HB-CSRF':csrf,'Content-Type':form?'application/x-www-form-urlencoded':'application/json'}
    const r=await handle(new Request(origin+path,{method,headers,body}))
    const html=await r.text()
    process.stdout.write(JSON.stringify({status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],
      csrf:html.match(/name="csrf" value="([^"]+)"/)?.[1],activity:html.includes('/intern/activity')}))
  `
  let cookie='',csrf=''
  const start=Date.now()
  function run(ms,path,status,body,form=false,profile=config){
    const input=JSON.stringify({config:profile,now:start+ms,path,method:body?'POST':'GET',cookie,csrf,body,form})
    const child=spawnSync(process.execPath,['--input-type=module','-e',program],{cwd:dir,input,encoding:'utf8'})
    assert.equal(child.status,0)
    const result=JSON.parse(child.stdout)
    assert.equal(result.status,status,path)
    return result
  }
  const login=ms=>run(ms,'/intern/login',303,'key='+key,true).cookie
  cookie=login(0)
  const page=run(120000,'/intern/',200)
  assert.ok(page.activity&&page.csrf)
  csrf=page.csrf
  assert.ok(run(719999,'/intern/lager',200).csrf===csrf)
  run(1319998,'/intern/activity',204,'{}')
  run(1919997,'/api/lager',200,'{"action":"read"}')
  run(2519997,'/api/lager',401,'{"action":"read"}')
  cookie=login(2520000)
  csrf=run(2520010,'/intern/',200).csrf
  run(2520020,'/intern/logout',303,'csrf='+csrf,true)
  run(2520030,'/intern/lager',303)
  cookie=login(2520040)
  run(2520050,'/intern/',303,undefined,false,{...config,OWNER_RIGHTS:'read'})
  run(2520060,'/intern/',303)
})

test('Untrusted or invalid activity cannot prolong a session',async t=>{
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const {call,login}=harness()
  const {cookie,headers}=await login()
  now+=590000
  assert.equal((await call('/intern/activity',{method:'POST',headers:{origin,cookie}})).status,403)
  assert.equal((await call('/intern/activity',{method:'POST',headers:{...headers,'sec-fetch-site':'cross-site'}})).status,403)
  now+=10000
  assert.equal((await call('/intern/activity',{method:'POST',headers})).status,401)
})

test('Retired worker cannot clear a new profile session',async()=>{
  const retired=harness()
  const old=await retired.login()
  const active=harness({OWNER_RIGHTS:'read'})
  const viewer=await active.login()
  assert.equal((await retired.call('/api/lager',{...submit,headers:old.headers})).status,401)
  assert.equal((await retired.call('/intern/login',form({key}))).status,503)
  assert.equal((await active.call('/api/lager',{...submit,headers:viewer.headers})).status,200)
})

test('Visible interaction signals activity, idle and hidden tabs stay quiet',async()=>{
  const {runInNewContext}=await import('node:vm')
  const {call,login}=harness()
  const {cookie,csrf}=await login()
  const html=await (await call('/intern/lager',{headers:{cookie}})).text()
  const script=html.match(/<script nonce="[^"]+">([^<]*?\/intern\/activity[\s\S]*?)<\/script>/)[1]
  const listeners={},signals=[],timers=[]
  const document={hidden:false,addEventListener:(name,fn)=>{listeners[name]=fn}}
  runInNewContext(script,{document,performance:{now:()=>1},
    fetch:async(path,init)=>{signals.push([path,init.method,init.headers['X-HB-CSRF']===csrf])},
    setTimeout:fn=>timers.push(fn)})
  assert.equal(timers.length,0)
  listeners.input({isTrusted:false})
  document.hidden=true
  listeners.keydown({isTrusted:true})
  assert.equal(signals.length,0)
  document.hidden=false
  listeners.input({isTrusted:true})
  assert.deepEqual(signals,[['/intern/activity','POST',true]])
  listeners.input({isTrusted:true})
  listeners.pointerdown({isTrusted:true})
  assert.equal(timers.length,1)
  timers.shift()()
  assert.equal(signals.length,2)
  assert.equal(timers.length,0)
  listeners.input({isTrusted:true})
  document.hidden=true
  timers.shift()()
  assert.equal(signals.length,2)
  assert.equal(timers.length,0)
})
