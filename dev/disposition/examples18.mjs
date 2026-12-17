// D01 R02 · after build:booking. Use only a fresh synthetic instance.
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import assert from 'node:assert/strict'
import {openDesk} from './desk.mjs'
import {seed,received,slot} from './examples.mjs'
import {sample} from './online.mjs'

const dir=mkdtempSync(join(tmpdir(),'example18-'))
const path=join(dir,'example.db')
const options={now:()=>received}
const native=process.argv.includes('--innodb')
if(!native) seed(path,{mats:12})
const desk=native?await (await import('../innodb/desk.mjs')).openInnoDesk(options):openDesk(path,options)
async function show(request,code) {
  const response=await desk.run(request)
  console.log(JSON.stringify({request,response}))
  assert.equal(response.code,code,response.message)
  return response.order
}
try {
  const payload=await sample('P',slot)
  const first=await show({action:'online',payload})
  const {ref,version}=first
  assert.equal(first.slot,null)
  assert.equal(first.pendingPlan,true)
  await show({action:'confirm',ref,version,key:'early'},'CONFLICT')
  const plan={action:'plan',ref,version,slot,key:'plan',reason:'Termin vereinbart'}
  await show({...plan,preview:true})
  const planned=await show(plan)
  assert.equal(planned.dueAt,first.dueAt)
  await show({...plan,key:'late'},'VERSION')
  await show({action:'confirm',ref,version:planned.version,key:'yes'})
} finally {await desk.close();rmSync(dir,{recursive:true})}
