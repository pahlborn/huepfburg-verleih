// Isolated customer origin. The bearer never enters a URL request or the page history.
function invitation(testHost=false){
  const fragment=location.hash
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
  async function send(input={}){
    const reply=await fetch('/api/einladung',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...auth,...input})})
    if(!reply.ok)throw Error()
    return reply.json()
  }
  async function load(){
    let v
    if(testHost&&params.has('return')){
      const reply=await fetch('/api/mandat/return',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({fragment})})
      if(!reply.ok)throw Error()
      v=await reply.json()
    }else v=await send()
    main.replaceChildren()
    line('small',testHost?'TEST · Keine echte Zahlung':'Hüpfburg Haimhausen · DEV · Kein Versand oder Einzug')
    line('h1','Ihre Einladung für '+({M:'Mini-Zirkus',P:'Partyburg',C:'Clown Standard'})[v.model])
    line('p',v.ref)
    line('h2',v.date.split('-').reverse().join('.')+(v.date===v.endDate?'':' – '+v.endDate.split('-').reverse().join('.')))
    if(v.delivery)line('p','Lieferadresse · '+v.address.join(' '))
    const range=(w,t)=>w+' Uhr'+(t?' · vereinbart um '+t+' Uhr':'')
    line('p',(v.delivery?'Lieferung mit Aufbau':'Selbstabholung')+' · '+v.pickupDate.split('-').reverse().join('.')+' · '+range(v.pickup,v.start))
    if(v.party)line('p','Beginn der Feier · '+v.party+' Uhr')
    line('p',(v.delivery?'Rückholung mit Abbau':'Rückgabe am Lager')+' · '+v.endDate.split('-').reverse().join('.')+' · '+range(v.back,v.end))
    for(const l of v.lines)line('p',l.label+' · '+euro(l.cents))
    line('strong','Gesamtpreis · '+euro(v.amountCents)+' · Kaution separat · '+euro(v.depositCents))
    line('p','Einladung gültig bis '+new Date(v.expiresAt).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'})+' Uhr (Berlin).')
    function button(label,key,submit){
      const b=line('button',label)
      b.dataset[key]=''
      b.onclick=async()=>{
        for(const node of main.querySelectorAll('button'))node.disabled=true
        try{
          const result=await send({...submit,proof:v.proof})
          if(testHost&&result.checkout)return location.assign(result.checkout)
          await load()
        }catch{
          main.replaceChildren()
          line('h1','Stand ungeklärt')
          line('p','Bitte öffnen Sie die Einladung erneut und prüfen Sie den Stand. Bei einem Konflikt kontaktieren Sie den Verleih.')
        }
      }
      return b
    }
    if(v.phase==='booked'){
      line('h2',testHost?'Buchung bestätigt · TEST':'Buchung bestätigt · DEV')
      if(v.warning){
        line('p','Ihre Karte läuft vor der Übergabe ab. Sie können jetzt eine andere Karte hinterlegen, später mit uns wechseln oder bei Übergabe bar zahlen. Die Buchung bleibt bestätigt.')
        if(auth.token)button(testHost?'Testkarte wechseln':'Karte wechseln · DEV-Simulation','replace',{step:'replace',accepted:true})
      }
      line('p',testHost?'Miete offen. Kaution separat.':'Die Miete ist offen. Die Kaution bleibt separat. Das Mandat wurde simuliert.')
      return
    }
    line('p','Ihre Reservierung ist noch keine verbindliche Buchung.')
    line('h2','Testmandat · 0,00 €')
    line('p',testHost?'Nur Testkarte verwenden. Keine Vorauszahlung.':'Lokale Simulation. Keine Kartendaten eingeben. Keine Vorauszahlung.')
    if(v.phase==='invited'){
      const details=line('details','')
      const summary=line('summary','Zahlungsbedingungen · Entwurf '+v.revision)
      const copy=line('p',v.conditions)
      details.append(summary,copy)
      line('p',testHost?'Erst nach Prüfung des Testmandats wird die Buchung bestätigt.':'Sobald der lokale Simulator ein gültiges Testmandat meldet, wird Ihre Reservierung im DEV automatisch gebucht.')
      const label=line('label','')
      const box=document.createElement('input')
      box.type='checkbox'
      box.name='consent'
      label.append(box,document.createTextNode(v.terms))
      const next=button('Testmandat einrichten','setup',{step:'setup',accepted:true})
      next.disabled=true
      box.onchange=()=>{next.disabled=!box.checked}
    }else if(v.phase==='open'){
      if(testHost){line('p','Prüfung offen. Bitte öffnen Sie die Einladung später erneut.');return}
      line('p','Einrichtung offen. Keine verbindliche Buchung. Das Ergebnis kommt vom lokalen DEV-Simulator.')
      button('Bei gültigem Testmandat buchen · DEV-Simulation','complete',{step:'complete'})
      button('Abbrechen','cancel',{step:'cancel'})
    }else{
      line('p',(v.phase==='cancelled'?'Einrichtung abgebrochen.':'Testmandat ungültig.')+' Keine verbindliche Buchung. Bitte kontaktieren Sie den Verleih.')
    }
  }
  load().catch(()=>{main.textContent='Einladung ungültig, abgelaufen oder derzeit nicht verfügbar. Bitte kontaktieren Sie den Verleih.'})
}
const page=testHost=>`<!doctype html><html lang="de"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Ihre Einladung · DEV</title>
<style>body{background:#eff6f4;color:#163737;font:1rem/1.5 system-ui}main{max-width:38rem;margin:4vh auto;background:white;padding:clamp(1rem,4vw,3rem);border-radius:1rem;overflow-wrap:anywhere}h1{font-size:1.55rem}h2{font-size:1.2rem}strong{color:#00665d}button,summary,label{display:block;font:inherit;cursor:pointer;margin:1rem 0}button{padding:.8rem 1rem;border:0;border-radius:.6rem;background:#00665d;color:white}button:disabled{background:#586e6b;cursor:default}summary{font-weight:bold;text-decoration:underline}details p{white-space:pre-line}input{width:1.3rem;height:1.3rem;vertical-align:middle;margin-right:.65rem}</style>
<main aria-live="polite">Einladung wird geprüft …</main><script>(${invitation.toString()})(${testHost})</script></html>`

export const invitationPage=page(false)
export const testInvitationPage=page(true)
