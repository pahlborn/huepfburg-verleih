import {cycleView,bindCycle} from './cycle.mjs'
import {hasCycle,materialView,materialCommand} from './material-view.mjs'
import {request,pendingKey} from './http.mjs'
import {times} from './times.mjs'
import {siteConfig} from '../../lib/site-config.ts'
import {reservationView} from './reservation.mjs'
import {plan} from './plan.mjs'
import {help,errorText} from './texte.mjs'
import {esc,dayOf,stamp,shift,clock,models} from './common.mjs'
import {instant,local,midnight} from '../lager/berlin.mjs'
import {booking,block,schedule,wishInfo} from './termine.mjs'
import {transfer,positions} from './transfer.mjs'
import {inquiries} from './anfragen.mjs'

const main=document.querySelector('main'), dialog=document.querySelector('dialog')
const params=new URLSearchParams(location.hash.slice(1))
let lastAction,state,day,order,origin,busy=false,sequence=0,unresolved,refresh
const can=right=>state.rights.includes(right)
function show(title,html,focusSelector='h2'){
  dialog.innerHTML=`<div class="row"><h2 id="heading" tabindex="-1">${esc(title)}</h2>
    <button data-close>Schließen</button></div><div role="alert" class="alert" id="feedback"></div>${html}`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  ;(dialog.querySelector(focusSelector)||dialog.querySelector('h2')).focus()
  return dialog
}
function error(message){
  dialog.querySelector('.notice[role=status]')?.remove()
  const feedback=dialog.querySelector('#feedback')
  feedback.textContent=message
  feedback.scrollIntoView({block:'nearest'})
}
function focusOrigin(){
  const target=origin?.isConnected?origin:
    [...main.querySelectorAll('button')].find(e=>e.offsetWidth&&origin?.outerHTML===e.outerHTML)
  const same=origin?.dataset.open&&[...main.querySelectorAll('[data-open]')].find(b=>b.offsetWidth&&b.dataset.open===origin.dataset.open)
  ;(target||same||main.querySelector('[aria-pressed=true]')||main.querySelector('button'))?.focus()
}
function findOrder(ref){
  return state.orders.find(o=>o.ref===ref)??state.outsidePending?.find(o=>o.ref===ref)
}
function hash(inquiry,reservation=false){
  const view=reservation?{view:'reservation',from:origin?.closest('.open-dates')?'open':'week'}:{}
  history.replaceState(null,'','#'+new URLSearchParams({day,...view,...(order?{ref:order.ref}:inquiry!=null?{inquiry}:{})}))
}
function inbox(ref='',note=''){
  return inquiries({...api(),call,hash,openOrder:(date,id)=>load(date,id)},ref,note)
}
let cycleStep
function close(){
  if(busy||unresolved||refresh)return
  cycleStep=undefined
  dialog.close()
  if(dialog.querySelector('.m03'))dialog.replaceChildren()
  order=null
  if(!state)return load(day)
  hash()
  focusOrigin()
}
// Repeated Escape can force a native close even after a cancelled close request.
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&dialog.open&&(busy||refresh||unresolved))e.preventDefault()
},true)
dialog.oncancel=e=>{e.preventDefault();close()}
async function call(command,writing=false){
  let reply
  try{
    const response=await request('/api/dispo',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(command),signal:AbortSignal.timeout(15000)})
    reply=await response.json()
    if(typeof reply?.ok!=='boolean'||(reply.ok&&(!response.ok||!['R01','R02'].includes(reply.revision))))throw Error()
  }catch{reply={ok:false,code:writing?'UNKNOWN':'NETWORK'}}
  if(!reply.ok){
    const code=!writing&&reply.code==='UNKNOWN'?'NETWORK':writing&&(!reply.code||reply.code==='UNKNOWN'||reply.code.startsWith('ERR_'))?'UNKNOWN':reply.code
    throw Object.assign(Error(errorText(code,reply.message)),{code})
  }
  return reply
}
// The write is final. Retain only the read target, never a command to replay.
function loading(){
  const {notice,reference}=refresh
  show(notice,`<p>Referenz · ${esc(reference)}</p>
    <p role="status">Der Kalender wird aktualisiert …</p>`)
  dialog.querySelector('[data-close]').disabled=true
}
function reloadSaved(){
  const {date,ref,notice}=refresh
  return load(date,ref,notice,refresh.inquiry,refresh.cycle)
}
async function load(date,ref,notice='',inquiry=null,reservation=false){
  const id=++sequence
  if(refresh)loading()
  main.inert=true
  const toolbar=document.querySelector('header .actions')
  for(const button of toolbar.querySelectorAll('button'))button.disabled=true
  try{
    const base=date||dayOf(Date.now())
    const first=shift(base,-((new Date(base+'T12:00Z').getUTCDay()+6)%7))
    const result=await call({action:'calendar',from:midnight(first),to:midnight(shift(first,7))})
    if(id!==sequence)return
    if(!date&&base!==dayOf(result.now))return load(dayOf(result.now),ref,notice,inquiry,reservation)
    state=result;day=base;order=null
    main.innerHTML=(notice?'<p role="status" class="notice">'+esc(notice)+'</p>':'')+plan({...state,day})
    main.inert=false
    if(!ref&&inquiry!=null){
      origin=main.querySelector('[data-inquiries]')
      await inbox(inquiry,notice)
      refresh=null
      return
    }
    if(ref){
      order=findOrder(ref)??(await call({action:'read',ref})).order
      if(id!==sequence)return
      if(reservation){
        const fromOpen=origin?origin.closest('.open-dates'):params.get('from')==='open'
        const source=fromOpen?'.open-dates':'.calendar'
        origin=[...main.querySelectorAll(source+' [data-open]')].find(b=>b.offsetWidth&&b.dataset.open===ref)
        refresh=null
        return openReservation(notice)
      }
      details(notice)
    }else{
      dialog.close()
      focusOrigin()
    }
    hash()
    refresh=null
  }catch(e){
    if(id!==sequence)return
    if(refresh){
      show(refresh.notice,`<p>Referenz · ${esc(refresh.reference)}</p>
        <p role="alert">Der aktuelle Stand konnte nicht geladen werden. Die Änderung ist gespeichert. Lade die Daten neu, bevor du weiterarbeitest.</p>
        <button data-load-saved class="primary">Stand neu laden</button>`,'[data-load-saved]')
      dialog.querySelector('[data-close]').disabled=true
      return
    }
    dialog.close()
    main.innerHTML=`<section class="panel"><h1>Disposition</h1><p role="alert">${esc(notice)} ${esc(e.message)}</p>
      <button data-reload>Erneut laden</button></section>`
   }finally{
    if(id===sequence){
      main.inert=false
      for(const button of toolbar.querySelectorAll('button'))button.disabled=!state&&button.hasAttribute('data-times')
    }
  }
}
function back(){if(!order)return close();details();dialog.querySelector('[data-do="'+lastAction+'"]')?.focus()}
function api(){return {rights:state.rights,show,error,back,save,preview:async cmd=>
  (await call({...cmd,key:crypto.randomUUID(),preview:true})).order}}
function uncertain(cmd,failed){
  unresolved=cmd
  show(failed?'Abgleich fehlgeschlagen':'Bestätigung fehlt',`<p class="alert">${esc(errorText('UNKNOWN'))}</p>
    ${failed==='DENIED'?'<p>Dir fehlt die Berechtigung für den Abgleich. Lass den Vorgang unter dieser Referenz prüfen.</p>':''}<p>Referenz · ${esc(cmd.ref)}</p><p>Beim Abgleich wird derselbe Auftrag mit demselben Schlüssel erneut gesendet. Wurde er noch nicht gespeichert, wird er jetzt ausgeführt.</p>
    <button data-retry class="primary">Stand abgleichen</button>`)
  dialog.querySelector('[data-close]').disabled=true
}
async function save(input,retry=false){
  if(busy||(!retry&&unresolved))return
  const cmd=retry?input:{...(order?{ref:order.ref,version:order.version}:{}),...input,key:crypto.randomUUID()}
  busy=true;dialog.inert=true
  try{
    sessionStorage.setItem(pendingKey,JSON.stringify(cmd))
    const result=await call(cmd,true)
    if(result.invitation&&['devInvite','devConsent'].includes(cmd.action)){
      unresolved=null
      sessionStorage.removeItem(pendingKey)
      dialog.inert=false
      if(!order||order.ref!==cmd.ref)return load(day,cmd.ref)
      order.testPhase=result.phase
      return await window.testBooking(order,{...api(),call})
    }
    if(!result.order&&!result.block&&!result.inquiry)throw Object.assign(Error(),{code:'UNKNOWN'})
    unresolved=null;sessionStorage.removeItem(pendingKey)
    const conflicts=result.block?.conflicts
    const note=result.deliveryPending?'Gespeichert. Kalender oder Versand noch offen. Bitte vor erneutem Versand prüfen.':retry?'Stand abgeglichen.':cmd.action==='declineInquiry'?'Anfrage abgelehnt.':
      cmd.action==='convertInquiry'?'Befristet vorgemerkt. Die Buchung ist noch nicht bestätigt.':
      cmd.action==='devAccept'?'Im DEV gebucht. Kalender und zwei Bestätigungen simuliert. Miete offen, Kaution separat.':cmd.action==='plan'?'Zeitplan gespeichert.':conflicts?.length?'Sperre gespeichert. Konflikt mit '+conflicts.join(', '):
      'Gespeichert.'
    const next=result.order
    dialog.inert=false
    const date=cmd.action==='releaseReservation'?day:next?(next.slot?.party!=null?dayOf(next.slot.party):next.wish?.date??day):cmd.from?dayOf(cmd.from):day
    refresh={date,ref:next?.ref,notice:note,cycle:cmd.action==='releaseReservation'||!!cmd.positionIds||cmd.action==='finishPack'||cmd.action==='correct',reference:next?.ref??result.block?.ref??cmd.ref,inquiry:result.inquiry?.ref}
    await reloadSaved()
  }catch(e){
    dialog.inert=false
    // A failed lookup cannot rule out the first write. Keep its exact command.
    if(e.code==='UNKNOWN'||(retry&&['STORAGE','BUSY','NETWORK','DENIED'].includes(e.code)))return uncertain(cmd,retry&&e.code)
    unresolved=null;sessionStorage.removeItem(pendingKey)
    if(cmd.action==='convertInquiry'&&e.code==='CONFLICT'&&!retry){
      error(e.message+' Die Anfrage bleibt offen. Es wurde nichts vorgemerkt.')
      dialog.querySelector('#feedback').tabIndex=-1
      dialog.querySelector('#feedback').focus()
    }else if(retry||['VERSION','KEY','DENIED'].includes(e.code)){
      show('Stand prüfen',`<p class="alert">${esc(e.message)}</p><button data-refresh>Stand neu laden</button>`)
      if(['convertInquiry','declineInquiry'].includes(cmd.action))dialog.querySelector('[data-refresh]').dataset.inquiryRef=cmd.ref
    }else if(dialog.querySelector('.cycle')){
      show('Materialstand prüfen',`<p role="alert">${esc(e.message)}</p><button data-refresh-reservation>Stand neu laden</button>`)
    }else error(e.message)
  }finally{dialog.inert=false;busy=false}
}
const names={held:'Vorgemerkt',booked:'Gebucht',cancelled:'Storniert',rejected:'Abgelehnt',declined:'Abgelehnt'}
const btn=(a,t,primary=false)=>`<button data-do="${a}" class="${primary?'primary':''}">${t}</button>`
function requested(o){
  const w=o.wish
  const wish=siteConfig.timeSlots.find(x=>x.value===(w?.timeSlot??o.timeSlot))?.label
  const site=siteConfig.surfaces.find(x=>x.value===o.surface)?.label
  const s=o.slot
  const planned=s?.plan?esc(s.plan.pickup):s?stamp(s.start)+(s.delivery?' bis '+stamp(s.start+7200000):''):''
  const surface=site?'<p>Untergrund · '+esc(site)+'</p>':''
  if(!w)return (wish?'<p class="notice">Wunschzeit · '+esc(wish)+'<br>Geplant · '+planned+
    (o.status==='held'?'<br>Vor der Bestätigung mit dem Kundenwunsch abgleichen.':'')+'</p>':'')+surface
  return `${wishInfo(w)}${surface}
    ${s?`<p><b>${o.status==='booked'?'Bestätigter Termin':'Zeitplan'}</b> · ${planned}<br>${s.collection?'Abholung beim Kunden':'Rückgabe'} · ${s.plan?esc(s.plan.back):stamp(s.end)}${s.collection&&!s.plan?' bis '+stamp(s.end+7200000):''}
      ${o.status==='held'?'<br>Vor der Bestätigung mit dem Kundenwunsch abgleichen. Die Buchung ist noch nicht bestätigt.':''}</p>`:
      o.status==='held'?'<p class="notice"><strong>Termin offen</strong> · Bitte beide Übergaben abstimmen. Das Material ist vorläufig vorgemerkt. Eine Zusage steht aus.</p>':o.pendingPlan&&o.status==='booked'?'<p>Verbindlich gebucht. Bitte beide Übergaben abstimmen.</p>':'<p>Kein Termin vereinbart.</p>'}`
}
async function openReservation(note=''){
  const o=order
  if(hasCycle(o)){
    hash(null,true)
    const loading=show('Materialkreislauf','<p role="status">Materialstand wird geladen …</p>').querySelector('p')
    try{
      const data=await call({action:'read',ref:o.ref})
      if(!loading.isConnected||!dialog.open||order!==o)return
      const cycle=materialView(data.order,data.rights,data.now)
      if(!cycle||cycle.ref!==o.ref)return show('Stand geändert','<button data-refresh>Stand neu laden</button>')
      order=data.order
      function render(step){
        cycleStep=step
        const root=show('Materialkreislauf',(note?'<p role="status">'+esc(note)+'</p>':'')+
          cycleView(cycle,step)+'<div class="actions"><button data-lager>Lagerverwaltung</button><button data-refresh-reservation>Aktualisieren</button><button data-close>Zurück zum Kalender</button></div>',
          '.m03-title h3').querySelector('.cycle')
        bindCycle(root,cycle,{onStep:render,onAction:input=>save(materialCommand(input))})
      }
      // Retain the selected tab after a save. On opening or reloading, use the fresh order.
      render((note && cycleStep) || cycle.resumeStep)
    }catch(e){
      if(loading.isConnected&&dialog.open)show('Materialkreislauf',`<p role="alert">${esc(e.message)}</p><button data-refresh-reservation>Erneut laden</button>`)
    }
    return
  }
  if(!can('plan')||!can('stock')||o.source!=='online'||o.status!=='held'||o.surface!=='rasen'||!o.wish){
    hash()
    return details()
  }
  hash(null,true)
  const pending=show('Reservierung','<p role="status">Reservierung wird geladen …</p>').querySelector('[role=status]')
  try{
    const {reservation,version}=await call({action:'read',view:'reservation',ref:o.ref})
    if(!pending.isConnected||!dialog.open||order!==o)return
    if(version!==o.version||(reservation&&reservation.ref!==o.ref))
      return show('Stand geändert','<button data-refresh-reservation>Stand neu laden</button>')
    if(!reservation){hash();return details()}
    const outbound=o.wish.delivery?'Lieferung mit Aufbau':'Selbstabholung'
    const inbound=o.wish.delivery?'Rückholung mit Abbau':'Rückgabe am Lager'
    show(models[o.model]+' · '+outbound,reservationView(reservation,!!origin?.closest('.open-dates')))
    const f=dialog.querySelector('[data-r02]')
    if(!f)return
    if(reservation.editor.phase){
      const {link,expired,phase}=reservation.editor
      if(link){
        const a=document.createElement('a')
        a.href=link
        a.rel='noopener noreferrer'
        a.target='_blank'
        a.textContent='Einladung öffnen · Kundenansicht im DEV'
        f.append(a)
      }
      if(expired&&['invited','invalid','cancelled'].includes(phase)){
        const button=document.createElement('button')
        button.type='button'
        button.textContent='Abgelaufene Reservierung ablehnen'
        button.onclick=()=>act('reject')
        f.append(button)
      }
      return
    }
    f.onchange=()=>{
      const hint=(selector,label,time)=>{
        f.querySelector(selector).textContent=time?'Intern · '+label+' '+time+' Uhr':'Intern'
      }
      hint('[data-r02-pack-hint]','bis',f.elements.pickup.value.split('-')[0])
      hint('[data-r02-ready-hint]','ab',f.elements.back.value.split('-')[1])
    }
    const result=f.querySelector('[data-r02-result]')
    const command=()=>{
      const plan=Object.fromEntries(new FormData(f))
      delete plan.agreed
      return {action:'releaseReservation',plan,agreed:f.elements.agreed.checked,proof:reservation.editor.proof}
    }
    f.onsubmit=e=>e.preventDefault()
    f.oninput=()=>{result.textContent='';dialog.querySelector('#feedback').textContent=''}
    f.querySelector('[data-r02-reject]').onclick=()=>act('reject')
    const validDates=()=>[...f.querySelectorAll('[data-german-date]')].every(input=>input.reportValidity())
    f.querySelector('[data-r02-release]').onclick=()=>{if(validDates()){result.textContent='';save(command())}}
    f.querySelector('[data-r02-preview]').onclick=async()=>{
      if(busy||!validDates())return
      busy=true
      dialog.inert=true
      result.textContent=''
      try{
        const {plan:p,...cmd}=command()
        await call({...cmd,plan:p,ref:o.ref,version,key:crypto.randomUUID(),preview:true})
        const euro=n=>(n/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
        const range=(w,t)=>w+' Uhr'+(t?' · vereinbart um '+t+' Uhr':'')
        const c=reservation.customer
        const address='venueStreet' in c?[c.venueStreet,c.venuePostal,c.venueCity]:[c.deliveryStreet,c.addressPostal,c.deliveryCity]
        result.textContent=['Vorschau · nicht gespeichert', 'Einladung · '+o.ref,
          'Guten Tag '+[reservation.customer.firstName,reservation.customer.lastName].filter(Boolean).join(' ')+',',
          'Ihre Reservierung für '+models[o.model]+' ist noch keine Buchung.',
          o.wish.delivery&&'Lieferadresse · '+address.join(' '),
          outbound+' · '+(o.wish.timeSlot==='vortag'?shift(o.wish.date,-1):o.wish.date).split('-').reverse().join('.')+' · '+range(p.pickup,p.start),p.party?'Beginn der Feier · '+p.party+' Uhr':'',
          inbound+' · '+o.wish.endDate.split('-').reverse().join('.')+' · '+range(p.back,p.end),
          ...reservation.price.lines.map(l=>l.label+' · '+euro(l.cents)),'Gesamtpreis · '+euro(reservation.rent)+' · Kaution separat · '+euro(reservation.deposit),
          'Die Einladung gilt '+reservation.editor.hours+' Stunden ab Versand.'].filter(Boolean).join('\n')
        result.scrollIntoView({block:'nearest'})
      }catch(e){error(e.message)}
      finally{busy=false;dialog.inert=false}
    }
  }catch(e){
    if(pending.isConnected&&dialog.open&&order===o)
      show('Reservierung',`<p role="alert">${esc(e.message)}</p><button data-reload>Kalender neu laden</button>`)
  }
}
function details(note=''){
  const o=order,s=o.slot,m=o.mat,held=o.status==='held',booked=o.status==='booked'
  const actions=[]
  const windowed=held&&o.source==='online'&&o.surface==='rasen'&&o.wish&&o.bom?.offers?.every(k=>k==='S1')&&o.kit&&
    (s?.plan||state.windowMode&&!o.testPhase)
  if(windowed&&can('plan')&&can('stock'))actions.push('<button data-refresh-reservation>Reservierung öffnen</button>')
  if(!s?.plan&&can('plan')&&o.testPhase!=='consented'&&(held||booked&&o.pendingPlan)&&o.wish&&o.source==='online')actions.push(btn('plan',s?'Zeitplan ändern':'Termin abstimmen',!s))
  if(can('plan')&&held&&!s)actions.push(btn('reject','Ablehnen'),btn('tick','Frist prüfen'))
  if(can('plan')&&held&&s&&!s.plan){
    if(o.testPhase!=='consented')actions.push(btn('edit','Zubehör bearbeiten',true))
    if(m&&o.testPhase!=='consented')actions.push(btn('own','Eigene Matten'))
    if(o.missingFan)actions.push(o.proposal?btn('replace','Ersatz bestätigen'):btn('propose','Ersatz vorschlagen'))
    if(!windowed&&o.source==='online'&&window.testBooking)actions.push(btn('devBooking','Testmandat · DEV'))
    if(!windowed&&!o.testPhase)actions.push(btn('confirm','Buchung bestätigen'))
    actions.push(btn('reject','Ablehnen'))
    if(o.testPhase!=='consented')actions.push(btn('tick','Frist prüfen'))
  }
  if(can('inspect')&&held&&s&&o.safety&&!o.safety.verified)actions.push(btn('safety','Eigenabsicherung prüfen'))
  if(can('inspect')&&held&&s&&o.own&&!o.own.verified)actions.push(btn('verify','Eignung nachweisen'))
  if(hasCycle(o))actions.push(btn('cycle','Materialkreislauf öffnen',true))
  if(!hasCycle(o)&&booked&&s&&can('handover'))actions.push(btn('issue','Ausgabe',true),btn('return','Rückgabe'))
  if(!hasCycle(o)&&booked&&s&&can('inspect')){
    if(o.lines.some(l=>l.toCheck))actions.push(btn('check','Kontrolle'))
    if(o.lines.some(l=>l.toRelease))actions.push(btn('release','Freigabe'))
  }
  if(booked&&can('plan')){
    if(!o.lines.some(l=>l.issued||l.packed)){
      if(s&&!o.moved&&!o.testPhase)actions.push(btn('move','Umbuchen'))
      actions.push(btn('cancel','Stornieren'))
    }
    if(s)actions.push(btn('delay','Verzögerung'))
  }
  const time=(at,range)=>stamp(at)+(range?' bis '+stamp(at+7200000):'')
  const rentalDay=s&&(s.party===null?s.partyDate:dayOf(s.party))
  const rows=s?[
    ['Miettag',rentalDay.split('-').reverse().join('.')+(rentalDay!==dayOf(s.end)?' bis '+dayOf(s.end).split('-').reverse().join('.'):'')],
    ['Belegung',stamp(s.pack)+' bis '+stamp(s.ready)],
    ['Packbeginn',s.plan&&!s.plan.pack?'Uhrzeit offen':stamp(s.pack)],[s.delivery?'Lieferung':'Selbstabholung',s.plan?s.plan.pickup+(s.plan.start?' · '+s.plan.start:''):time(s.start,s.delivery)],
    ['Feierbeginn',s.party===null?'Uhrzeit offen':stamp(s.party)],[s.collection?'Abholung beim Kunden':'Rückgabe',s.plan?s.plan.back+(s.plan.end?' · '+s.plan.end:''):time(s.end,s.collection)],
    ['Wieder einsatzbereit',s.plan&&!s.plan.ready?'Uhrzeit offen':stamp(s.ready)]]:[]
  show(models[o.model]+' · '+o.ref,`
    ${note?'<p class="notice" role="status">'+esc(note)+'</p>':''}
    <p><b>${esc(o.rejected?'Abgelehnt':names[o.status]||o.status)}</b> · ${o.source==='inquiry'?'Aus Anfrage':o.source==='online'?'Online':o.source==='owner'?'Intern':'Telefon'} · Stand ${o.version}</p>
    ${o.inquiryRef?'<button data-original>Zur Anfrage · '+esc(o.inquiryRef)+'</button>':''}
    ${held&&o.dueAt?'<p>Entscheiden bis '+stamp(o.dueAt)+' Uhr</p>':''}
    ${o.originalClock?'<small>Eingang · '+stamp(o.originalClock.receivedAt)+(o.originalClock.dueAt?' · Ursprüngliche Frist · '+stamp(o.originalClock.dueAt):'')+'</small>':''}
    ${requested(o)}
    ${o.safety?.verified&&can('inspect')?'<p>Nachweis · '+esc(o.safety.site)+' · '+esc(o.safety.reason)+'</p>':''}
    ${o.safety?'<p class="notice">'+(o.inquiryRef?'Absicherung':'Eigenabsicherung')+' · '+(o.safety.verified?'geprüft':'Eignungsnachweis offen')+'</p>':''}
    ${o.reviewTask?'<p class="alert">Aufgabe · Mandat ungültig. Kartenwechsel mit dem Kunden klären. Die Buchung bleibt bestehen.</p>':''}
    ${o.conflict?'<p class="alert">Konflikt mit einer Sperre oder dem verfügbaren Material.</p>':''}
    ${held&&o.accessories==='open'?'<p class="notice">Zubehör offen</p>':''}
    ${o.missingFan?'<p class="alert">Gebläse fehlt. '+(o.proposal?'Vorschlag · '+esc(o.alternativeNames?.[o.proposal]??o.proposal)+' ist noch nicht reserviert.':'')+'</p>':''}
    ${m?`<h3>Fallschutzmatten · Stück</h3><div class="stats">${['Benötigt','Vorgemerkt','Frei','Fehlen'].map((l,i)=>'<div><small>'+(booked&&i===1?'Gebucht':l)+'</small><b>'+[m.need,m.held,m.free,m.missing][i]+'</b></div>').join('')}</div>`:''}
    ${o.own?'<p>Eigene Matten · '+o.own.qty+(can('inspect')?' · '+esc(o.own.site):'')+' · '+(o.own.verified?'Eignung geprüft':'Nachweis offen')+'</p>':''}
    <div class="actions">${actions.join('')}</div>
    <dl class="summary">${rows.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')}</dl>
    <div class="actions"><button data-lager>Lagerverwaltung</button><button data-refresh>Aktualisieren</button>${btn('history','Verlauf')}</div>
    <h3>Material</h3>${positions(o)}`)
}
async function act(action){
  const o=order
  if(['issue','return','check','release'].includes(action))return transfer(o,action,api())
  if(action==='cycle')return openReservation()
  if(action==='devBooking')return window.testBooking(o,{...api(),call})
  if(action==='plan')return schedule(o,api())
  if(action==='move')return booking(o.model,day,api(),o)
  if(action==='history'){
    try{
      const data=await call({action,ref:o.ref})
      if(dialog.open&&order===o)show('Verlauf · '+o.ref,'<ol>'+data.history.map(h=>
        '<li>'+esc(stamp(h.at))+' · '+esc(labels[h.request.action]??h.request.action)+(can('plan')?' '+esc(h.request.reason):'')+'</li>').join('')+'</ol><button data-back>Zurück</button>')
    }catch(e){error(e.message)}
    return
  }
  if(action==='confirm'||action==='tick')return save({action})
  if(action==='propose'){
    const part=o.alternatives?.[0]
    if(!part)return error('Es ist kein kompatibles Ersatzgerät hinterlegt.')
    try{
      await api().preview({action,ref:o.ref,version:o.version,part})
      if(!dialog.open||order!==o)return
    }catch(e){if(order===o)error(e.message);return}
  }
  if(action==='replace')return save({action,part:o.proposal})
  const reason='<label>Grund oder Nachweis<input required name="reason" maxlength="240"></label>'
  const qty=(val,min)=>`<label>Menge in Stück<input type="number" min="${min}" required name="qty" value="${val}" step="1"></label>`
  const site='<label>Standort<input name="site" required maxlength="120"></label>'
  const forms={
    edit:`<label class="option-row"><input name="kit" type="checkbox" checked ${o.kit?'disabled':''}>Grundausstattung mit Tasche und Gebläse</label>
      <label class="option-row"><input type="checkbox" name="partial">Bei fehlendem Gebläse nur die übrigen Artikel vormerken</label>
      <label class="option-row"><input name="set" type="checkbox" ${o.mat?'checked disabled':''}>Set 1 mit Fallschutzmatten</label>
      <label>Mietmatten · gewünschte Teilmenge<input name="mats" type="number" min="0" value="${o.mat?.held??''}" ${o.mat?'required':'disabled'}></label>
      <p class="muted">Nur die tatsächlich gewünschte Mietmenge eintragen. Der Dienst prüft den Bestand und zeigt anschließend den offenen Bedarf.</p>
      <label class="option-row"><input type="checkbox" name="noise" ${o.noise?'checked':''}>Gebläse-Schallschutz</label>
      ${o.surface?'':'<label>Untergrund<select name="surface"><option value="">Noch offen</option><option value="rasen">Rasen</option><option value="hartflaeche">Hartfläche</option><option value="sonstiges">Anderer Untergrund</option></select></label>'}
      <label>Grund<input name="reason"  required maxlength="240" value="Zubehör abgestimmt"></label>`,
    own:qty(o.mat?.missing||1,1)+site,
    verify:'<p>'+esc(o.own?.site)+' · '+esc(models[o.model])+'</p>'+reason,
    safety:requested(o)+site+reason,
    propose:`<label>Kompatibles Ersatzgerät<select name="part" required>${(o.alternatives??[]).map(p=>'<option value="'+esc(p)+'">'+esc(o.alternativeNames?.[p]??p)+'</option>').join('')}</select></label>
      <p>Der Vorschlag hält kein Gerät frei. Erst die Bestätigung reserviert es für diesen Einsatz.</p>`,
    delay:'<label>Wieder einsatzbereit ab<input name="ready" required type="datetime-local" value="'+(o.slot?local(o.slot.ready):'')+'"></label>'+reason,
    cancel:reason,reject:reason
  }
  show(labels[action],`<form class="stack">${forms[action]}<div class="actions"><button type="button" data-back>Abbrechen</button>
    <button class="primary">${action==='edit'?'Speichern':labels[action]}</button></div></form>`)
  const form=dialog.querySelector('form'),f=form.elements
  if(action==='edit')f.set.onchange=()=>{f.mats.disabled=!f.set.checked;f.mats.required=f.set.checked}
  form.onsubmit=e=>{
    e.preventDefault()
    const c={action}
    if(f.reason)c.reason=f.reason.value.trim()
    if(f.site)c.site=f.site.value.trim()
    if(action==='edit'){
      c.noise=f.noise.checked
      if(f.surface?.value)c.surface=f.surface.value
      if(f.set.checked)c.mats=f.mats.valueAsNumber
      if(f.kit.checked){c.kit=true;c.allowMissingFan=f.partial.checked}
      if(!f.kit.checked&&!f.set.checked)return error('Bitte die Grundausstattung oder ein Set auswählen.')
    }
    if(action==='own')c.qty=f.qty.valueAsNumber
    if(action==='verify')Object.assign(c,{model:o.model,site:o.own.site})
    if(action==='safety')Object.assign(c,{action:'verify',safety:true,model:o.model})
    if(action==='propose')c.part=f.part.value
    if(action==='delay'){
      try{c.ready=instant(f.ready.value)}catch(e){return error(e.message)}
    }
    save(c)
  }
}
const labels={plan:'Termin abstimmen',edit:'Zubehör bearbeiten',confirm:'Buchung bestätigen',cancel:'Stornieren',reject:'Ablehnen',
  verify:'Eignung nachweisen',own:'Eigene Matten',safety:'Eigenabsicherung prüfen',delay:'Verzögerung erfassen',
  propose:'Ersatz vorschlagen',replace:'Ersatz bestätigen',reserve:'Vormerkung',online:'Onlineeingang',
  convertInquiry:'Anfrage vorgemerkt',
  pack:'Packen',finishPack:'Packabschluss',correct:'Korrektur',issue:'Ausgabe',return:'Rückgabe',check:'Kontrolle',release:'Freigabe',move:'Umbuchung',tick:'Fristprüfung'}
function select(day){return load(day)}
main.onchange=e=>{if(e.target.matches('[data-jump]')&&e.target.value)select(e.target.value)}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b?.isConnected||busy||b.disabled)return
  const d=b.dataset
  if(!dialog.open)origin=b
  if('loadSaved' in d&&refresh)return reloadSaved()
  if('retry' in d)return save(unresolved,true)
  if(unresolved)return
  if('close' in d)return close()
  if('back' in d)return back()
  if('times' in d)return times(api())
  if('help' in d)return show('Hilfe zur Disposition',help)
  if('lager' in d && state){
    const target=document.querySelector('[data-end-session]')?'/intern/lager':'/lager'
    location.href=target+'?'+new URLSearchParams({day,ref:order?.ref||'',from:order?.slot?.pack??order?.hold?.from??midnight(day),to:order?.slot?.ready??order?.hold?.to??midnight(shift(day,1))})
    return
  }
  if('reload' in d)return load(day)
  if('refreshReservation' in d)return load(day,order.ref,'',null,true)
  if('refresh' in d)return load(day,order?.ref??(!state?params.get('ref'):null),'',d.inquiryRef)
  if('inquiries' in d)return inbox()
  if('original' in d&&order?.inquiryRef){
    const ref=order.inquiryRef
    order=null
    origin=main.querySelector('[data-inquiries]')
    return inbox(ref)
  }
  if(d.day)return select(d.day)
  if('reservation' in d)return dialog.querySelector('.m03-title h3').focus()
  if('editReservation' in d){hash();return details()}
  if(d.open){
    order=findOrder(d.open)
    if(b.closest('.open-dates,.calendar'))return openReservation()
    hash()
    return details()
  }
  if(d.new)return booking(d.new,d.date,api())
  if(d.block)return block(day,api(),state.blocks.find(x=>x.ref===d.block))
  if(d.do&&e.detail<2){lastAction=d.do;return act(d.do)}
})
const saved=sessionStorage.getItem(pendingKey)
day=/^\d{4}-\d{2}-\d{2}$/.test(params.get('day'))?params.get('day'):null
if(saved)uncertain(JSON.parse(saved))
else load(day,params.get('ref'),'',params.get('inquiry'),params.get('view')==='reservation')

// Round-trip through the native date parser to reject e.g. 31.06. without
// a timezone conversion or retaining the last valid value for submission.
document.addEventListener('input',({target})=>{
  const field=target.closest('.de-date')
  if(!field)return
  const text=field.querySelector('[data-german-date]')
  const iso=field.querySelector('[type=date]')
  if(!iso)return
  if(target===text){
    const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.value)
    iso.value=match?match[3]+'-'+match[2]+'-'+match[1]:''
  }else if(target===iso)text.value=iso.value.split('-').reverse().join('.')
  text.setCustomValidity(iso.value?'':'Bitte ein gültiges Datum als TT.MM.JJJJ eingeben.')
})
function jumpDate(target){
  if(!target.matches('[data-german-date]'))return
  const jump=target.parentElement.querySelector('[data-jump]')
  if(jump&&target.reportValidity()&&jump.value!==day)select(jump.value)
}
main.addEventListener('change',e=>jumpDate(e.target))
main.addEventListener('keydown',e=>{if(e.key==='Enter')jumpDate(e.target)})
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-picker]')
  if(!button)return
  const iso=button.parentElement.querySelector('[type=date]')
  if(iso.showPicker)iso.showPicker()
  else iso.click()
})
