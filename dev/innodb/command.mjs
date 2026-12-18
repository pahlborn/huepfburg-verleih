// Existing journal and allocation rules make synchronous decisions between SQL
// statements. Only this disposable command thread waits. The host owns the
// asynchronous connection, transaction and commit decision.
import {parentPort,receiveMessageOnPort,workerData} from 'node:worker_threads'
import {openDesk} from '../disposition/desk.mjs'

const {at,actor,rights,input,method,signal}=workerData
let outcome
function sql(statement,args=[]) {
  Atomics.store(signal,0,0)
  parentPort.postMessage({statement,args})
  // A fast reply can be observed before its notify runs. That late notify
  // may then wake the next wait. Only the stored flag announces a reply.
  const deadline=performance.now()+60000
  while(!Atomics.load(signal,0)){
    const remaining=deadline-performance.now()
    if(remaining<=0) throw Error('Speicherantwort fehlt.')
    Atomics.wait(signal,0,0,remaining)
  }
  const {message}=receiveMessageOnPort(parentPort)
  if(message.error) throw Object.assign(Error(message.error.message),{code:message.error.code})
  return message.rows
}

const db={
  dialect:'innodb', persistent:workerData.persistent, isTransaction:false,
  exec(command) {
    // The host acquired the transaction lock before starting this thread.
    if(command==='BEGIN IMMEDIATE') {
      if(this.isTransaction || outcome) throw Error('Unerwarteter Transaktionsbeginn.')
      this.isTransaction=true
    } else if(command==='COMMIT'||command==='ROLLBACK') {
      if(!this.isTransaction) throw Error('Transaktion fehlt.')
      this.isTransaction=false
      outcome=command
    } else for(const part of command.split('; ')) {
      if(!/^(SAVEPOINT|ROLLBACK TO|RELEASE) (journal_batch|dispatch_change)$/.test(part))
        throw Error('Unbekannter Sicherungspunkt.')
      sql(part.replace(/^RELEASE /,'RELEASE SAVEPOINT '))
    }
  },
  prepare(statement) {
    return {get:(...args)=>sql(statement,args)[0],all:(...args)=>sql(statement,args),
      run:(...args)=>sql(statement,args)}
  },
  // Direct mysql2 contract of deploy/netcup/storage.cjs, including CAS.
  async execute(statement,args) {return [sql(statement,args)]}
}

try {
  const desk=openDesk(db,{actor,rights,now:()=>at})
  const result=await desk[method](input)
  parentPort.postMessage({outcome,result})
} catch(e) {
  parentPort.postMessage({error:{code:e.code??'INVALID',message:e.message}})
}
