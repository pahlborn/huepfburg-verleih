// Run with Node 24/26. Real disposable journal, no network or persistent seed.
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {seed,slot,received} from './examples.mjs'
import {openDesk} from './desk.mjs'

const dir=mkdtempSync(join(tmpdir(),'d01-'))
const path=join(dir,'desk.sqlite')
seed(path)
const desk=openDesk(path,{now:()=>received})
const ref='D3'
async function example(request,code) {
  const response=await desk.run(request)
  assert.equal(response.code,code,response.message)
  console.log(JSON.stringify({request,response}))
  return response
}
try {
  const reserve={action:'reserve',ref,model:'P',slot,key:'call'}
  await example({...reserve,preview:true})
  const range={action:'calendar',from:slot.pack,to:slot.ready}
  assert.equal((await example(range)).orders.length,0)
  await example(reserve)
  const edit={action:'edit',ref,key:'add',version:1,mats:4,kit:true,reason:'Vier verfügbar'}
  const {order}=await example(edit)
  assert.deepEqual([order.mat.need,order.mat.held,order.mat.missing],[6,4,2])
  assert.deepEqual((await example(edit)).order,order)
  await example({...edit,key:'late'},'VERSION')
  await example({action:'confirm',ref,key:'early',version:2},'CONFLICT')
  await example({action:'own',ref,key:'own',version:2,qty:2,site:'Festwiese'})
  await example({action:'verify',ref,key:'proof',version:3,site:'Festwiese',model:'P',reason:'Geprüft'})
  await example({action:'confirm',ref,key:'finish',version:4})
  await example({action:'block',ref:'B1',key:'stop',type:'handover',from:slot.start,to:slot.party,reason:'Pause'})
  assert.equal((await example(range)).orders[0].conflict,true)
  await example({action:'unblock',ref:'B1',key:'resume',blockKey:'stop',reason:'Ende'})
  await example({action:'read',ref})
} finally {desk.close();rmSync(dir,{recursive:true})}
