import {transactionDesk} from './transaction.mjs'
import {verify22} from './upgrade22.mjs'

const allowed=new Set(['read','plan','stock','inspect','handover'])
const deny=()=>Object.assign(Error('Keine Berechtigung.'),{code:'DENIED'})

export async function openPersistent({connect,now=Date.now}) {
  const c=await connect()
  try {await verify22(c)} finally {c.destroy()}
  const desks=new Set()
  let closed=false
  function create(actor,rights) {
    if(closed || typeof actor!=='string' || !actor.trim() || !Array.isArray(rights) ||
       !rights.includes('read') || rights.some(r=>!allowed.has(r))) throw deny()
    const d=transactionDesk({actor,rights,now,persistent:true,acquire:()=>connect()})
    desks.add(d)
    return d
  }
  const customer=create('booking-worker',['read','plan'])
  return {
    desk({actor,rights}={}) {
      const d=create(actor,rights)
      return {run:input=>input?.action==='online'?Promise.resolve({ok:false,code:'DENIED',message:deny().message}):d.run(input),
        stock:d.stock,async close(){await d.close();desks.delete(d)}}
    },
    async confirmPaid(order) {
      const result=await customer.paid({ref:order.reference,id:order.payment.id})
      if(!result.ok) throw Object.assign(Error(result.message),{code:result.code})
    },
    beforeReservation:(order,wish,config)=>customer.bind({order,wish,config}),
    async releaseReservation(order) {
      const result=await customer.release({ref:order.reference})
      if(!result.ok) throw Object.assign(Error(result.message),{code:result.code})
    },
    async close(){closed=true;await Promise.all([...desks].map(d=>d.close()));desks.clear()}
  }
}
