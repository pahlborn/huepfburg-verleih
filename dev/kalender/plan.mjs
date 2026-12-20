import {dateField,esc,dayOf,stamp,clock,models,shift} from './common.mjs'
import {siteConfig} from '../../lib/site-config.ts'

// Kalenderprojektion der Dienstsicht. Leere Felder sind keine Verfügbarkeitszusage.
const weekdays=['Mo','Di','Mi','Do','Fr','Sa','So']
const names={booked:'Gebucht',held:'Vorgemerkt',cancelled:'Storniert',rejected:'Abgelehnt',declined:'Abgelehnt'}
const short=d=>d.slice(8)+'.'+d.slice(5,7)+'.'
const full=d=>short(d)+d.slice(0,4)
const inDay=(from,to,d)=>dayOf(from)<=d && dayOf(Math.max(from,to-1))>=d
const windowEnd=s=>s.end+(s.collection&&!s.plan?7200000:0)
const rentalEnd=s=>windowEnd(s)+(s.collection?0:1)
const interval=(from,to)=>dayOf(from)===dayOf(to)?clock(from)+'–'+clock(to):stamp(from)+' – '+stamp(to)
const blockName=b=>b.type==='full'?'Vollsperre':'Übergabesperre'
const active=o=>['held','booked'].includes(o.status)
const pending=o=>active(o)&&!o.slot&&o.pendingPlan
const deadline=o=>o.status==='held'?(o.dueAt??o.clock?.dueAt):null
const firstDay=o=>o.slot?dayOf(o.slot.start):o.wish.timeSlot==='vortag'?shift(o.wish.date,-1):o.wish.date
function onDay(o,date){
  const s=o.slot
  return s?inDay(s.pack,Math.max(s.ready,rentalEnd(s)),date):
    firstDay(o)<=date && date<=(o.wish.endDate||o.wish.date)
}
function requested(o){
  const w=o.wish
  const date=full(w.date)+(w.endDate&&w.endDate!==w.date?' – '+full(w.endDate):'')
  const time=siteConfig.timeSlots.find(x=>x.value===w.timeSlot)?.label
  return esc([date,w.delivery?'Lieferung':'Selbstabholung',time].filter(Boolean).join(' · '))
}
const model=o=>esc(models[o.model]??o.model)
const ref=o=>esc(o.ref)
const source=o=>({online:'Online',phone:'Telefon',owner:'Intern',inquiry:'Aus Anfrage'})[o.source]||''
const state=o=>o.status==='cancelled'&&o.rejected?'Abgelehnt':names[o.status]||'Beendet'
const caption=o=>[model(o),ref(o),source(o)].filter(Boolean).join(' · ')
const action=(o,label)=>'<button data-open="'+ref(o)+'">'+label+'</button>'
const move=(day,label,title)=>'<button data-day="'+day+'" aria-label="'+title+'">'+label+'</button>'

function outstanding(o,date){
  return o.overdue&&date>=dayOf(o.slot.ready)
}
function reason(o){
  if(o.lines.some(l=>l.packed&&!l.issued))return 'Gepackt · Ausgabe offen'
  if(o.lines.some(l=>l.toReturn))return 'Rückgabe offen'
  if(o.lines.some(l=>l.toCheck))return 'Prüfung offen'
  return 'Freigabe offen'
}
function status(o,now){
  if(o.overdue)return ['late',reason(o)]
  if(!active(o)) return ['block',state(o)]
  if(o.conflict) return ['gap','Konflikt']
  if(o.mat?.missing || o.missingFan) return ['gap','Engpass']
  if(pending(o)) return ['unplanned',o.status==='booked'?'Gebucht · Termin offen':'Termin offen']
  if(o.lines.some(l=>l.toReturn)) return ['late',now>windowEnd(o.slot)?'Überfällig':'Rückgabe offen']
  if(o.lines.some(l=>l.toCheck)) return ['buffer','Kontrolle offen']
  if(o.lines.some(l=>l.toRelease)) return ['buffer','Freigabe offen']
  return [o.status==='held'?'hold':'booked',names[o.status]]
}
const sharedFan=(o,date,id)=>o.sharedFans?.some(s=>s.model===id&&inDay(s.from,s.to,date))
function tile(o,date,now,id){
  const late=outstanding(o,date)&&o.overdue.blocked.includes(id)
  if(late||sharedFan(o,date,id)){
    const why=id===o.model?reason(o):'Gebläse gebunden'
    return `<button class="slot ${late?'late':'block'}" data-open="${ref(o)}" aria-label="${caption(o)} · ${full(date)} · Gesperrt · ${why}">
      <b>Gesperrt</b><small>${ref(o)}</small><small>${why}</small></button>`
  }
  const s=o.slot
  const [tone,label]=status(o,now)
  if(pending(o)){
    const hint=date<o.wish.date?'Vortag':source(o)
    return `<button class="slot unplanned ${tone==='gap'?'gap':''}" data-open="${ref(o)}"
      aria-label="${caption(o)} · ${full(date)} · Termin offen · Wunsch ${requested(o)}${tone==='gap'?' · '+label:''}">
      <b>${o.status==='booked'?'Gebucht · ':''}Termin offen</b><small>${ref(o)}</small><small>${hint}${tone==='gap'?' · '+label:''}</small></button>`
  }
  const buffer=!inDay(s.start,rentalEnd(s),date)
  const from=dayOf(s.start)===date?clock(s.start):'…'
  const to=dayOf(windowEnd(s))===date?clock(windowEnd(s)):'…'
  const text=buffer?'Puffer':label
  return `<button class="slot ${buffer?'buffer':tone}" data-open="${ref(o)}"
    aria-label="${caption(o)} · ${full(date)} · ${text}"><b>${text}</b><small>${ref(o)}</small><small>${source(o)}</small>
    <small>${buffer?(date<dayOf(s.start)?'Vorbereitung':'Nachbereitung'):from+'–'+to}</small></button>`
}
function calendar(dates,day,orders,blocks,canPlan,now){
  const selected=dates.indexOf(day)
  const show=i=>i===selected||i===(selected===6?5:selected+1)?'':'other'
  const head=dates.map((d,i)=>`<th scope="col" class="${show(i)}"><button data-day="${d}"
    aria-pressed="${d===day}">${weekdays[i]} ${d.slice(8)}.</button></th>`).join('')
  const rows=Object.entries(models).map(([id,name])=>{
    const cells=dates.map((date,i)=>{
      const locked=blocks.filter(b=>inDay(b.from,b.to,date)).map(b=>
        `<button class="slot block" data-block="${ref(b)}" aria-label="${blockName(b)} · ${full(date)} · ${ref(b)}">
        <b>${blockName(b).replace('Übergabesperre','Übergabe&shy;sperre')}</b>
        <small>${interval(b.from,b.to)}</small></button>`).join('')
      const reserved=orders.filter(o=>active(o)&&((o.model===id&&onDay(o,date))||sharedFan(o,date,id)||
        (outstanding(o,date)&&o.overdue.blocked.includes(id))))
        .map(o=>tile(o,date,now,id)).join('')
      const empty=canPlan?`<button class="slot free" data-new="${id}" data-date="${date}"
        aria-label="${esc(name)} · ${full(date)} · Telefonanfrage">+</button>`:'<small>–</small>'
      return `<td class="${show(i)}">${locked+reserved||empty}</td>`
    }).join('')
    return '<tr><th scope="row">'+esc(name)+'</th>'+cells+'</tr>'
  }).join('')
  return `<div class="scroll"><table class="calendar" aria-label="Belegung pro Burg"><thead>
    <tr><th scope="col">Burg</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
}
function agenda(day,orders,blocks){
  const events=[]
  function add(at,to,title,detail,button){
    if(!inDay(at,to??at,day)) return
    const time=to?interval(at,to):clock(at)
    events.push({at,html:`<div class="event"><time>${time}</time><div><b>${title}</b><small>${detail}</small></div>
      <div class="actions">${button}</div></div>`})
  }
  for(const b of blocks) add(b.from,b.to,blockName(b),esc(b.reason),'<button data-block="'+ref(b)+'">Öffnen</button>')
  for(const o of orders.filter(active)){
    const s=o.slot
    if(!s)continue
    if(outstanding(o,day))events.push({at:s.ready,html:`<div class="event"><b>Überfällig</b>
      <div><b>${reason(o)}</b><small>${caption(o)}</small></div>
      <div class="actions">${action(o,'Öffnen')}</div></div>`})
    const put=(at,to,what)=>add(at,to,what,caption(o)+' · '+names[o.status],action(o,'Öffnen'))
    if(s.pack<s.start) put(s.pack,s.start,'Vorbereitung')
    put(s.start,s.pickupTo??(s.delivery?s.start+7200000:null),s.delivery?'Lieferung':'Selbstabholung')
    if(s.party!=null)put(s.party,null,'Beginn der Feier')
    put(s.backFrom??s.end,s.plan?s.end:s.collection?windowEnd(s):null,s.collection?'Abholung beim Kunden':'Rückgabe')
    if(s.ready>windowEnd(s)) put(windowEnd(s),s.ready,'Puffer · Nachbereitung')
  }
  return events.sort((a,b)=>a.at-b.at).map(e=>e.html).join('')||'<p>Für diesen Tag sind keine Zeiten eingetragen.</p>'
}
function listing(orders,now){
  return orders.map(o=>{
    const [tone,label]=status(o,now)
    const description=o.slot?.plan?full(dayOf(o.slot.start))+' · '+esc(o.slot.plan.pickup)+' · '+state(o):o.slot?stamp(o.slot.start)+' · '+state(o):'Wunsch · '+requested(o)
    const due=pending(o)&&deadline(o)
    return `<button class="order-link" data-open="${ref(o)}"><span>${caption(o)}
      <small>${description}</small>
      ${due?`<small class="review-due">Prüffrist · ${stamp(due)}</small>`:''}</span>
      <span class="badge ${tone}">${label}</span></button>`
  }).join('')
}
export function plan({day,orders,outsidePending=[],blocks,rights,now,sharedFans={}}){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) day=dayOf(now)
  const index=(new Date(day+'T12:00Z').getUTCDay()+6)%7
  const dates=weekdays.map((_,i)=>shift(day,i-index))
  const sorted=[...orders].sort((a,b)=>firstDay(a).localeCompare(firstDay(b))||
    (a.slot&&b.slot?a.slot.start-b.slot.start:Number(!!a.slot)-Number(!!b.slot)))
  // The range projection belongs to this grid, not the order or its history.
  const grid=sorted.map(o=>Object.hasOwn(sharedFans,o.ref)?{...o,sharedFans:sharedFans[o.ref]}:o)
  const waiting=[...sorted,...outsidePending].filter(pending).sort((a,b)=>deadline(a)-deadline(b)||firstDay(a).localeCompare(firstDay(b)))
  const canPlan=rights.includes('plan')
  const issues=sorted.filter(o=>['gap','late','buffer'].includes(status(o,now)[0]))
  const controls=canPlan?`<button class="primary" data-new="P" data-date="${day}">Telefonanfrage</button>
    <button data-block="new">Sperre eintragen</button>`:''
  return `<div class="row plan-intro"><div><h1>Disposition</h1>
    <p class="muted">Berliner Zeit · ${stamp(now)}${rights.every(r=>r==='read')?' · Lesemodus':''}</p></div>
    <div class="actions"><button data-inquiries>Anfragen</button>${controls}<button data-reload>Aktualisieren</button></div></div>
    <section class="panel"><div class="week-switch">
      <div class="jump">${move(shift(day,-7),'‹','Vorige Woche')}<h2>${short(dates[0])} – ${full(dates[6])}</h2>
      ${move(shift(day,7),'›','Nächste Woche')}</div>
      <div class="jump"><button class="today" data-day="${dayOf(now)}">Heute</button>
      ${dateField(day,'Datum wählen',{jump:true})}</div></div>
      ${calendar(dates,day,grid,blocks,canPlan,now)}
      ${canPlan?'<small>Mit + eine Telefonanfrage starten. Die Vorschau prüft die Verfügbarkeit.</small>':''}
      <div class="legend">${Object.entries({...(sorted.some(pending)?{unplanned:'Termin offen'}:{}),hold:'Vorgemerkt',booked:'Gebucht',block:'Gesperrt',gap:'Engpass oder Konflikt',
      late:'Rückgabe offen oder Bestand gebunden',buffer:'Puffer oder Prüfung'}).map(([tone,title])=>'<span class="'+tone+'">'+title+'</span>').join('')}</div>
    </section>
    ${waiting.length?`<section class="panel open-dates"><h2>Offene Termine · ${waiting.length}</h2>
      <p class="muted">Für diese Vorgänge sind die Übergabezeiten noch offen.</p>
      ${listing(waiting,now)}</section>`:''}
    ${issues.length?`<details class="panel"><summary>Offene Punkte · ${issues.length}</summary>${listing(issues,now)}</details>`:''}
    <section class="panel day-list"><div class="row"><h2>Tagesablauf · ${weekdays[index]}, ${full(day)}</h2>
      <div class="actions">${move(shift(day,-1),'‹','Voriger Tag')}${move(shift(day,1),'›','Nächster Tag')}</div></div>
      ${agenda(day,sorted,blocks)}</section>
    <details class="panel"><summary>Alle Vorgänge dieser Woche · ${sorted.length}</summary>
      ${listing(sorted,now)||'<p>Noch keine Vorgänge.</p>'}</details>`
}
