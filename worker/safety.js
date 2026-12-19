// The submission is immutable. A changed cart needs its own reference and hold.
const required=({v,s})=>v.surface==='hartflaeche' && !s.extras.includes('safety-set-2')
async function hash(text) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
async function inspect(order) {
  const {reference,s,v,price,digest,review:r}=order
  const current=await hash(JSON.stringify([{...s,...order.submittedDates},v,price.totalCents]))
  const selection=await hash(JSON.stringify([reference,current,price]))
  const proof=r.safety
  const intact=current===digest
  const confirmed=intact && proof?.selection===selection && proof.confirmed===true &&
    r.history.some(h=>h.action==='approve' && h.selection===selection &&
      h.actor===proof.actor && h.at===proof.at && Number.isSafeInteger(h.at) && !!h.actor)
  return {selection,required:required(order),intact,confirmed,
    ...(confirmed?{actor:proof.actor,at:proof.at}:{})}
}
async function valid(order) {
  const state=await inspect(order)
  return state.intact && (!state.required || state.confirmed) &&
    (!order.review.approvedSelection || order.review.approvedSelection===state.selection)
}
module.exports={hash,required,inspect,valid}
