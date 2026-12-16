// The common R02 service from #59 owns every read, preview and write.
import {openDesk} from '../disposition/desk.mjs'
export async function connect(file,role){
  const rights=role==='read'?['read']:['read','plan','handover','inspect','stock']
  const now=process.env.HB_DEV_NOW?()=>Date.parse(process.env.HB_DEV_NOW):Date.now
  if(!Number.isFinite(now()))throw Error('Ungültige DEV-Zeit.')
  const desk=await openDesk(file,{actor:'dev',rights,now})
  return {
    submit(stock,input){return stock?desk.stock(input):desk.run(input)},
    close(){desk.close()}
  }
}
