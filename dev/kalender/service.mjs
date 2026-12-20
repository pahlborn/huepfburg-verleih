// The common R02 service from #59 owns every read, preview and write.
import {openDesk} from '../disposition/desk.mjs'
export async function connect(file,role){
  const rights=role==='read'?['read']:['read','plan','handover','inspect','stock']
  const now=process.env.HB_DEV_NOW?()=>Date.parse(process.env.HB_DEV_NOW):Date.now
  if(!Number.isFinite(now()))throw Error('Ungültige DEV-Zeit.')
  const options={actor:'dev',rights,now}
  const desk=file==='innodb'
    ?await (await import('../innodb/desk.mjs')).openInnoDesk(options)
    :await openDesk(file,options)
  return {
    submit(stock,input){return stock?desk.stock(input):desk.run(input)},
    close(){return desk.close()}
  }
}

// Explicit entry point for a separately configured, isolated candidate.
// The existing loopback hosts never select this path. The caller must mount
// handle on the protected origin and keep owner and jobs server-side.
export async function connectTestCandidate(file,config){
  // The local InnoDB adapter is tied to the disposable DEV database.
  if(file==='innodb'||process.env.HB_DEV_NOW||process.env.HB_DEV_OFFERS)
    throw Error('Getrennte Datenbank und Konfiguration erforderlich.')
  const {testHost}=await import('./test-host.mjs')
  const {regularTimes}=await import('./offers.mjs')
  let service
  const host=testHost({...config,offers:regularTimes(file),
    submit:(stock,input)=>service.submit(stock,input)})
  service=await connect(file,'owner')
  return Object.freeze({...host,close:service.close})
}
