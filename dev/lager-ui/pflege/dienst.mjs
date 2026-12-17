import {request} from '../../kalender/http.mjs'
import {rowsOf} from './model.mjs'
// D01 R02. Only a complete, confirmed server snapshot may replace the view.
const statuses={read:['read'],preview:['preview'],write:['saved','duplicate']}
export class Rejected extends Error {}
export async function exchange(payload){
  const res=await request('/api/lager',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(12000)})
  const data=await res.json()
  if(data?.ok===false && typeof data.message==='string') throw new Rejected(data.message)
  if(!res.ok||data?.ok!==true||data.revision!=='R02'||!statuses[payload.action]?.includes(data.status)
    ||!Array.isArray(data.catalog?.articles)||!Array.isArray(data.preview?.rows)
    ||!data.scenario?.stock||!data.summary||!Array.isArray(data.movements)||!Array.isArray(data.inspections)
    ||!Array.isArray(data.locations)) throw Error('Unvollständige Rückmeldung.')
  rowsOf(data)
  return data
}
