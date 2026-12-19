import {esc, date as anzeigen, stateLabel} from '../shared.mjs'

const field=(key,label,value='',type='text',extra='')=>
  `<label>${label}<input type="${type}" name="${key}" value="${esc(value)}" ${extra}></label>`
const number=(key,label,value)=>field(key,label,value,'number','step="1"')
const day=(key,label,value)=>field(key,label,value,'date')
const select=(key,label,options,value)=>
  `<label>${label}<select name="${key}">${Object.entries(options).map(([v,txt])=>
    `<option value="${esc(v)}"${v===value?' selected':''}>${esc(txt)}</option>`).join('')}</select></label>`
const check=(key,label,value)=>`<label class="lf-check"><input name="${key}" type="checkbox"${value?' checked':''}>${label}</label>`
const group=(label,content)=>`<fieldset><legend>${label}</legend><div class="lf-grid">${content}</div></fieldset>`
const hint=message=>`<p>${message}</p>`
const states=Object.fromEntries(['ready','defect','repair','lost','retired'].map(k=>[k,stateLabel(k)]))
const movements={in:'Zugang',out:'Abgang',correction:'Korrektur'}
const counts={rental:'Vermietungen',day:'Miettage'}
const results={pass:'Bestanden',fail:'Nicht bestanden'}
const uid=()=>crypto.randomUUID()

function ruleFields(rule){
  const options={...(rule===undefined?{unknown:'Ungeklärt'}:{}),free:'Prüffrei',rule:'Regel festlegen'}
  return group('Prüfung',select('policy','Prüfpflicht',options,rule===null?'free':rule?'rule':'unknown')+
    `<div class="lf-grid lf-all" data-policy>`+
    select('interval','Zeitintervall',{none:'Keines',days:'Tage',months:'Monate'},rule?.days?'days':rule?.months?'months':'none')+
    number('duration','Alle wie viele Tage oder Monate?',rule?.days??rule?.months)+
    check('hasUses','Nutzungsgrenze',rule?.uses)+
    number('uses','Grenze',rule?.uses)+select('count','Zählweise',counts,rule?.count)+
    check('fixedAllowed','Prüfverfahren erlaubt festen Turnus',rule?.fixedAllowed)+
    check('fixed','Festen Turnus beibehalten',rule?.fixed)+
    field('reminders','Erinnerung in Tagen vor Fälligkeit', (rule?.reminders??[30,7,1]).join(', '))+
    '<p data-reminder>Mehrere Abstände mit Komma trennen. Leere das Feld, wenn du keine Erinnerungen möchtest.</p><p data-limits>Bei zwei Grenzen gilt die zuerst erreichte.</p>'+'</div>')
}

export const titles={
  new:'Artikel anlegen', edit:'Artikel bearbeiten', move:'Bewegung erfassen',
  inventory:'Inventarnummer und Zuordnung ändern', location:'Lagerplätze ändern', split:'Teilmenge abtrennen',
  state:'Zustand ändern', inspection:'Prüfung erfassen', use:'Nutzung erfassen',
  zero:'Nullbestand bestätigen', expected:'Zugang ankündigen'
}

export function formular(kind,ctx,root){
  const {parts=[],locations=[],asOf,articleId}=ctx
  const article=ctx.article??{}
  const single=article.mode==='single'
  const models={M:'Mini-Zirkus',P:'Partyburg',C:'Clown Standard'}
  const targets=Object.entries({...models,kit:'Grundausstattung der Burgen',S1:'Set 1',S2:'Set 2 · nur Anfrage',noise:'Schallschutz'})
  const optionsByTarget={
    M:{M:'Hüpfburg'},P:{P:'Hüpfburg'},C:{C:'Hüpfburg'},
    kit:{bag:'Transporttasche',fan:'Gebläse'},
    S1:{mat:'Fallschutzmatten',vest:'Warnwesten',wind:'Windmesser'},S2:{},noise:{noise:'Schallschutz'}
  }
  const quantities={mat:'Mini-Zirkus 5 · Partyburg 6 · Clown Standard 6',vest:'2 Stück',wind:'1 Stück',
    bag:'1 Tasche je Burg',fan:'1 Gebläse je Burg'}
  function memberships(){
    return group('Sets und Burgen',
      hint('Wähle die passenden Burgen und Sets. Die Buchung reserviert die angezeigte Stücklistenmenge. Set 2 enthält Set 1 und bleibt unverbindlich.')+
      targets.map(([id,label])=>{
        const old=article.assignments?.find(x=>x.id===id)
        const fixed=optionsByTarget[id]
        const current=Object.hasOwn(fixed,article.bookingRole)?article.bookingRole:old?'other':''
        const options={'':'Bitte wählen',...fixed,...id==='kit'?{}:{other:'Weitere Verwendung · nur Lager'}}
        return '<div class="lf-all">'+check('use-'+id,label,!!current)+
          '<div data-use="'+id+'">'+(id==='S2'?'':select('component-'+id,'Verwendungszweck',options,current))+
          '<p data-quantity="'+id+'"></p>'+
          (id==='kit'?hint('Wähle die passenden Burgen je Einzelstück beim Zugang oder über die Inventarnummer.'):
          '<div class="lf-grid" data-extra="'+id+'">'+number('amount-'+id,'Menge',old?.qty??'')+
          field('purpose-'+id,'Zweck',old?.purpose??'','text','maxlength="255"')+
          check('compatible-'+id,'Nur kompatibel',old?.compatibleOnly)+'</div>')+'</div></div>'
      }).join(''))
  }
  const accessories=['bag','fan'].includes(article.bookingRole)
  const choices=accessories?Object.entries(models).flatMap(([key,name])=>[
    [key+'-'+article.bookingRole,name],...(article.bookingRole==='fan'&&key!=='M'?[[key+'-spare',name+' · Ersatz']]:[])
  ]):[]
  const equipment=accessories?'<div class="lf-all" data-equipment>'+group('Passende Burgen',choices.map(([k,label])=>check(k,label,false)).join(''))+'</div>':''
  const position=p=>p.inventory||'Teilmenge '+(parts.indexOf(p)+1)
  const options=Object.fromEntries(parts.map(p=>[p.id,position(p)+' · '+p.qty+' '+article.unit]))
  const pick=select('part',single?'Einzelstück':'Teilmenge',options)
  const when=day('date',kind==='use'?'Letzter Miettag':kind==='inspection'?'Prüfdatum':'Datum',asOf)
  const places=field('site','Lagerort')+field('place','Lagerplatz')
  const inventory=field('inventory','Inventarnummer')
  const reason=field('reason','Grund')
  const amount=number('qty','Menge',1)
  const pending=(ctx.expected??[]).filter(e=>e.articleId===articleId&&e.qty>0)
  const distribution='<div class="lf-all" data-allocation></div>'
  const creating=kind==='new'

  function fields(){
    if(creating||kind==='edit'){
      const price=(key,label)=>field(key,label,article[key]==null?'':(article[key]/100).toFixed(2).replace('.',','),'text','inputmode="decimal"')
      return field('name','Bezeichnung',article.name)+field('number','Artikelnummer',article.number)+
        field('kind','Artikelart',article.kind??'Zubehör')+field('unit','Mengeneinheit',article.unit??'Stück')+
        select('mode','Bestandsführung',{bulk:'Menge',single:'Einzelstücke'},article.mode)+when+
        memberships()+group('Planwerte · optional',number('target','Sollbestand',article.target)+number('minimum','Mindestbestand',article.minimum)+
          hint('Planwerte ändern den Bestand nicht. Lass den Mindestbestand leer, wenn du keine Warnung möchtest.'))+
        group('Preise · optional',price('rentCents','Mietpreis in €')+price('depositCents','Kaution in €'))+
        ruleFields(article.inspection)+(creating?hint('Erfasse den ersten Zugang nach dem Anlegen als eigene Bewegung.'):'')
    }
    if(kind==='zero') return when+hint('Du bestätigst einen Bestand von null. Bereits vorhandene Mengen kannst du über eine Bewegung ändern.')
    if(kind==='expected') return when+day('expectedAt','Geplanter Eingang',asOf)+amount+hint('Erst ein bestätigter Zugang erhöht den Bestand.')
    if(kind==='move'){
      const order=pending.length?select('expectedId','Angekündigter Zugang',{'':'Ohne Ankündigung',...Object.fromEntries(
        pending.map(e=>[e.id,anzeigen(e.expectedAt)+' · '+e.qty+' '+article.unit]))}):''
      return select('movement','Bewegungsart',parts.length?movements:{in:'Zugang'})+when+pick+inventory+equipment+amount+reason+
        day('bought','Einkauf · optional')+order+places+'<p data-hint></p>'+distribution
    }
    if(kind==='state') return pick+when+select('state','Technischer Zustand',states)+reason+
      day('plannedEnd','Geplantes Reparaturende · optional')+hint('Nach der Reparatur erst den Zustand ändern und anschließend die Kontrolle erfassen.')
    if(kind==='inventory') return pick+inventory+equipment+when
    if(kind==='location') return pick+when+distribution
    if(kind==='split') return pick+when+amount+group('Lagerplatz für die neue Teilmenge · optional',places)+distribution
    if(kind==='inspection') return (single?pick:hint('Die gemeinsame Prüfung betrifft die funktionsfähigen Teilmengen.'))+
      when+select('result','Ergebnis',results)+hint('Die Prüfregel bestimmt, wann die nächste Prüfung fällig ist. Eine bestandene Prüfung behebt keinen Defekt.')
    if(kind==='use') return pick+day('start','Erster Miettag',asOf)+when+check('issued','Tatsächlich ausgegeben',true)+
      hint('Nur tatsächliche Ausgaben zählen für die Nutzungsgrenze.')
    throw Error('Unbekannter Vorgang.')
  }

  root.innerHTML='<div class="lf-grid">'+fields()+'</div>'
  const input=k=>root.querySelector('[name="'+k+'"]')
  const val=k=>input(k)?.value.trim()
  const checked=k=>input(k)?.checked
  const part=()=>parts.find(p=>p.id===val('part'))
  const show=(key,on)=>{if(input(key)) input(key).closest('label').hidden=!on}
  const currentPlaces=()=>locations.filter(l=>l.articleId===articleId&&l.part===part()?.id)
  const allocation=root.querySelector('[data-allocation]')
  let placeIndex=0

  function initPlaces(){
    const direct=kind==='location'
    allocation.innerHTML=group(direct?'Verteilung':'Lagerplätze nach der Bewegung',
      hint(direct?'Verteile die Menge auf die Lagerplätze.':'Trage die verbleibenden Mengen ein. Entferne nicht mehr belegte Plätze.')+
      '<div class="lf-all" data-list></div><button type="button" data-more>Platz hinzufügen</button>')
    const list=allocation.querySelector('[data-list]')
    function add(l={}){
      const i=placeIndex++
      list.insertAdjacentHTML('beforeend',`<div class="lf-entry lf-grid" data-place="${i}">`+
        field('site'+i,'Lagerort',l.site)+field('place'+i,'Lagerplatz',l.place)+
        number('qty'+i,'Menge',l.qty??(single?1:direct?part().qty:''))+
        '<button type="button" data-minus>Platz entfernen</button></div>')
      const row=list.lastElementChild
      row.querySelector('button').onclick=()=>{row.remove(); more.focus()}
      return input('site'+i)
    }
    const more=allocation.querySelector('[data-more]')
    more.onclick=()=>add().focus()
    const saved=currentPlaces()
    saved.forEach(add)
    if(!saved.length&&direct) add()
  }

  const extraLot=()=>val('movement')==='correction'&&!single&&Number(val('qty'))>0
  function sync(key){
    if(creating||kind==='edit'){
      if(!creating){
        input('mode').disabled=true
        input('unit').readOnly=!!parts.length
      }
      for(const [id] of targets){
        root.querySelector('[data-use="'+id+'"]').hidden=!checked('use-'+id)
        const component=id==='S2'?'other':val('component-'+id)
        const extra=root.querySelector('[data-extra="'+id+'"]')
        if(extra) extra.hidden=component!=='other'
        const note=root.querySelector('[data-quantity="'+id+'"]')
        note.hidden=!component||component==='other'
        note.textContent=quantities[component]??'1 Stück'
      }
      root.querySelector('[data-policy]').hidden=val('policy')!=='rule'
      const timed=val('interval')!=='none'
      const one=val('mode')==='single'
      show('duration',timed)
      show('hasUses',one)
      show('uses',one&&checked('hasUses'))
      show('count',one&&checked('hasUses'))
      show('fixedAllowed',timed)
      show('fixed',timed&&checked('fixedAllowed'))
      show('reminders',timed)
      root.querySelector('[data-reminder]').hidden=!timed
      root.querySelector('[data-limits]').hidden=!(timed&&one&&checked('hasUses'))
    }
    if(!key||key==='part'){
      if(kind==='inventory'){
        input('inventory').value=part().inventory
        for(const [k] of choices) input(k).checked=part().equipment?.includes(k)??false
      }
      if(kind==='state'){
        input('state').value=part().state
        input('plannedEnd').value=part().plannedEnd??''
      }
      if(allocation) initPlaces()
    }
    if(kind==='state') show('plannedEnd',val('state')==='repair')
    if(kind==='move'){
      const adding=val('movement')==='in'
      const correction=val('movement')==='correction'
      show('part',!adding&&!extraLot())
      show('inventory',single&&adding)
      if(accessories) root.querySelector('[data-equipment]').hidden=!adding
      for(const k of ['bought','expectedId']) show(k,adding)
      for(const k of ['site','place']) show(k,adding||extraLot())
      root.querySelector('[data-hint]').textContent=correction?
        (single?'Einzelstück entfernen mit −1. Verwende für ein weiteres Stück einen Zugang.':'Positive Korrekturen erhalten eine eigene Teilmenge. Für eine Verringerung ein Minuszeichen setzen.'):
        'Gib eine positive Menge ein.'
    }
    if(allocation&&kind!=='location'){
      allocation.hidden=val('movement')==='in'||currentPlaces().length<2||
        (val('movement')==='correction'&&Number(val('qty'))>0)||Math.abs(Number(val('qty')))===part()?.qty
    }
  }
  root.addEventListener('change',e=>sync(e.target.name))
  root.addEventListener('input',e=>{if(e.target.name==='qty') sync('qty')})
  sync()

  const fail=(field,message)=>{throw Object.assign(Error(message),{field})}
  const required=k=>val(k)||fail(k,'Bitte ausfüllen – '+input(k).closest('label').textContent.trim()+'.')
  const integer=(k,lower=1)=>{
    const n=Number(required(k))
    if(!Number.isSafeInteger(n)||n<lower||!n)
      fail(k,lower<0?'Bitte eine ganze Zahl ungleich null eingeben.':'Bitte eine positive ganze Zahl eingeben.')
    return n
  }
  const plan=k=>!val(k)?null:Number(val(k))===0?0:integer(k)
  const price=k=>{
    if(!val(k)) return null
    const n=Math.round(Number(val(k).replace(',','.'))*100)
    if(!/^\d+([.,]\d{1,2})?$/.test(val(k))||!Number.isSafeInteger(n))
      fail(k,'Bitte einen Betrag wie 12,50 eingeben.')
    return n
  }
  const calendar=k=>{
    const d=required(k)
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)
      fail(k,'Bitte ein gültiges Datum eingeben.')
    return d
  }
  function inspection(){
    if(val('policy')==='free') return null
    if(val('policy')==='unknown'){
      if(article.inspection!==undefined)
        fail('policy','Eine festgelegte Prüfpflicht kann nicht auf „Ungeklärt“ zurückgesetzt werden.')
      return undefined
    }
    const rule={}
    const timed=val('interval')!=='none'
    if(timed){
      rule[val('interval')]=integer('duration')
      if(checked('fixedAllowed')||article.inspection?.fixedAllowed!==undefined)
        rule.fixedAllowed=checked('fixedAllowed')
      const fixed=checked('fixedAllowed')&&checked('fixed')
      if(fixed||article.inspection?.fixed !== undefined) rule.fixed=fixed
      const offsets=val('reminders')?val('reminders').split(',').map(Number):[]
      if(offsets.some(v=>!Number.isSafeInteger(v)||v<1)) fail('reminders','Bitte positive ganze Tage mit Komma trennen.')
      rule.reminders=offsets
    }
    if(val('mode')==='single'&&checked('hasUses')){
      rule.uses=integer('uses')
      rule.count=val('count')
    }
    if(!timed&&!rule.uses) fail('interval','Bitte ein Zeitintervall oder eine zulässige Nutzungsgrenze wählen.')
    return rule
  }
  // An unchanged control must not turn a missing property into an explicit
  // default. Only send the rule if its configuration changed.
  const signature=()=>['policy','interval','duration','uses','count','reminders'].map(val)
    .concat(['hasUses','fixedAllowed','fixed'].map(checked)).join('|')
  const initialRule=signature()
  const explicitPlace=qty=>val('site')||val('place')?[{site:required('site'),place:required('place'),qty}]:[]
  function distributionFor(limit,direct=false){
    if(!limit) return []
    if(!direct&&currentPlaces().length<2){
      return currentPlaces().map(({site,place,qty})=>({site,place,qty:Math.min(qty,limit)}))
    }
    const places=Array.from(allocation.querySelectorAll('[data-place]'),row=>{
      const i=row.dataset.place
      return {site:required('site'+i),place:required('place'+i),qty:integer('qty'+i)}
    })
    if(places.reduce((n,l)=>n+l.qty,0)>limit)
      fail('qty'+allocation.querySelector('[data-place]').dataset.place,'Die Lagerplätze dürfen zusammen höchstens '+limit+' '+article.unit+' enthalten.')
    return places
  }

  return ()=>{
    const event={kind,articleId,date:calendar('date')}
    const summary=[]
    const add=(k,v)=>summary.push([k,String(v)])
    add('Datum',anzeigen(event.date))
    function assignPiece(previous=[]){
      if(!accessories) return
      const selected=choices.filter(([k])=>checked(k))
      if(selected.length!==previous.length||selected.some(([k])=>!previous.includes(k)))
        event.equipment=selected.map(([k])=>k)
      add('Passende Burgen',selected.map(([,label])=>label).join(', ')||'Keine Zuordnung')
    }
    if(!creating) add('Artikel',article.number+' · '+article.name)
    const describePlaces=(key,items)=>add(key,items.map(l=>l.qty+' × '+l.site+' · '+l.place).join(', ')||'Kein Platz zugeordnet')
    if(creating||kind==='edit'){
      const fields={name:required('name'),number:required('number'),kind:required('kind'),unit:required('unit'),
        mode:val('mode'),target:plan('target'),minimum:plan('minimum'),rentCents:price('rentCents'),depositCents:price('depositCents')}
      let role=''
      const assignments=[]
      for(const [id,label] of targets){
        if(!checked('use-'+id)) continue
        const component=id==='S2'?'other':required('component-'+id)
        if(component!=='other'){
          if(role) fail('component-'+id,'Ein Artikel kann nur eine feste Stücklistenposition belegen. Wähle für weitere Zuordnungen „Weitere Verwendung“.')
          role=component
          const bulk=['mat','vest','noise'].includes(role)
          if(bulk!==(fields.mode==='bulk')) fail('mode',bulk?'Bitte Menge wählen.':'Bitte Einzelstücke wählen.')
          add(label,optionsByTarget[id][role]+' · '+(quantities[role]??'1 Stück'))
          continue
        }
        const qty=integer('amount-'+id),purpose=required('purpose-'+id),compatibleOnly=checked('compatible-'+id)
        assignments.push({type:Object.hasOwn(models,id)?'model':'set',id,qty,purpose,compatibleOnly})
        add(label,qty+' × '+purpose+(compatibleOnly?' · Nur kompatibel':''))
      }
      if(!role) add('Buchung',assignments.length?'Keine feste Buchungszuordnung.':'Nur Lagerverwendung – keiner Buchung zugeordnet.')
      if(role!==(article.bookingRole??'')){
        fields.bookingRole=role
        if(article.bookingRole) for(const [id,label] of targets){
          const removed=optionsByTarget[id][article.bookingRole]
          if(removed) add('Stückliste lösen',label+' · '+removed)
        }
      }
      const old=article.assignments??[]
      // A pre-release import may contain both a fixed and an extra use for
      // the same target. Never silently remove a hidden extra on an edit.
      for(const x of old){
        if(checked('use-'+x.id)&&article.bookingRole&&optionsByTarget[x.id][article.bookingRole]&&
           val('component-'+x.id)!=='other')
          fail('component-'+x.id,'Doppelte Zuordnung. Prüfe zuerst die weitere Verwendung oder löse die Zuordnung ausdrücklich.')
      }
      if(old.length!==assignments.length||assignments.some(x=>!old.some(y=>y.id===x.id&&y.qty===x.qty&&
          y.purpose===x.purpose&&y.compatibleOnly===x.compatibleOnly))) {
        fields.assignments=assignments
        for(const y of old) if(!assignments.some(x=>x.id===y.id)) add('Zuordnung entfernen',targets.find(([id])=>id===y.id)[1])
      }
      const rule=inspection()
      if((creating||signature()!==initialRule)&&rule!==undefined) fields.inspection=rule
      if(!creating) for(const k of Object.keys(fields)){
        if((fields[k]??null)===(article[k]??null)&&k!=='inspection') delete fields[k]
      }
      event.kind=creating?'article':'edit'
      event.fields=fields
      add('Bezeichnung',val('name'))
      add('Artikelnummer',val('number'))
      add('Artikelart',val('kind')+' · '+val('unit')+' · '+(val('mode')==='single'?'Einzelstücke':'Menge'))
      add('Sollbestand',plan('target')??'Offen')
      add('Mindestbestand',plan('minimum')??'Keine Schwelle')
      for(const [k,label] of [['rentCents','Mietpreis'],['depositCents','Kaution']]) add(label,val(k)?val(k)+' €':'Offen')
      add('Prüfpflicht',rule===undefined?'Ungeklärt':rule===null?'Prüffrei':'Regel')
      if(rule?.days||rule?.months){
        add('Intervall',(rule.days??rule.months)+(rule.days?' Tage':' Monate'))
        add('Fester Turnus',rule.fixed?'Ja':rule.fixedAllowed?'Erlaubt, nicht aktiv':'Nicht zugelassen')
        add('Erinnerung',rule.reminders.length?rule.reminders.join(', ')+' Tage vorher':'Keine')
      }
      if(rule?.uses) add('Nutzungsgrenze',rule.uses+' '+counts[rule.count])
    } else if(kind==='zero'){
      add('Bestand','0 '+article.unit)
    } else if(kind==='expected'){
      event.expectedAt=calendar('expectedAt')
      event.qty=integer('qty')
      add('Angekündigt',event.qty+' '+article.unit+' am '+anzeigen(event.expectedAt))
    } else {
      const p=part()
      const adding=kind==='move'&&val('movement')==='in'
      const extra=extraLot()
      if(!adding&&!extra&&!(kind==='inspection'&&!single)){
        if(!p) fail('part','Bitte eine vorhandene Position wählen.')
        event.part=p.id
        add('Position',position(p))
      }
      if(kind==='move'){
        event.kind=val('movement')
        const correction=event.kind==='correction'
        event.qty=integer('qty',correction?Number.MIN_SAFE_INTEGER:1)*(event.kind==='out'?-1:1)
        if(single&&correction&&event.qty>0)
          fail('qty','Diese Inventarnummer gehört schon zu einem Einzelstück. Wähle für ein weiteres Stück „Zugang“ und vergib eine neue Inventarnummer.')
        if(single&&Math.abs(event.qty)!==1) fail('qty','Bitte genau ein Exemplar erfassen.')
        if(!adding&&event.qty < -p.qty) fail('qty','Die Position enthält nur '+p.qty+' '+article.unit+'.')
        event.reason=required('reason')
        add(movements[event.kind],(event.qty>0?'+':'')+event.qty+' '+article.unit)
        add('Grund',event.reason)
        if(adding){
          event.part=uid()
          if(single){
            event.inventory=required('inventory')
            add('Inventarnummer',event.inventory)
            assignPiece()
          }
          if(val('expectedId')){
            event.expectedId=val('expectedId')
            add('Ankündigung',input('expectedId').selectedOptions[0].textContent)
          }
          if(val('bought')) event.bought=calendar('bought')
          add('Einkauf',anzeigen(event.bought??event.date))
          event.locations=explicitPlace(event.qty)
        }else if(extra){
          event.part=uid()
          event.locations=explicitPlace(event.qty)
          add('Position','Eigene Teilmenge. Bisherige Prüfungen gelten nur für die bereits geprüfte Menge.')
        }else if(event.qty<0){
          event.locations=distributionFor(p.qty+event.qty)
        }
        if(event.locations) describePlaces('Lagerplätze',event.locations)
      } else if(kind==='inventory'){
        event.number=required('inventory')
        add('Neue Inventarnummer',event.number)
        assignPiece(p.equipment)
      } else if(kind==='state'){
        event.state=required('state')
        event.reason=required('reason')
        add('Zustand',states[p.state]+' → '+states[event.state])
        add('Grund',event.reason)
        if(event.state==='repair'&&val('plannedEnd')){
          event.plannedEnd=calendar('plannedEnd')
          add('Reparaturende geplant',anzeigen(event.plannedEnd))
        }
      } else if(kind==='location'){
        event.kind='place'
        event.locations=distributionFor(p.qty,true)
        describePlaces('Lagerplätze',event.locations)
      } else if(kind==='split'){
        event.qty=integer('qty')
        if(event.qty>=p.qty) fail('qty','Die Teilmenge muss kleiner als die vorhandene Menge sein.')
        event.newPart=uid()
        event.remainingLocations=distributionFor(p.qty-event.qty)
        event.locations=explicitPlace(event.qty)
        add('Neue Teilmenge',event.qty+' '+article.unit)
        describePlaces('Neuer Lagerplatz',event.locations)
        add('Restmenge',(p.qty-event.qty)+' '+article.unit)
        describePlaces('Restliche Lagerplätze',event.remainingLocations)
      } else if(kind==='inspection'){
        event.kind='inspect'
        if(!single){
          event.part=null
          add('Prüfumfang','Funktionsfähige Teilmengen')
        }
        event.result=val('result')
        add('Ergebnis',results[event.result])
      } else if(kind==='use'){
        event.start=calendar('start')
        event.end=event.date
        event.issued=checked('issued')
        add('Erster Miettag',anzeigen(event.start))
        add('Tatsächlich ausgegeben',event.issued?'Ja':'Nein')
      }
    }
    return {event,summary}
  }
}
