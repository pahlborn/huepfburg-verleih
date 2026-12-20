import assert from 'node:assert/strict'

// Use the same pack and close commands as the operator before testing downstream actions.
export async function packOrder(run,ref) {
  async function send(c) {
    const reply=await run({...c,ref})
    assert.equal(reply.ok,true,c.action+' '+(reply.message??''))
    return reply.order
  }
  let order=await send({action:'read'})
  const positionIds=order.lines.map(l=>l.positionId)
  for(const id of positionIds)order=await send({action:'pack',positionIds:[id],key:'pack-'+order.version,version:order.version})
  order=await send({action:'finishPack',key:'finish',version:order.version})
  assert.ok(order.packComplete)
  return {version:order.version,positionIds}
}
