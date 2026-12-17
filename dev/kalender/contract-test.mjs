// Run from the project root on the common checkout, with ESBUILD configured.
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {seed,received} from '../disposition/examples.mjs'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'desk-http-'))
const path=join(dir,'journal.db')
seed(path)
const pairs=execFileSync(process.execPath,['dev/disposition/examples-r02.mjs'],{encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
const child=spawn(process.execPath,['dev/kalender/server.mjs',path,'0'],{
  stdio:['ignore','pipe','inherit'],env:{...process.env,LAGER_ROLE:'owner',HB_DEV_NOW:new Date(received).toISOString()}})
try{
  const [line]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Start fehlgeschlagen')})])
  const url=line.toString().trim()+'/api/dispo'
  for(const {request,response} of pairs){
    const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)})
    const data=await res.json()
    assert.deepEqual(data,response)
    console.log(request.action,data.code??'OK')
  }
  console.log(pairs.length,'HTTP comparisons passed')
}finally{
  if(child.exitCode===null){child.kill();await once(child,'exit')}
  rmSync(dir,{recursive:true})
}
