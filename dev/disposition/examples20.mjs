// Run after build:booking. Without --run, print the request fixtures only.
import {sample} from './online.mjs'
import {slot,received,seed} from './examples.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'example20-'))
let desk
try {
  if(process.argv.includes('--run')) {
    const path=join(dir,'desk.db')
    seed(path,{mats:12})
    desk=(await import('./desk.mjs')).openDesk(path,{now:()=>received})
  }
  async function send(request,expected) {
    const response=await desk?.run(request)
    console.log(JSON.stringify({request,response,expected:expected??'OK'}))
    if(desk) assert.equal(response.code,expected,response.message)
    return response?.inquiry?.ref
  }
  const ask=async model=>send({action:'online',payload:await sample(model,slot,[],{
    surface:'hartflaeche',paymentMethod:'inquiry'})})
  const decline=await ask('M')??'REFERENCE-1'
  await send({action:'declineInquiry',ref:decline,key:'no',version:1,reason:'Standort ungeeignet',reasonCode:'site'})
  const convert={action:'convertInquiry',slot,version:1,reason:'DEV-Nachweis geprüft',
    site:'DEV-Testfläche',alternative:'fixed',verified:true}
  const free=await ask('P')??'REFERENCE-2'
  await send({...convert,ref:free,key:'yes'})
  const busy=await ask('C')??'REFERENCE-3'
  await send({action:'online',payload:await sample('C',slot,[])})
  await send({...convert,ref:busy,key:'busy'},'CONFLICT')
  await send({action:'inquiries'})
} finally {await desk?.close();rmSync(dir,{recursive:true})}
