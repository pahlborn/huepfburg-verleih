// Populate a historical state only with the separately built predecessor.
// There is no flag or alternate entry in the application.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
export async function legacySite(){
  if(!process.env.HB_LEGACY_PACKAGE) throw Error('HB_LEGACY_PACKAGE muss auf das lokale Vorgängerpaket zeigen.')
  return (await import(pathToFileURL(resolve(process.env.HB_LEGACY_PACKAGE,'booking-site.mjs')))).default
}

export async function legacyModule(name) {
  if(!process.env.HB_LEGACY_SOURCE) throw Error('HB_LEGACY_SOURCE muss auf den gebauten Vorgänger zeigen.')
  return import(pathToFileURL(resolve(process.env.HB_LEGACY_SOURCE,'dev',name+'.mjs')))
}

import {DatabaseSync} from 'node:sqlite'
import {convertLocal} from '../dev/innodb/legacy-lag.mjs'
import {openDesk} from '../dev/disposition/desk.mjs'

// Explicit mapping for these synthetic fixtures only. The previous binary
// must never write into the new database.
export function exampleMapping(events) {
  return events.map(r=>JSON.parse(r.body)).filter(e=>e.kind==='article').map(({articleId:article})=>({
    article,role:article,equipment:article==='bag'?['M','P','C'].map(m=>({part:'bag-'+m,slots:[m+'-bag']})):
      article==='fan'?[{part:'fan-1',slots:['P-fan','C-fan']},{part:'fan-2',slots:['M-fan','P-spare','C-spare']}]:[]}))
}

export async function legacyOrder(path,cmd,mats=6) {
  const prior=path+'.v1'
  const {seed,received}=await legacyModule('disposition/examples')
  seed(prior,{mats})
  const old=(await legacyModule('disposition/desk')).openDesk(prior,{now:()=>received})
  const result=await old.run(cmd)
  old.close()
  if(!result.ok) throw Error(result.message)
  await openDesk(path).close()
  const src=new DatabaseSync(prior,{readOnly:true}),dest=new DatabaseSync(path)
  try {convertLocal(src,dest,exampleMapping(src.prepare('SELECT * FROM events').all()))}
  finally {src.close();dest.close()}
  return result.order
}
