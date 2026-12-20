// Local DEV host. The owner and read-only views are separate server configurations.
import {createServer} from 'node:http'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {defaultHours} from '../disposition/test-effects.mjs'
import {regularTimes} from './offers.mjs'
import {customer} from './customer.mjs'
import {connect} from './service.mjs'
const [file,port='8788']=process.argv.slice(2)
const role=process.env.LAGER_ROLE??'owner'
if(!file||!['owner','read'].includes(role)) throw Error('Lokale DEV-Datei und Testrolle prüfen.')
const withCustomer=role==='owner'&&process.env.HB_DEV_CUSTOMER==='1'
const cwd=fileURLToPath(new URL('.',import.meta.url))
const read=path=>readFileSync(join(cwd,path),'utf8')
function bundle(entry){
  return execFileSync(process.env.ESBUILD||'esbuild',[entry,'--bundle','--platform=browser','--format=iife',
    '--charset=utf8','--legal-comments=none'],{cwd,encoding:'utf8'}).replace(/<\/script/gi,'<\\/script')
}
const tmp=mkdtempSync(join(tmpdir(),'hb-app-'))
let warehouse
try{
  const path=join(tmp,'lager.html')
  execFileSync(process.execPath,['../lager-ui/pflege/build.mjs',path],{cwd})
  warehouse=readFileSync(path,'utf8').replace('<body class="pflege">','<body class="pflege" data-desk="'+role+'">').replace('</body>',()=>'<script>'+bundle('lager.mjs')+'</script></body>')
}finally{rmSync(tmp,{recursive:true})}
const html=`<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Disposition · Vermietung</title>
<style>${read('../dispo/style.css')}\n${read('style.css')}</style></head>
<body><header class="mast"><div class="wrap"><strong>Hüpfburg <span>Haimhausen</span></strong>
<span class="sample">DEV · ${role==='read'?'Nur lesen':'Vermietung'}</span>
<div class="actions">${withCustomer?'<button data-times disabled>Übergabezeiten</button>':''}<button data-lager>Lagerverwaltung</button><button data-help>Hilfe</button></div></div></header>
<main class="wrap" aria-live="polite">Kalender wird geladen …</main>
<dialog aria-labelledby="heading"></dialog><script>${role==='owner'?bundle('test-booking.mjs'):''}</script><script>${bundle('app.mjs')}</script></body></html>`
const service=await connect(file,role)
const offers=regularTimes(file)
if(role==='owner'&&process.env.HB_DEV_REVIEW_RESULT){
  const {mandateGateway,simulatedProvider}=await import('../disposition/test-provider.mjs')
  const outcome=process.env.HB_DEV_REVIEW_RESULT
  const gateway=mandateGateway(service.submit,{status:job=>{
    if(outcome==='error')throw Error('DEV')
    return simulatedProvider(job,outcome,process.env.HB_DEV_CARD_UNTIL).status(job)
  }})
  await gateway.reviewDue()
}
const storefront=withCustomer?await customer(service,offers,file==='innodb'):null
const server=createServer(async(req,res)=>{
  function reply(status,body,type='application/json'){
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"})
    res.end(type==='text/html'?body:JSON.stringify(body))
  }
  const host='127.0.0.1:'+server.address().port
  const path=req.url.split('?')[0]
  if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host))
    return reply(403,{ok:false,code:'DENIED'})
  if(req.method==='GET' && ['/', '/lager'].includes(path))
    return reply(200,path==='/'?html:warehouse,'text/html')
  const settings=withCustomer&&path==='/api/zeiten'
  if(settings&&req.method==='GET'){
    try{return reply(200,offers.read())}catch{return reply(500,{ok:false})}
  }
  if(req.method!=='POST'||!settings&&!['/api/lager','/api/dispo'].includes(path))return reply(404,{ok:false})
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,{ok:false})
  try{
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){
      body+=part
      if(body.length>512000)return reply(413,{ok:false,code:'INVALID'})
    }
    const input=JSON.parse(body)
    if(settings)return reply(200,offers.save(input))
    if(['customerInvitation','localMandateResult','mandateJob','bindSetup','paymentOwner','claimReviews','reviewQueue','reviewResult','deliveryJob','deliveryAccepted','deliveryConfirmed'].includes(input.action))return reply(403,{ok:false,code:'DENIED'})
    delete input.offer
    if(path==='/api/dispo'&&withCustomer){
      const hours=Number(process.env.HB_DEV_INVITE_HOURS??defaultHours)
      if(!Number.isSafeInteger(hours)||hours<1||!Number.isSafeInteger(hours*3600000))return reply(409,{ok:false,code:'INVALID'})
      const submit=({windows,version,times})=>service.submit(false,{...input,offer:{windows,version,times,hours,enabled:!!process.env.HB_DEV_MANDATE_RESULT,
        sendResult:process.env.HB_DEV_INVITE_SEND??'accepted'}})
      if(input.action==='releaseReservation'){
        const result=await offers.withLock(submit)
        return reply(result.ok?200:409,result)
      }
      if(input.action==='read'&&input.view==='reservation'){
        const result=await submit(offers.read())
        const editor=result.reservation?.editor
        if(editor?.access){
          editor.link='http://127.0.0.1:'+storefront.address().port+'/einladung/#'+
            new URLSearchParams({ref:input.ref,token:editor.access})
          delete editor.access
        }
        return reply(result.ok?200:409,result)
      }
      if(['confirm','devInvite','reject'].includes(input.action)){
        const {windows}=offers.read()
        if(windows.pickup.length||windows.back.length||process.env.HB_DEV_MANDATE_RESULT)input.offer={hours}
      }
    }
    const result=await service.submit(path==='/api/lager',input)
    if((withCustomer||process.env.HB_DEV_REVIEW_RESULT)&&result.ok&&['calendar','read','plan'].includes(input.action)){
      const {windows}=offers.read()
      if(role==='owner'&&input.action!=='plan'&&!input.view){
        const {tasks}=await service.submit(false,{action:'reviewQueue'})
        for(const order of result.orders??[result.order])if(order&&tasks?.includes(order.ref))order.reviewTask=true
      }
      result.windowMode=!!(process.env.HB_DEV_MANDATE_RESULT||windows.pickup.length||windows.back.length)
    }
    reply(result.ok===false?409:200,result)
  }catch(e){
    const known=['DENIED','NOT_FOUND','VERSION','KEY','CONFLICT','INVALID'].includes(e.code)
    if(!known && path==='/api/dispo')return reply(500,{ok:false,code:'UNKNOWN'})
    reply(e.code==='DENIED'?403:409,{ok:false,code:e.code??'INVALID',message:e.code?.startsWith('ERR_')?'Speicherstand prüfen.':e.message})
  }
})
server.listen(Number(port),'127.0.0.1',()=>{
  console.log('http://127.0.0.1:'+server.address().port)
  if(storefront)console.log('http://127.0.0.1:'+storefront.address().port)
})
async function stop(){
  await Promise.all([server,storefront].filter(Boolean).map(s=>new Promise(resolve=>s.close(resolve))))
  await service.close()
}
process.once('SIGTERM',stop)
process.once('SIGINT',stop)
