// Test-mode first payments only. No recurring payment or charge endpoint.
// The loopback server always supplies a local transport. No runtime credentials.
const requireValue=ok=>{if(!ok)throw Error('Anbieterzuordnung ungeklärt.')}
const id=(value,prefix)=>typeof value==='string'&&value.startsWith(prefix)&&/^[A-Za-z0-9]+$/.test(value.slice(prefix.length))
const amount={currency:'EUR',value:'0.00'}
const metadata=j=>({reference:j.ref,invitationId:j.invitationId,setupId:j.setupId})
function matchPayment(j,p,customerId){
  requireValue(id(p.id,'tr_')&&p.mode==='test'&&p.customerId===customerId&&
    p.sequenceType==='first'&&p.method==='creditcard'&&p.amount?.currency===amount.currency&&
    p.amount.value===amount.value&&Object.entries(metadata(j)).every(([k,v])=>p.metadata?.[k]===v))
}

export function mollieTest({key,origin,request,now=Date.now}){
  requireValue(/^test_[A-Za-z0-9]+$/.test(key)&&typeof request==='function'&&
    new URL(origin).protocol==='https:'&&new URL(origin).origin===origin)
  async function api(path,body,retryKey){
    const headers={Authorization:'Bearer '+key,Accept:'application/json'}
    if(body)Object.assign(headers,{'Content-Type':'application/json','Idempotency-Key':retryKey})
    const response=await request('https://api.mollie.com/v2/'+path,{
      method:body?'POST':'GET',headers,body:body&&JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)})
    requireValue(response.ok)
    return response.json()
  }
  return {
    async start(j){
      requireValue(j.setupId&&Number.isSafeInteger(j.startedAt)&&now()>=j.startedAt&&
        now()<Math.min(j.expiresAt,j.startedAt+59*60000))
      const customer=await api('customers',{name:'TEST '+j.ref,metadata:metadata(j)},'customer-'+j.setupId)
      requireValue(id(customer.id,'cst_')&&customer.mode==='test'&&customer.metadata?.setupId===j.setupId)
      requireValue(now()<Math.min(j.expiresAt,j.startedAt+59*60000))
      const payment=await api('payments',{amount,customerId:customer.id,method:'creditcard',
        sequenceType:'first',description:'TEST · Karteneinrichtung '+j.ref,metadata:metadata(j),
        redirectUrl:origin+'/einladung/#return='+encodeURIComponent(j.setupId),webhookUrl:origin+'/api/mandat/webhook'},'first-'+j.setupId)
      matchPayment(j,payment,customer.id)
      const checkout=new URL(payment._links.checkout.href)
      requireValue(checkout.protocol==='https:'&&['www.mollie.com','checkout.mollie.com'].includes(checkout.hostname)&&!checkout.port&&!checkout.username&&!checkout.password)
      return {customerId:customer.id,paymentId:payment.id,checkout:checkout.href}
    },
    async status(j){
      const {customerId,paymentId}=j.binding
      requireValue(id(customerId,'cst_')&&id(paymentId,'tr_'))
      const p=await api('payments/'+paymentId)
      matchPayment(j,p,customerId)
      requireValue(p.id===paymentId)
      const result={customerId,paymentId}
      if(['canceled','failed','expired'].includes(p.status)&&!p.mandateId)
        return {...result,status:p.status==='canceled'?'cancelled':'invalid'}
      if(p.status!=='paid')return {...result,status:'open'}
      requireValue(id(p.mandateId,'mdt_'))
      const m=await api('customers/'+customerId+'/mandates/'+p.mandateId)
      requireValue(m.id===p.mandateId&&m.mode==='test'&&m.method==='creditcard'&&
        (!m.customerId||m.customerId===customerId))
      return {...result,mandateId:m.id,until:m.details?.cardExpiryDate,
        status:m.status==='valid'?'valid':m.status==='invalid'?'invalid':'open'}
    }
  }
}

// Persist setup before any POST. A lost response reuses the same key during
// the provider's idempotency window. Reconcile only the payment bound by start.
export function mandateGateway(submit,provider){
  async function command(c){
    const r=await submit(false,c)
    requireValue(r.ok)
    return r
  }
  return {
    async start(ref){
      const {job}=await command({action:'mandateJob',ref})
      if(job.binding)return job.binding
      const binding=await provider.start(job)
      await command({action:'bindSetup',ref,setupId:job.setupId,binding})
      return binding
    },
    async reviewDue(){
      const visited=[]
      for(;;){
        // Lease one setup immediately before its two provider reads.
        const {jobs:[job]}=await command({action:'claimReviews',visited})
        if(!job)return visited.length
        visited.push(job.ref)
        let result
        try{result=await provider.status(job)}catch{result=null}
        await command({action:'reviewResult',claim:job.claim,ref:job.ref,setupId:job.setupId,provider:result})
      }
    },
    async webhook(body){
      const ids=new URLSearchParams(body).getAll('id')
      requireValue(ids.length===1&&id(ids[0],'tr_'))
      const {ref}=await command({action:'paymentOwner',paymentId:ids[0]})
      await this.reconcile(ref,'webhook',ids[0])
      return ref
    },
    async reconcile(ref,trigger,paymentId){
      requireValue(['return','webhook','background'].includes(trigger))
      const {job}=await command({action:'mandateJob',ref})
      requireValue(job.binding&&(trigger!=='webhook'||!!paymentId)&&(!paymentId||job.binding.paymentId===paymentId))
      const result=await provider.status(job)
      return command({action:'localMandateResult',step:'complete',trigger,ref,
        invitationId:job.invitationId,setupId:job.setupId,provider:result})
    }
  }
}

// The same HTTP contract is used in the isolated browser harness. IDs are
// deterministic per setup so restarting the process does not start a new one.
export function simulatedProvider(job,outcome,until,now){
  const suffix=job.setupId.replaceAll('-','')
  const customerId='cst_'+suffix,paymentId='tr_'+suffix,mandateId='mdt_'+suffix
  return mollieTest({key:'test_fixture',origin:'https://dev.invalid',now,request:async(url,init)=>{
    const path=new URL(url).pathname
    const base={mode:'test',metadata:metadata(job)}
    if(path==='/v2/customers')return Response.json({...base,id:customerId})
    if(path==='/v2/payments'||path==='/v2/payments/'+paymentId){
      const paid=['valid','invalid'].includes(outcome)
      return Response.json({...base,id:paymentId,customerId,amount,method:'creditcard',sequenceType:'first',
        status:paid?'paid':outcome==='cancelled'?'canceled':'open',mandateId:paid?mandateId:null,
        _links:{checkout:{href:'https://www.mollie.com/checkout/'+paymentId}}})
    }
    requireValue(path==='/v2/customers/'+customerId+'/mandates/'+mandateId&&init.method==='GET')
    return Response.json({...base,id:mandateId,customerId,method:'creditcard',status:outcome,details:{cardExpiryDate:until}})
  }})
}
