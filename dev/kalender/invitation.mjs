// Isolated customer origin. The bearer never enters a URL request or the page history.
function invitation(){
  const params=new URLSearchParams(location.hash.slice(1))
  const auth={ref:params.get('ref'),token:params.get('token')}
  history.replaceState(null,'',location.pathname)
  const main=document.querySelector('main')
  function line(tag,content){
    const node=document.createElement(tag)
    node.textContent=content
    main.append(node)
    return node
  }
  const euro=n=>(n/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
  async function load(){
    const reply=await fetch('/api/einladung',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(auth)})
    if(!reply.ok)throw Error()
    const v=await reply.json()
    main.replaceChildren()
    line('small','Hüpfburg Haimhausen · DEV · Kein Versand oder Einzug')
    line('h1','Ihre Einladung für Mini-Zirkus')
    line('p',v.ref)
    line('h2',v.date.split('-').reverse().join('.'))
    const range=(w,t)=>w+' Uhr'+(t?' · vereinbart um '+t+' Uhr':'')
    line('p','Selbstabholung · '+range(v.pickup,v.start))
    if(v.party)line('p','Beginn der Feier · '+v.party+' Uhr')
    line('p','Rückgabe am Lager · '+range(v.back,v.end))
    line('strong','Miete · '+euro(v.amountCents)+' · Kaution separat · '+euro(v.depositCents))
    line('p','Einladung gültig bis '+new Date(v.expiresAt).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'})+' Uhr (Berlin).')
    line('p','Ihre Reservierung ist noch keine verbindliche Buchung.')
  }
  load().catch(()=>{main.textContent='Einladung ungültig, abgelaufen oder derzeit nicht verfügbar. Bitte kontaktieren Sie den Verleih.'})
}
export const invitationPage=`<!doctype html><html lang="de"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Ihre Einladung · DEV</title>
<style>body{background:#eff6f4;color:#163737;font:1rem/1.5 system-ui}main{max-width:38rem;margin:4vh auto;background:white;padding:clamp(1rem,4vw,3rem);border-radius:1rem;overflow-wrap:anywhere}h1{font-size:1.55rem}h2{font-size:1.2rem}strong{color:#00665d}</style>
<main aria-live="polite">Einladung wird geprüft …</main><script>(${invitation.toString()})()</script></html>`
