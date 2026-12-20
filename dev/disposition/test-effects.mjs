// TEST connectors, injected only by an explicitly configured host. The local
// desk uses the same documents and clock with transactional stand-ins.
import {createHash} from 'node:crypto'
import {day,requireThat as check} from './capacity.mjs'

export const defaultHours=24
export function deadline(sentAt,hours=defaultHours){
  check(Number.isSafeInteger(sentAt)&&Number.isSafeInteger(hours)&&hours>0&&
    Number.isSafeInteger(sentAt+hours*3600000),'Versandzeit und Frist prüfen.')
  return {sentAt,hours,expiresAt:sentAt+hours*3600000}
}
const money=n=>(n/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
export function documentFor(b,slot,kind){
  const {reference:ref,price,s,v}=b
  const p=slot.plan
  const delivery=s.fulfilment==='delivery'
  const destination=v.otherDelivery?[v.venueStreet,v.venuePostal,v.venueCity]:[v.deliveryStreet,v.addressPostal,v.deliveryCity]
  const when=(date,window,exact)=>[date,window+' Uhr',exact&&exact+' Uhr'].filter(Boolean).join(' · ')
  const subject=kind==='MAIL-03'?'Einladung zur Buchung':'Buchungsbestätigung'
  const text=[subject+' · '+ref,b.castle+' · '+s.date+' – '+s.endDate,
    delivery&&'Lieferadresse · '+destination.join(' '),
    (delivery?'Lieferung mit Aufbau':'Selbstabholung')+' · '+when(day(slot.start),p.pickup,p.start),
    p.party&&'Feierbeginn · '+p.party+' Uhr',
    (delivery?'Rückholung mit Abbau':'Rückgabe am Lager')+' · '+when(s.endDate,p.back,p.end),
    ...price.lines.map(l=>l.label+' · '+money(l.cents)),
    'Miete offen · '+money(price.totalCents),'Kaution separat · '+money(price.depositCents),
    kind==='MAIL-03'?'Noch keine verbindliche Buchung.':'Testmandat über 0,00 € · keine Mietzahlung.']
    .filter(Boolean).join('\n')
  return {kind,ref,subject,text,role:kind==='MAIL-05'?'operator':'customer'}
}

const roles={'MAIL-01':'customer','MAIL-02':'operator','MAIL-03':'customer','MAIL-04':'customer','MAIL-05':'operator'}
const validAddress=x=>typeof x==='string'&&/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(x)
const verify=ok=>check(ok,'TEST-Zuordnung oder Zustellstatus ungeklärt.','CONFLICT')
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

// 'store' is a persistent bucket with conditional create. A pending Message-ID
// is never submitted twice. A mailbox/relay receipt must identify this message.
export function testMail({mode,origin,mailboxes,store,sendBookingMail,lookup,now=Date.now}){
  verify(mode==='test'&&validAddress(mailboxes.customer)&&validAddress(mailboxes.operator)&&
    mailboxes.customer.toLowerCase()!==mailboxes.operator.toLowerCase())
  const targets={...mailboxes}
  return async function deliver(doc,{link,hours=defaultHours,latestSend}={}){
    const {kind,ref,role,subject}=doc
    verify(/^TEST-[A-F0-9-]+$/.test(ref)&&Object.hasOwn(roles,kind)&&roles[kind]===role&&
      typeof subject==='string'&&!/[\r\n]/.test(subject)&&doc.text.includes(ref))
    const id=ref+'-'+kind,to=targets[role],key='test/dispatch/'+id
    let text=doc.text
    if(kind==='MAIL-03'){
      const u=new URL(link)
      verify(u.protocol==='https:'&&u.origin===origin&&!u.username&&!u.password&&!u.search&&new URLSearchParams(u.hash.slice(1)).get('token')&&u.pathname==='/einladung/'&&new URLSearchParams(u.hash.slice(1)).get('ref')===ref)
      deadline(0,hours)
      text+='\nGültig für '+hours+' Stunden ab Versand.\n'+link
    }
    const fingerprint=hash([id,to,subject,text])
    const pending={id,fingerprint,status:'pending'}
    const inTime=()=>latestSend===undefined||now()<=latestSend
    if(!inTime()&&!await store.get(key))verify(false)
    const first=await store.put(key,JSON.stringify(pending),{onlyIf:new Headers({'If-None-Match':'*'})})
    const previous=await (await store.get(key)).json()
    verify(previous.fingerprint===fingerprint)
    const receiptKey=key+'/accepted'
    const saved=await store.get(receiptKey)
    if(saved)return saved.json()
    let sentAt
    if(inTime()&&(first||await (await store.get('smtp/'+id))?.json()==='Vor Übergabe abgewiesen')){
      try{
        const result=await sendBookingMail(id,{to,subject:'TEST · '+subject+' · '+ref,text})
        if(result==='zum Versand angenommen')sentAt=now()
      }catch{ /* Resolve by stable ID below. */ }
    }
    if(sentAt===undefined){
      const receipt=await lookup(id,to)
      if(!receipt)return pending
      verify(receipt.id===id&&receipt.to===to&&receipt.accepted===true)
      sentAt=receipt.sentAt
    }
    verify(Number.isSafeInteger(sentAt))
    const confirmed={id,fingerprint,status:'accepted',sentAt,...kind==='MAIL-03'&&deadline(sentAt,hours)}
    await store.put(receiptKey,JSON.stringify(confirmed),{onlyIf:new Headers({'If-None-Match':'*'})})
    return (await store.get(receiptKey)).json()
  }
}

// Reuse the website's event ID. Read before changing it, compare its ETag,
// and verify the resulting event even on a lost HTTP response.
export function testCalendar({mode,testCalendarId,approvedCalendarId,accessToken,request,store}){
  verify(mode==='test'&&testCalendarId&&testCalendarId===approvedCalendarId&&testCalendarId!=='primary')
  const root='https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(testCalendarId)+'/events/'
  return async function reconcile({ref,eventId,model,date,endDate,version,status,description}){
    const code={M:'MINI',P:'PARTY',C:'CLOWN'}[model]
    verify(/^TEST-[A-F0-9-]+$/.test(ref)&&eventId==='ab'+ref.slice(5).replaceAll('-','').toLowerCase()&&
      code&&Number.isSafeInteger(version)&&['held','booked','cancelled'].includes(status))
    const url=root+eventId
    const headers={Authorization:'Bearer '+await accessToken()}
    const until=new Date(Date.parse(endDate)+86400000).toISOString().slice(0,10)
    async function read(afterVerified=false,create=false){
      const r=await request(url,{headers,redirect:'error',signal:AbortSignal.timeout(10000)})
      // A new isolated website reservation has no remote event yet. Use
      // its deterministic ID and verify ownership even after 409 or timeout.
      if(create&&r.status===404&&status==='held'&&version===1){
        const body={id:eventId,summary:'['+code+'] RESERVIERT · '+ref,description,
          start:{date},end:{date:until},transparency:'opaque',status:'confirmed',
          extendedProperties:{private:{reservation:ref,revision:String(version)}}}
        try{
          await request(root.slice(0,-1)+'?sendUpdates=none',{method:'POST',redirect:'error',
            signal:AbortSignal.timeout(10000),headers:{...headers,'Content-Type':'application/json'},
            body:JSON.stringify(body)})
        }catch{ /* Same ID must be read back before the next effect. */ }
        return read()
      }
      if(afterVerified&&status==='cancelled'&&r.status===410)return {id:eventId,status}
      verify(r.ok)
      const e=await r.json()
      if(afterVerified&&status==='cancelled'&&e.id===eventId&&e.status==='cancelled')return e
      verify(e.id===eventId&&e.extendedProperties?.private?.reservation===ref&&
        e.start?.date===date&&e.end?.date===until&&e.etag&&!e.attendees?.length&&
        e.summary?.startsWith('['+code+'] ')&&e.transparency==='opaque')
      return e
    }
    const label=status==='booked'?'GEBUCHT':'RESERVIERT'
    const matches=e=>status==='cancelled'?e.status==='cancelled':
      e.status==='confirmed'&&e.summary.startsWith('['+code+'] '+label+' ·')&&
      e.description===description&&e.extendedProperties.private.revision===String(version)
    const key='test/calendar-release/'+hash([testCalendarId,eventId,ref,date,endDate,model,version])
    const release=status==='cancelled'&&store
    const e=await read(!!(release&&await store.get(key)),true)
    if(matches(e))return e
    verify(e.status==='confirmed'&&e.summary.startsWith('['+code+'] RESERVIERT ·')&&
      Number(e.extendedProperties.private.revision??0)<version)
    if(release)await store.put(key,JSON.stringify({verified:true}),{onlyIf:new Headers({'If-None-Match':'*'})})
    const change=status==='cancelled'?{status:'cancelled'}:{
      summary:e.summary.replace('] RESERVIERT ·','] '+label+' ·'),description,
      extendedProperties:{private:{...e.extendedProperties.private,revision:String(version)}}}
    try{
      await request(url+'?sendUpdates=none',{method:'PATCH',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{...headers,'If-Match':e.etag,'Content-Type':'application/json'},body:JSON.stringify(change)})
    }catch{ /* Read authoritative state before any retry. */ }
    const saved=await read(true)
    verify(matches(saved))
    return saved
  }
}
