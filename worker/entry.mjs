export default {
  dispatch(env,command,run){return require('booking').dispatch(env,command,run)},
  async fetch(request,env){
    const path=new URL(request.url).pathname
    if(path.startsWith('/api/')){
      try{return await require('booking').api(request,env,terms)}
      catch{return Response.json({message:'Der Server konnte den Vorgang nicht abschließen. Bitte mit denselben Angaben erneut versuchen.'},{status:503,headers:{'Cache-Control':'no-store'}})}
    }
    const asset=assets[path]||assets[path.replace(/\/?$/,'/index.html')]
    if(!asset)return new Response('Seite nicht gefunden',{status:404})
    const [id,type]=asset
    const bytes=Uint8Array.from(atob(blobs[id]),c=>c.charCodeAt(0))
    return new Response(request.method==='HEAD'?null:new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':type,'X-Robots-Tag':'noindex','Cache-Control':path.startsWith('/_next/static/')?'public,max-age=31536000,immutable':'no-cache'}})
  }
}
