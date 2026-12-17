// One application command, one private InnoDB connection. All effects, including
// the Netcup storage contract, remain inside the same transaction.
import {Worker} from 'node:worker_threads'
import {connection,readConnection} from './local.mjs'
import {execute} from './statements.mjs'

const failure=(code,message)=>Object.assign(Error(message),{code})
function storageFailure(error) {
  if([1205,1213].includes(error.errno)) return failure('BUSY','Speicher belegt. Denselben Vorgang erneut versuchen.')
  if(error.code==='CONFLICT') return error
  return failure('STORAGE','Lokalen Speicher prüfen.')
}

async function command(c,options) {
  const signal=new Int32Array(new SharedArrayBuffer(4))
  const worker=new Worker(new URL('./command.mjs',import.meta.url),{
    workerData:{...options,signal},execArgv:[]})
  try {
    return await new Promise((resolve,reject)=>{
      worker.once('error',reject)
      worker.once('exit',()=>reject(failure('STORAGE','Verarbeitung unterbrochen.')))
      worker.on('message',async message=>{
        if(message.error) return reject(failure(message.error.code,message.error.message))
        if(!message.statement) return resolve(message)
        try {
          const rows=await execute(c,message.statement,message.args)
          worker.postMessage({rows})
        } catch(e) {
          // A failed insert-if-absent is the existing CAS contract. In
          // particular, never continue after a transaction-level deadlock.
          if(e.code!=='ER_DUP_ENTRY' || !message.statement.startsWith('INSERT INTO booking_objects ('))
            return reject(storageFailure(e))
          worker.postMessage({error:{code:e.code,message:'Vorhandener Schlüssel.'}})
        }
        Atomics.store(signal,0,1)
        Atomics.notify(signal,0)
      })
    })
  } finally {await worker.terminate()}
}

export async function openInnoDesk({socket=process.env.HB_DEV_SOCKET,actor='dev',
    rights=['read','plan','handover','inspect','stock'],now=Date.now,lockTimeout=3}={}) {
  if(!Number.isInteger(lockTimeout)||lockTimeout<1||lockTimeout>30) throw Error('Sperrfrist prüfen.')
  rights=[...rights]
  let closed=false
  const active=new Set()
  async function transact(method,input) {
    if(closed) throw failure('STORAGE','Dienst geschlossen.')
    // A write preview can still execute SQL mutations before rollback.
    const readOnly=method==='stock' ? input?.action==='read' :
      ['read','history','list','calendar','availability','inquiry','inquiries'].includes(input?.action)
    const c=await (readOnly ? readConnection(socket) : connection(socket))
    let committing=false
    try {
      await c.query('SET SESSION innodb_lock_wait_timeout = ?',[lockTimeout])
      await c.beginTransaction()
      // A single gate covers all cross-model components and empty intervals.
      // No stock or key reads before the gate. Short, serializable DEV writes.
      const [gate]=await c.query('SELECT version FROM hb_gate WHERE id=1 FOR UPDATE')
      if(gate[0]?.version!==1) throw failure('STORAGE','Schema prüfen.')
      const {result,outcome}=await command(c,{method,input,actor,rights,at:now()})
      if(outcome==='COMMIT' && result?.ok && !(method==='stock' ? input.action==='preview' : input.preview)) {
        committing=true
        await c.commit()
      } else {
        await c.rollback()
        if(result?.ok && outcome!=='ROLLBACK' && outcome!=='COMMIT') throw failure('STORAGE','Abschluss fehlt.')
      }
      return result
    } catch(e) {
      await c.rollback().catch(()=>{})
      if(committing) throw failure('UNKNOWN','Speicherstand ungewiss. Mit demselben Schlüssel abgleichen.')
      throw e
    } finally {c.destroy()}
  }
  async function submit(method,input) {
    const snapshot=structuredClone(input)
    const job=transact(method,snapshot)
    active.add(job)
    try {return await job}
    catch(e) {
      const known=['DENIED','FORBIDDEN','KEY','VERSION','NOT_FOUND','INVALID','CONFLICT','BOM','BUSY','UNKNOWN','STORAGE']
      const err=known.includes(e.code)?e:storageFailure(e)
      if(method==='stock') throw err
      return {ok:false,revision:'R02',code:err.code,message:err.message,
        ...(['UNKNOWN','STORAGE'].includes(err.code) && typeof snapshot?.ref==='string' && {ref:snapshot.ref})}
    } finally {active.delete(job)}
  }
  return {run:input=>submit('run',input),stock:input=>submit('stock',input),
    async close(){closed=true;await Promise.allSettled([...active])}}
}
