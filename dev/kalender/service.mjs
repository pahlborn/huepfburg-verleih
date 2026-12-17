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
