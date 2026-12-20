// Composition for an isolated TEST host. Never mounted by DEV or the package.
// Configuration and capability to accept the reviewed wording belong to the host.
import {testCalendar,testMail} from './test-effects.mjs'
import {mandateGateway,mollieTest} from './test-provider.mjs'

export function testRuntime({submit,origin,calendar,mail,provider,approvedRevision}){
  function approved(){
    check(approvedRevision==='R03-ENT-05-B'&&
      [submit,calendar.request,calendar.accessToken,mail.sendBookingMail,mail.lookup,
        mail.store?.get,mail.store?.put,provider.request].every(fn=>typeof fn==='function'))
  }
  const reconcile=testCalendar({store:mail.store,...calendar})
  const deliver=testMail({...mail,origin})
  const gateway=mandateGateway(submit,mollieTest({...provider,origin}))
  const check=ok=>{if(!ok)throw Error('TEST-Abgleich offen.')}
  async function command(c){
    const r=await submit(false,c)
    check(r.ok)
    return r
  }
  async function sync(ref){
    approved()
    const job=await command({action:'deliveryJob',ref})
    await reconcile(job.calendar)
    const receipts=[]
    for(const doc of job.docs){
      const invite=doc.kind==='MAIL-03'
      if(invite&&!job.access)continue
      if(invite)check(approvedRevision==='R03-ENT-05-B')
      const options=invite?{hours:doc.hours,latestSend:doc.slot.start-doc.hours*3600000,link:origin+'/einladung/#'+
        new URLSearchParams({ref,token:job.access})}:{}
      const receipt=await deliver(doc,options)
      receipts.push(receipt)
      if(invite&&receipt.status==='accepted')check((await command({action:'deliveryAccepted',ref,
        invitationId:doc.invitationId,id:receipt.id,sentAt:receipt.sentAt,hours:receipt.hours})).accepted)
    }
    if(job.calendar.status==='booked'){
      const confirmations=receipts.filter(r=>r.id===ref+'-MAIL-04'||r.id===ref+'-MAIL-05')
      check(confirmations.length===2&&receipts.every(r=>r.status==='accepted'))
      await command({action:'deliveryConfirmed',ref,version:job.calendar.version,confirmations})
    }
    return receipts
  }
  return {
    sync,
    async begin(ref){
      approved()
      const binding=await gateway.start(ref)
      const {job}=await command({action:'mandateJob',ref})
      // Keep the correlation in a protected server session, never send the invitation token to Mollie.
      return {checkout:binding.checkout,session:{ref,setupId:job.setupId,paymentId:binding.paymentId}}
    },
    async returned(session,fragment){
      approved()
      check(session?.setupId&&new URLSearchParams(fragment.slice(1)).get('return')===session.setupId)
      await gateway.reconcile(session.ref,'return',session.paymentId)
      await sync(session.ref)
    },
    async webhook(request){
      if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))
        return new Response(null,{status:400})
      try{
        approved()
        const body=await request.text()
        check(body.length<512)
        const ref=await gateway.webhook(body)
        await sync(ref)
        return new Response(null,{status:204})
      }catch{return new Response(null,{status:503})}
    },
    async resume(ref){
      approved()
      await gateway.start(ref)
      await gateway.reconcile(ref,'background')
      return sync(ref)
    },
    async reviewDue(){approved();return gateway.reviewDue()}
  }
}
