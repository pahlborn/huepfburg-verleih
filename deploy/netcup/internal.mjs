import {createHash, randomBytes, timingSafeEqual} from 'node:crypto'
import {readFileSync} from 'node:fs'

const cookie = '__Host-hb-owner'
const cookieFlags = '; Path=/; Secure; HttpOnly; SameSite=Strict'
const random = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest()
const common = {
  'Cache-Control':'private, no-store', 'Pragma':'no-cache', 'X-Robots-Tag':'noindex, nofollow',
  'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'same-origin', 'X-Frame-Options':'DENY',
  'Cross-Origin-Resource-Policy':'same-origin'
}
const json = (data,status=200,headers={}) => Response.json(data,{status,headers:{...common,...headers}})
const fail = (status,code='DENIED',headers) => json({ok:false,code},status,headers)
const redirect = (location,token) => new Response(null,{status:303,headers:{...common,location,
  'Set-Cookie':cookie+'='+token+cookieFlags+(token?'':'; Max-Age=0')}})
const idle = 30*60*1000
const lifetime = 8*60*60*1000
const formType = 'application/x-www-form-urlencoded'
const restricted = new Set(['/api/dispo','/api/lager','/api/zeiten','/api/pruefen','/api/review','/api/review-tick'])
const errors = new Map(Object.entries({
  DENIED:403, FORBIDDEN:403, INVALID:400, NOT_FOUND:404, KEY:409, VERSION:409,
  CONFLICT:409, BOM:409, BUSY:503, STORAGE:503, UNKNOWN:503
}))
const messages = {
  INVALID:'Bitte prüfe deine Angaben.', CONFLICT:'Die Angaben passen nicht mehr zum aktuellen Stand.',
  VERSION:'Der Stand hat sich geändert. Lade die Daten neu.', KEY:'Dieser Vorgang enthält bereits andere Angaben.',
  DENIED:'Für diese Aktion fehlt die Berechtigung.', FORBIDDEN:'Für diese Aktion fehlt die Berechtigung.',
  NOT_FOUND:'Der Vorgang wurde nicht gefunden.', BOM:'Die Ausstattung ist noch ungeklärt.'
}
function failure(e) {
  const code=errors.has(e?.code)?e.code:'UNKNOWN'
  // Only definite rejections include a message. The stock client uses its
  // reconciliation flow for all ambiguous outcomes.
  return json({ok:false,code,message:messages[code]},errors.get(code))
}
const login = `<!doctype html><html lang="de"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Anmelden · Vermietung</title>
<style>body{background:#f1f7fb;color:#142e45;font:1rem/1.5 system-ui;margin:0}main{max-width:23rem;background:white;margin:10vh auto;padding:1.75rem;border-radius:1rem}input,button{box-sizing:border-box;font:inherit;width:100%;padding:.75rem;border:1px solid #465d70;border-radius:.5rem;margin:.5rem 0}button{background:#134a65;color:white;font-weight:bold}h1{font-size:1.55rem}small{color:#375a70}</style>
<main><small>Hüpfburg Haimhausen</small><h1>Vermieterbereich</h1>
<form action="/intern/login" method="post"><label>Zugriffsschlüssel
<input type="password" name="key" autocomplete="current-password" required></label>
<button>Anmelden</button></form><!--error--></main></html>`
function html(source,session,status=200) {
  const nonce=random()
  const policy="default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  const body=source.replaceAll('__HB_NONCE__',nonce).replaceAll('__HB_CSRF__',session?.csrf??'')
    .replaceAll('__HB_SCOPE__',session?.scope??'')
  return new Response(body,{status,headers:{...common,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':policy}})
}
function read(name) {
  const bytes=readFileSync(new URL('./internal/'+name+'.html',import.meta.url))
  if(name==='guides' && digest(bytes).toString('hex')!=='40eda0182a8e4a4b18f7c2039ee0fba0ac13641efd474987484e4c8d5c2994d5')
    throw Error('Entwurf R06 prüfen.')
  return bytes.toString('utf8')
}
function getToken(request) {
  const tokens=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookie+'='))
  return tokens.length===1 ? tokens[0].slice(cookie.length+1) : ''
}

export function createInternal(env,adapter,review) {
  const sessions=new Map()
  const expected=/^[a-f0-9]{64}$/.test(env.OWNER_KEY_SHA256||'') ? Buffer.from(env.OWNER_KEY_SHA256,'hex') : null
  const origin=env.PUBLIC_ORIGIN
  const rights=(env.OWNER_RIGHTS||'').split(',').map(r=>r.trim())
  const configured=rights.includes('read')&&rights.every(r=>['read','plan','stock','inspect','handover'].includes(r))
  const ready=configured && !!expected && /^https:\/\//.test(origin) && new URL(origin).origin===origin && !env.BOOKING_LIVE && !!adapter
  return async request=>{
    const url=new URL(request.url), path=url.pathname
    const page=path==='/intern'||path.startsWith('/intern/')||path==='/api/pruefen'
    if(!page&&!restricted.has(path))return null
    if(!ready)return fail(503,'UNAVAILABLE')
    if(path==='/api/review-tick')return fail(403)
    const post=request.method==='POST', from=request.headers.get('origin')
    if(url.origin!==origin || (post||from!==null)&&from!==origin ||
        ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')))return fail(403)
    const now=Date.now()
    for(const [id,s] of sessions)if(now-s.seen>=idle||now-s.start>=lifetime)sessions.delete(id)
    const token=getToken(request), session=sessions.get(token)
    const type=request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    if(path==='/intern/login'){
      if(request.method==='GET')return html(login)
      if(!post||type!==formType)return fail(400,'INVALID')
      const keys=new URLSearchParams(await request.text()).getAll('key')
      if(keys.length!==1||!/^[a-zA-Z0-9_-]{43}$/.test(keys[0])||!timingSafeEqual(expected,digest(keys[0])))
        return html(login.replace('<!--error-->','<p role="alert">Anmeldung fehlgeschlagen. Prüfe deinen Zugriffsschlüssel.</p>'),null,401)
      sessions.delete(token)
      if(sessions.size>=128)return fail(503,'BUSY')
      const id=random()
      sessions.set(id,{seen:now,start:now,csrf:random(),scope:random(),
        principal:{actor:'vermietung',rights:[...rights]}})
      return redirect('/intern/',id)
    }
    if(!session)return page&&request.method==='GET' ? redirect('/intern/login','') : fail(401,'DENIED',{'X-HB-Session':'expired'})
    if(path==='/intern/logout'){
      if(!post || type!==formType || new URLSearchParams(await request.text()).get('csrf')!==session.csrf)return fail(403)
      sessions.delete(token)
      return redirect('/intern/login','')
    }
    if(post&&request.headers.get('X-HB-CSRF')!==session.csrf)return fail(403)
    if(post&&type!=='application/json')return fail(415,'INVALID')
    if(!post&&request.method!=='GET')return fail(405)
    session.seen=now
    try {
      if(path==='/api/pruefen'||path==='/api/review'){
        if(!rights.includes('plan'))return fail(403)
        if(!review||post!==(path==='/api/review'))return fail(405)
        const response=await review(request)
        const headers=new Headers(response.headers)
        for(const [k,v] of Object.entries(common))headers.set(k,v)
        const body=post ? response.body : (await response.text()).replace('<head>','<head><meta name="hb-csrf" content="'+session.csrf+'">')
        return new Response(body,{headers,status:response.status})
      }
      if(page){
        if(post)return fail(405)
        if(path==='/intern/anleitungen')return html(read('guides').replace('<script>','<script nonce="__HB_NONCE__">'),session)
        if(!['/intern','/intern/','/intern/lager'].includes(path))return fail(404,'NOT_FOUND')
        const view=read(path==='/intern/lager'?'lager':'dispo')
        return html(view.replace('<!--HB_GUIDES-->','<a href="/intern/anleitungen">Anleitungen · Entwurf R06</a>'),session)
      }
      if(!post)return path==='/api/zeiten'?json(await adapter.offers.read()):fail(405)
      let input
      try { input=await request.json() } catch { return fail(400,'INVALID') }
      if(!input||Array.isArray(input)||typeof input!=='object'||
          ['actor','role','rights','user','admin','principal','__proto__','constructor'].some(k=>Object.hasOwn(input,k)))
        return fail(400,'INVALID')
      if(path==='/api/zeiten'){
        if(!rights.includes('plan'))return fail(403)
        if(Object.keys(input).some(k=>!['version','times'].includes(k)))return fail(400,'INVALID')
        return json(await adapter.offers.save(input))
      }
      if(typeof input.action!=='string'||['online','availability'].includes(input.action))return fail(400,'INVALID')
      if(path==='/api/lager'&&input.action!=='read'&&!rights.includes('stock'))return failure({code:'DENIED'})
      if(path==='/api/dispo'&&!['calendar','list','read','history','inquiry','inquiries'].includes(input.action)
          && !rights.some(right=>right!=='read'))return fail(403)
      const result=await adapter.submit(path==='/api/lager',input,structuredClone(session.principal))
      return result?.ok===false ? failure(result) : json(result)
    } catch(e) {
      return failure(e)
    }
  }
}
