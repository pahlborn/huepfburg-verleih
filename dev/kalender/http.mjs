// The internal page contains the current session token in its sign-out form.
// Local development views have no sign-out form and use the same JSON protocol.
const logout=document.querySelector('[data-end-session]')
const prefix='hb-disposition:'+location.host+':'
export const pendingKey=logout?prefix+logout.dataset.scope:'hb-disposition:'+location.host
if(logout){
  // A new sign-in must never inherit an unresolved command from a prior session.
  for(const key of Object.keys(sessionStorage)){
    if(key.startsWith(prefix)&&key!==pendingKey)sessionStorage.removeItem(key)
  }
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(pendingKey):null
  function clear(){
    sessionStorage.removeItem(pendingKey)
    document.documentElement.hidden=true
  }
  logout.addEventListener('submit',()=>{
    sessionStorage.removeItem(pendingKey)
    channel?.postMessage('logout')
  })
  channel?.addEventListener('message',()=>{
    clear()
    location.replace('/intern/login')
  })
  window.addEventListener('pagehide',()=>{document.documentElement.hidden=true})
  window.addEventListener('pageshow',e=>{
    if(e.persisted)location.reload()
  })
}

export async function request(url,options={}){
  const headers=new Headers(options.headers)
  if(logout&&options.method==='POST')headers.set('X-HB-CSRF',logout.elements.csrf.value)
  const response=await fetch(url,{...options,headers,cache:'no-store',redirect:'error'})
  if(logout&&response.status===401&&response.headers.get('X-HB-Session')==='expired'){
    sessionStorage.removeItem(pendingKey)
    document.documentElement.hidden=true
    location.replace('/intern/login')
    throw Error('Sitzung abgelaufen.')
  }
  return response
}
