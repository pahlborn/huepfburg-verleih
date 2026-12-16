import {existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {openJournal} from '../lager-journal/journal.mjs'
import {execute} from '../lager-journal/service.mjs'
import {openDispatch} from '../disposition/service.mjs'

// Until #55 is integrated the same host also supports the original local API.
function original(file,options){
  const dispatch=openDispatch(file,options)
  const db=new DatabaseSync(file,{readOnly:true})
  return {
    run({preview,...c}){
      const base={ok:true,revision:'R01',now:options.now(),rights:options.rights}
      if(c.action==='calendar')return {...base,
        orders:dispatch.run({action:'list'}).filter(o=>o.slot.pack<c.to&&o.slot.ready>c.from),
        blocks:db.prepare('SELECT body FROM dis_blocks').all().map(row=>JSON.parse(row.body))
          .filter(b=>b.from<c.to&&b.to>c.from)}
      const field=c.action==='history'?'history':['block','unblock'].includes(c.action)?'block':'order'
      return {...base,[field]:preview?dispatch.preview(c):dispatch.run(c)}
    },
    close(){dispatch.close();db.close()}
  }
}
export async function connect(file,role){
  const rights=role==='read'?['read']:['read','plan','handover','inspect','stock']
  const now=process.env.HB_DEV_NOW?()=>Date.parse(process.env.HB_DEV_NOW):Date.now
  if(!Number.isFinite(now()))throw Error('Ungültige DEV-Zeit.')
  const source=new URL('../disposition/desk.mjs',import.meta.url)
  const open=existsSync(source)?(await import(source)).openDesk:original
  const desk=await open(file,{actor:'dev',rights,now})
  const journal=desk.stock?null:openJournal(file,{local:role==='read'?[]:['catalog','stock','inspection']})
  let queue=Promise.resolve()
  return {
    submit(stock,input){
      const run=queue.then(()=>stock?(desk.stock?desk.stock(input):execute(journal,input)):desk.run(input))
      queue=run.catch(()=>{})
      return run
    },
    close(){desk.close();journal?.close()}
  }
}
