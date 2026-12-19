import {createInternal} from './internal.mjs'

const unavailable = () => Response.json({message:'Die Termine konnten nicht geladen werden.'},
  {status:503,headers:{'Cache-Control':'no-store'}})
function dates(...arrays) {
  if(!arrays.every(a=>Array.isArray(a)&&a.every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d))))
    throw Error('Termine prüfen')
  return [...new Set(arrays.flat())].sort()
}

export function createRoutes(env,adapter,website) {
  // The internal handler authenticates the session and checks CSRF first.
  const internal=createInternal(env,{...adapter,submit(warehouse,command,role){
    const run=()=>adapter.submit(warehouse,command,role)
    if(warehouse || !role.rights.includes('plan') || !website.dispatch ||
      !['confirm','move','cancel'].includes(command.action)) return run()
    return website.dispatch(env,command,run)
  }},request=>website.fetch(request,env))
  return async request=>{
    const url=new URL(request.url)
    if(url.origin!==env.PUBLIC_ORIGIN)return new Response(null,{status:403,headers:{'Cache-Control':'no-store'}})
    const result=await internal(request)
    if(result)return result
    const response=await website.fetch(request,env)
    if(url.pathname!=='/api/termine'||request.method!=='GET'||!response.ok)return response
    try {
      const calendar=await response.json()
      const availability=await adapter.availability(url.searchParams.get('burg'))
      if(!availability?.ok)return unavailable()
      const {times}=await adapter.offers.read()
      const offers={}
      for(const field of ['pickup','back','delivery','collection']){
        if(!Array.isArray(times[field])||!times[field].every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
          return unavailable()
        offers[field]=times[field]
      }
      return Response.json({days:dates(calendar.days,availability.days),winter:dates(calendar.winter,availability.winter),
        directAvailable:calendar.directAvailable===true,mode:calendar.mode,offers},{headers:{'Cache-Control':'no-store'}})
    } catch { return unavailable() }
  }
}
