// Regular clock times and binding pickup/return ranges are configurable. The desk remains responsible
// for availability and agreements. No orders or material in this file.
import {readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {dirname,join} from 'node:path'

const keys=['pickup','back','delivery','collection']
const fail=code=>{throw Object.assign(Error(code),{code})}
function validate(times){
  return Object.fromEntries(keys.map(k=>{
    const a=times?.[k]
    if(!Array.isArray(a)||a.length>48||a.some(t=>typeof t!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))fail('INVALID')
    return [k,[...new Set(a)].sort()]
  }))
}
function ranges(input={pickup:[],back:[]}){
  return Object.fromEntries(['pickup','back'].map(k=>{
    const a=input?.[k]
    const pattern=/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/
    if(!Array.isArray(a)||a.length>48||a.some(t=>typeof t!=='string'||!pattern.test(t)||t.slice(0,5)>=t.slice(6)))fail('INVALID')
    return [k,[...new Set(a)].sort()]
  }))
}
export function regularTimes(db){
  const file=process.env.HB_DEV_OFFERS||(db==='innodb'?
    join(dirname(process.env.HB_DEV_SOCKET),'angebote.json'):db+'.angebote.json')
  function read(){
    try{
      const {version,times,windows}=JSON.parse(readFileSync(file,'utf8'))
      return {version,times:validate(times),windows:ranges(windows)}
    }catch(e){
      if(e.code!=='ENOENT')throw e
      return {version:0,windows:ranges(),times:Object.fromEntries(keys.map(k=>[k,[]]))}
    }
  }
  const lock=file+'.lock'
  function acquire(){
    try{writeFileSync(lock,'',{flag:'wx',mode:0o600})}catch{fail('BUSY')}
  }
  async function withLock(fn){
    acquire()
    try{return await fn(read())}finally{unlinkSync(lock)}
  }
  function save(input){
    const times=validate(input.times)
    acquire()
    try{
      const current=read()
      const windows=ranges(input.windows??current.windows)
      if(JSON.stringify(current.times)===JSON.stringify(times)&&JSON.stringify(current.windows)===JSON.stringify(windows))return current
      if(input.version!==current.version)fail('VERSION')
      const tmp=file+'.'+randomUUID()
      const next={version:current.version+1,times,windows}
      writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600,flush:true})
      renameSync(tmp,file)
      return next
    }finally{unlinkSync(lock)}
  }
  return {read,save,withLock}
}
