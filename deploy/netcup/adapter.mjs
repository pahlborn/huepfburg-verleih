// Package entry. Only the authenticated HTTP boundary supplies the actor and
// rights. Never derive them from a customer request or from command fields.
import {isIP} from 'node:net'
import {bookingStore} from './runtime/deploy/netcup/storage.cjs'
import {openPersistent} from './runtime/dev/innodb/persistent.mjs'

const fail=code=>{throw Object.assign(Error(code),{code})}
const slots=['pickup','back','delivery','collection']
function validate(times) {
  return Object.fromEntries(slots.map(key=>{
    const values=times?.[key]
    if(!Array.isArray(values)||values.length>48||
      values.some(s=>typeof s!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))) fail('INVALID')
    return [key,[...new Set(values)].sort()]
  }))
}

function timesStore(bucket) {
  const key='test/regular-times'
  async function current() {
    try {
      const row=await bucket.get(key)
      if(!row) return {version:0,times:Object.fromEntries(slots.map(k=>[k,[]]))}
      const {version,times}=await row.json()
      if(!Number.isSafeInteger(version)||version<1) fail('STORAGE')
      return {version,times:validate(times),etag:row.etag}
    } catch {fail('STORAGE')}
  }
  return {
    async read(){const {version,times}=await current();return {version,times}},
    async save(input) {
      const times=validate(input?.times)
      const prior=await current()
      if(JSON.stringify(prior.times)===JSON.stringify(times)) return {version:prior.version,times}
      if(prior.version!==input.version) fail('VERSION')
      const next={version:prior.version+1,times}
      const onlyIf=new Headers(prior.etag?{'If-Match':'"'+prior.etag+'"'}:{'If-None-Match':'*'})
      const saved=await bucket.put(key,JSON.stringify(next),{onlyIf}).catch(()=>fail('UNKNOWN'))
      if(!saved) fail('VERSION')
      return next
    }
  }
}

export async function connect(pool,env) {
  const cfg=pool?.pool?.config?.connectionConfig
  if(!cfg || env?.BOOKING_LIVE || !env?.DB_HOST || isIP(env.DB_HOST) ||
    !env.DB_NAME || !env.DB_USER || !env.DB_PASSWORD ||
    cfg.host!==env.DB_HOST || cfg.database!==env.DB_NAME || cfg.user!==env.DB_USER ||
    cfg.password!==env.DB_PASSWORD || cfg.socketPath || cfg.multipleStatements ||
    cfg.ssl?.rejectUnauthorized!==true || cfg.ssl.verifyIdentity!==true) fail('STORAGE')
  const service=await openPersistent({connect:()=>pool.getConnection()}).catch(()=>fail('STORAGE'))
  const hooks=Object.freeze({confirmPaid:service.confirmPaid,beforeReservation:service.beforeReservation,releaseReservation:service.releaseReservation})
  const bucket=Object.assign(bookingStore(pool),{inventory:hooks})
  async function submit(isWarehouse,command,role) {
    if(typeof isWarehouse!=='boolean') fail('INVALID')
    let desk
    try {
      desk=service.desk(role??{})
      return await (isWarehouse?desk.stock(command):desk.run(command))
    } catch(error) {
      if(isWarehouse) throw error
      return {ok:false,code:error.code??'STORAGE',message:'Zugriff prüfen.'}
    } finally {await desk?.close()}
  }
  return {bucket,submit,offers:timesStore(bucket),close:service.close,
    hooks,
    availability:slug=>submit(false,{action:'availability',slug},{actor:'availability',rights:['read']})}
}
