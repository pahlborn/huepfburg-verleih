// Inactive by default. A separate TEST composition root must supply an isolated
// desk, trusted offers, a protected session store and approved transports.
// No environment switches, local simulator fallback or network listener.
import {testRuntime} from '../disposition/test-runtime.mjs'
import {defaultHours,deadline} from '../disposition/test-effects.mjs'
import {testInvitationPage} from './invitation.mjs'

const requireTest=ok=>{if(!ok)throw Error('TEST-Zuordnung oder Freigabe prüfen.')}
export function testHost(config){
  const {mode,origin,approvedOrigin,approvedRevision,submit,calendar,provider,mail,
    sessions,offers,hours=defaultHours,approvedMailboxes}=config
  requireTest(mode==='test'&&origin===approvedOrigin&&approvedRevision==='R03-ENT-05-B'&&
    !config.live&&!process.env.BOOKING_LIVE&&
    ['customer','operator'].every(role=>mail?.mailboxes?.[role]&&mail.mailboxes[role]===approvedMailboxes?.[role])&&
    [submit,offers?.withLock,sessions?.save,sessions?.load,calendar?.accessToken,calendar?.request,
      provider?.request,mail?.store?.get,mail?.store?.put,mail?.sendBookingMail,mail?.lookup]
      .every(fn=>typeof fn==='function'))
  deadline(0,hours)
  const runtime=testRuntime(config)
  const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
  const json=(data,status=200)=>Response.json(data,{headers,status})
  async function command(c){
    const r=await submit(false,c)
    requireTest(r.ok)
    return r
  }
  // Trusted owner boundary only. Never dispatch arbitrary customer actions.
  async function owner(input){
    if(['calendar','list','pack','finishPack','issue','return','check','release'].includes(input.action)||
        input.action==='read'&&!input.view)return command(input)
    requireTest(input.action==='releaseReservation'||input.action==='reject'||
      input.action==='read'&&input.view==='reservation')
    const result=await offers.withLock(({windows,times,version})=>command({...input,
      offer:{windows,times,version,hours,enabled:true,sendResult:'deferred'}}))
    if(result.reservation?.editor)delete result.reservation.editor.access
    if(!input.preview&&input.action!=='read')await runtime.sync(input.ref)
    return result
  }
  async function handle(request){
    try{
      const url=new URL(request.url)
      if(url.origin!==origin)return json({},404)
      if(url.pathname==='/api/termine'&&request.method==='GET'){
        const {days,winter}=await command({action:'availability',slug:url.searchParams.get('burg')})
        const times=await offers.withLock(({times})=>times)
        return json({mode:'test',days,winter,directAvailable:false,offers:times})
      }
      if(url.search)return json({},404)
      if(url.pathname==='/api/mandat/webhook')return runtime.webhook(request)
      if(url.pathname==='/einladung/'&&request.method==='GET'){
        return new Response(testInvitationPage,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
          'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})
      }
      if(request.method!=='POST'||request.headers.get('Origin')!==origin||
        request.headers.get('content-type')?.split(';')[0]!=='application/json')return json({},403)
      const body=await request.text()
      if(body.length>512000)return json({},413)
      const payload=JSON.parse(body)
      if(url.pathname==='/api/bestellen'){
        requireTest(payload.paymentMethod==='reserve'&&!('action' in payload)&&!('slot' in payload))
        const {receipt}=await command({action:'online',payload})
        if(!receipt.inquiry)await runtime.sync(receipt.reference)
        return json(receipt)
      }
      if(url.pathname==='/api/mandat/return'){
        const session=await sessions.load(request)
        requireTest(session?.token&&typeof payload.fragment==='string')
        await runtime.returned(session,payload.fragment)
        const {view}=await command({action:'customerInvitation',ref:session.ref,token:session.token})
        return json(view)
      }
      if(url.pathname!=='/api/einladung')return json({},404)
      requireTest(Object.keys(payload).every(k=>['step','ref','token','proof','accepted'].includes(k)))
      const {step='view',ref,token}=payload
      requireTest(['view','setup','replace'].includes(step))
      const {view}=await command({...payload,action:'customerInvitation',step})
      if(step==='view'||step==='setup'&&view.phase!=='open')return json(view)
      const {checkout,session}=await runtime.begin(ref)
      const response=json({checkout})
      // Server-side binding. Only the opaque session cookie goes to the browser.
      await sessions.save(request,response,{...session,token})
      return response
    }catch{return json({},409)}
  }
  return Object.freeze({handle,owner,sync:runtime.sync,resume:runtime.resume,reviewDue:runtime.reviewDue})
}
