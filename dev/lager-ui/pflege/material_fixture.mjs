// Isolated synthetic service state for the browser test.
import {writeFileSync} from 'node:fs'
import {seed,slot} from '../../disposition/examples.mjs'
import {openDesk} from '../../disposition/desk.mjs'
const [db,output]=process.argv.slice(2)
seed(db)
const desk=openDesk(db,{now:()=>slot.start,actor:'Testperson'})
const ref='MS2-UI-DEV'
const call=async command=>{const r=await desk.run(command);if(!r.ok)throw Error(JSON.stringify(r));return r.order}
let order=await call({action:'reserve',ref,key:'reserve',model:'M',slot,kit:true,surface:'rasen',reason:'Synthetischer UI-Test'})
order=await call({action:'confirm',ref,key:'confirm',version:order.version})
for(const line of order.lines) order=await call({action:'pack',ref,key:'pack-'+line.part,version:order.version,positionIds:[line.positionId]})
order=await call({action:'finishPack',ref,key:'finish',version:order.version})
order=await call({action:'issue',ref,key:'issue',version:order.version,positionIds:order.lines.map(x=>x.positionId)})
const data=await desk.stock({action:'read',scenario:{from:slot.pack,to:slot.ready}})
writeFileSync(output,JSON.stringify(data))
await desk.close()
