// Separate loopback origin. Only public assets, customer APIs and the local
// payment stand-in. Never forward a client-supplied command or slot.
import {createServer} from 'node:http'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {getCastle} from '../../lib/castles.ts'
import {mandateGateway,simulatedProvider} from '../disposition/test-provider.mjs'
import {invitationPage} from './invitation.mjs'
import {esc} from './common.mjs'

const failures={
  RESELECT:'Bitte prüfen Sie Ihre Auswahl und wählen Sie den passenden Weg erneut. Es wurde nichts gebucht oder bezahlt.',
  CONFLICT:'Die Anfrage ist mit dieser Auswahl nicht möglich. Bitte prüfen Sie Termin und Ausstattung.',
  BOM:'Die benötigte Ausstattung ist noch ungeklärt. Bitte nehmen Sie Kontakt mit uns auf.',
  INVALID:'Bitte prüfen Sie Ihre Angaben und die gewünschten Zeiten.',
  KEY:'Zu diesem Vorgang liegen bereits andere Angaben vor. Bitte senden Sie keine neue Anfrage oder Buchung.',
  BUSY:'Der Dienst ist gerade belegt. Bitte versuchen Sie es mit denselben Angaben erneut.'
}

export async function customer(service,offers,directAvailable=false){
  // Keep the simulated payment page entirely outside the distributable build.
  const checkouts=new Map()
  const site=(await import(pathToFileURL(resolve(process.env.HB_DEV_PACKAGE?
    process.env.HB_DEV_PACKAGE+'/booking-site.mjs':'dist/server/index.js')))).default
  const server=createServer(async(req,res)=>{
    const origin='http://127.0.0.1:'+server.address().port
    const reply=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    const unknown=()=>reply(503,{message:'Der Eingang ist ungeklärt. Bitte dieselbe Anfrage unverändert erneut senden.'})
    try{
      const url=new URL(req.url,origin)
      if('http://'+req.headers.host!==origin||url.origin!==origin||
        (req.headers.origin&&req.headers.origin!==origin))return reply(403,{})
      if(req.method==='GET'&&url.pathname==='/api/termine'){
        const slug=url.searchParams.get('burg')
        const view=await service.submit(false,{action:'availability',slug})
        if(!view.ok||!Array.isArray(view.days)||!Array.isArray(view.winter))
          return reply(503,{message:'Die Termine konnten nicht geladen werden.'})
        return reply(200,{mode:'test',days:view.days,winter:view.winter,
          directAvailable,offers:offers.read().times})
      }
      if(req.method==='GET'&&url.pathname==='/zahlung/'&&directAvailable){
        const page=checkouts.get(url.searchParams.get('vorgang'))
        if(!page)return reply(404,{})
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
          'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"})
        return res.end(page)
      }
      if(req.method==='GET'&&url.pathname==='/einladung/'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
          'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
        return res.end(invitationPage)
      }
      if(req.method==='GET'&&!url.pathname.startsWith('/api/')){
        const response=await site.fetch(new Request(url),{})
        res.writeHead(response.status,{'Content-Type':response.headers.get('content-type')||'text/plain',
          'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"})
        return res.end(Buffer.from(await response.arrayBuffer()))
      }
      if(req.method!=='POST'||!['/api/bestellen','/api/einladung'].includes(url.pathname))return reply(404,{})
      if(req.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,{})
      let body=''
      req.setEncoding('utf8')
      for await(const part of req){
        body+=part
        if(body.length>512000)return reply(413,{message:'Die Eingabe ist zu lang.'})
      }
      let payload
      try{payload=JSON.parse(body)}catch{return reply(400,{message:failures.INVALID})}
      if(url.pathname==='/api/einladung'){
        if(!payload||Object.keys(payload).some(k=>!['ref','token','step','accepted','proof'].includes(k)))return reply(400,{})
        const {ref,step='view'}=payload
        if(!['view','setup','complete','cancel','replace'].includes(step))return reply(400,{})
        const check=['complete','cancel'].includes(step)
        const result=await service.submit(false,{...payload,step:check?'check':step,action:'customerInvitation'})
        if(!result.ok)return reply(409,{})
        if(result.view.phase==='open'&&step!=='view'||step==='replace'){
          const {job}=await service.submit(false,{action:'mandateJob',ref})
          const outcome=step==='cancel'?'cancelled':process.env.HB_DEV_MANDATE_RESULT
          const provider=simulatedProvider(job,outcome,step==='replace'?process.env.HB_DEV_REPLACEMENT_UNTIL:process.env.HB_DEV_CARD_UNTIL,
            process.env.HB_DEV_NOW?()=>Date.parse(process.env.HB_DEV_NOW):Date.now)
          const gateway=mandateGateway(service.submit,provider)
          await gateway.start(ref)
          if(check||step==='replace')return reply(200,(await gateway.reconcile(ref,'return')).view)
        }
        return reply(200,result.view)
      }
      const allowed = ['reserve','inquiry']
      // Only a local simulated checkout, never a connection to a payment provider.
      if(directAvailable)allowed.push('direct')
      if(!allowed.includes(payload?.paymentMethod)||'slot' in payload||'action' in payload)return reply(400,{message:failures.INVALID})
      const result=await service.submit(false,{action:'online',payload})
      if(result.ok&&result.receipt?.checkout===true&&result.receipt.reference&&payload.paymentMethod==='direct'){
        const {reference}=result.receipt
        const model=getCastle(payload.selection.slug).name
        const times=Object.values(payload.wish??{}).map(esc).join(' · ')
        checkouts.set(payload.key,`<!doctype html><html lang="de"><meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Lokale Testzahlung</title><main>
          <h1 id="bestaetigt" tabindex="-1" autofocus>Sofortzahlung simuliert</h1>
          <p>Kein Geld wurde eingezogen. Dies ist keine Buchungsbestätigung.</p>
          <p>${esc(model)} · ${esc(reference)}</p><p>${times}</p></main></html>`)
        return reply(200,{reference,checkout:origin+'/zahlung/?vorgang='+encodeURIComponent(payload.key)})
      }
      if(result.ok&&result.receipt?.reference)return reply(200,result.receipt)
      if(result.code==='RESELECT')return reply(409,{code:'RESELECT',message:failures.RESELECT})
      if(result.code==='KEY')return reply(409,{code:'KEY',message:failures.KEY})
      if(result.code==='CONFLICT')return reply(409,{code:'availability',message:failures.CONFLICT})
      return Object.hasOwn(failures,result.code)?reply(400,{message:failures[result.code]}):unknown()
    }catch{unknown()}
  })
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
  return server
}
