export const roles={M:'Mini-Zirkus',bag:'Transporttasche',fan:'Gebläse'}
export const supported=a=>a.mode==='single' && Object.hasOwn(roles,a.bookingRole)
function ensure(ok,field,message){
  if(!ok) throw Object.assign(Error(message),{field})
}
function numeric(raw,key,price=false){
  if(!raw) return null
  const valid=price?/^\d+(?:[.,]\d{1,2})?$/:/^\d+$/
  const [whole,fraction='']=raw.split(/[.,]/)
  const n=price?Number(whole+fraction.padEnd(2,'0')):Number(raw)
  ensure(valid.test(raw)&&Number.isSafeInteger(n),key,price?'Bitte einen gültigen Eurobetrag angeben.':'Bitte eine ganze Zahl ab null angeben.')
  return n
}

// A single, immutable batch. No inferred role, equipment or inspection events.
export function draft(data,a,p,form){
  const articles=data.catalog.articles
  const date=data.scenario.asOf
  const value=k=>String(form.get(k)??'').trim()
  const role=a?.bookingRole||value('bookingRole')
  ensure(Object.hasOwn(roles,role),'bookingRole','Bitte die Verwendung wählen.')
  ensure(!articles.some(x=>x.id!==a?.id && x.bookingRole===role),'bookingRole',
    'Verwendung bereits vorhanden. Bitte den vorhandenen Artikel öffnen.')
  const articleId=a?.id??crypto.randomUUID()
  const events=[]
  const add=event=>events.push({...event,id:crypto.randomUUID(),articleId,date})
  const fields={name:value('name'),number:value('number'),kind:value('kind')||roles[role]}
  ensure(fields.name,'name','Bitte die Bezeichnung eingeben.')
  ensure(fields.number,'number','Bitte die Artikelnummer eingeben.')
  ensure(!articles.some(x=>x.id!==a?.id && x.number===fields.number),'number','Diese Artikelnummer besteht bereits. Bitte den Artikel öffnen.')
  if(!a) Object.assign(fields,{unit:value('unit'),mode:'single'})
  if(!a?.bookingRole) fields.bookingRole=role
  for(const k of ['barcode','manufacturer','note']) fields[k]=value(k)||null
  for(const k of ['minimum','target','depositCents','rentCents']) fields[k]=numeric(value(k),k,k.endsWith('Cents'))
  if(!a && value('inspection')==='months'){
    const months=numeric(value('months'),'months')
    ensure(months>0 && months<=1200,'months','Bitte ein gültiges Prüfintervall angeben.')
    fields.inspection={months}
  }
  for(const k of Object.keys(fields)) if((a?.[k]??null)===fields[k]) delete fields[k]
  if(Object.keys(fields).length) add({kind:a?'edit':'article',fields})
  const qty=p?1:numeric(value('qty'),'qty')
  ensure(qty===0||qty===1,'qty','Bitte 0 oder 1 Stück eintragen.')
  const site=value('site'),place=value('place')
  ensure(!!site===!!place,site?'place':'site','Lagerort und Lagerplatz bitte gemeinsam angeben.')
  const locations=site?[{site,place,qty:1}]:[]
  if(!qty){
    ensure(!site&&!value('inventory')&&!value('reference')&&!value('movementNote'),'qty','Für Positionsangaben bitte ein Stück erfassen.')
    if(!a || !data.scenario.stock[articleId]) add({kind:'zero'})
  }else{
    const inventory=value('inventory')
    ensure(inventory,'inventory','Bitte die Inventarnummer eingeben.')
    ensure(!Object.values(data.scenario.stock).flat().some(x=>x.id!==p?.id&&x.inventory===inventory),
      'inventory','Die Inventarnummer ist bereits vergeben.')
    const equipment=[...(p?.equipment??[])]
    if(role!=='M'){
      const key='M-'+role
      ensure(form.has('fit'),'fit','Bitte die Passung zu Mini-Zirkus ausdrücklich bestätigen.')
      if(!equipment.includes(key)) equipment.push(key)
    }
    const assign=equipment.length!==(p?.equipment?.length??0)
    if(!p){
      ensure(!(data.scenario.stock[articleId]?.length),'inventory','Vorhandenes Einzelstück auswählen.')
      add({kind:'in',qty,part:crypto.randomUUID(),reason:value('reason')||'Erstbestand',inventory,locations,needsCheck:true,
        ...equipment.length&&{equipment},reference:value('reference')||null,note:value('movementNote')||null})
    }else{
      if(p.inventory!==inventory||assign) add({kind:'inventory',part:p.id,number:inventory,...assign&&{equipment}})
      const old=data.locations.filter(l=>l.part===p.id&&l.articleId===articleId)
      if(old.length<=1 && ((old[0]?.site??'')!==site||(old[0]?.place??'')!==place))
        add({kind:'place',part:p.id,locations})
    }
  }
  ensure(events.length,'name','Keine Änderungen zum Speichern.')
  ensure(Number.isSafeInteger(data.stockVersion),'name','Bitte den Bestand neu laden.')
  return {events,stockVersion:data.stockVersion}
}
