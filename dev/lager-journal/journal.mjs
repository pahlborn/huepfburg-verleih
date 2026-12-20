import {attach} from './links.mjs'
import {initLocal} from './schema.mjs'
import {readValues,change} from './values.mjs'
import {midnight} from '../lager/berlin.mjs'
import {DatabaseSync} from 'node:sqlite'
import {isDeepStrictEqual} from 'node:util'
import {catalog as reference} from '../lager/catalog.mjs'
import {check,date,validateRule,inspect,usage,status,reminders} from './inspection.mjs'

const grants=new Map(Object.entries({
  article:'catalog',edit:'catalog',inventory:'catalog',place:'stock',split:'stock',
  expected:'stock',zero:'stock',in:'stock',out:'stock',correction:'stock',state:'stock',
  use:'stock',hireUse:'dispatch',undoHire:'dispatch',inspect:'inspection'
}))
const text=x=>typeof x==='string' && x.length && x.trim()===x
const units=x=>Number.isSafeInteger(x) && x>0
const sum=list=>list.reduce((n,x)=>n+x.qty,0)
const needReason=e=>check(text(e.reason),'Bitte einen Grund angeben.')
function optionalText(value,max) {
  check(value==null || (text(value) && value.length<=max && !value.includes('\0')),
    'Optionale Angaben prüfen (Textlänge oder Leerzeichen).')
}
function inventory(parts,p,number) {
  check(text(number) && !parts.some(other=>other!==p && other.inventory===number),
    'Inventarnummer fehlt oder ist bereits vergeben.')
  p.inventory=number
}
function place(p,locations) {
  check(Array.isArray(locations) && locations.every(l=>text(l.site) && text(l.place) && units(l.qty)) &&
    sum(locations)<=p.qty,'Die Lagerplatzmengen müssen in den vorhandenen Bestand passen.')
  p.locations=locations.map(({site,place,qty})=>({site,place,qty}))
}
function master({articles,bulkDue},a,e,parts) {
  const f=e.fields
  check(f && typeof f==='object' && Object.keys(f).every(k=>
    ['barcode','manufacturer','note','assignments','bookingRole','number','name','mode','unit','kind','inspection','rentCents','depositCents','exchangeGroup','target','minimum'].includes(k)),
    'Unbekanntes oder fehlendes Stammdatenfeld.')
  optionalText(f.barcode,60)
  optionalText(f.manufacturer,70)
  optionalText(f.note,500)
  if(f.assignments!==undefined){
    const used=new Set()
    check(Array.isArray(f.assignments),'Zuordnungen prüfen.')
    for(const entry of f.assignments){
      check(entry && typeof entry==='object' &&
        Object.keys(entry).every(k=>['type','id','qty','purpose','compatibleOnly'].includes(k)) &&
        (entry.type==='set'?['S1','S2','noise'].includes(entry.id):entry.type==='model'&&['M','P','C'].includes(entry.id)) &&
        units(entry.qty)&&text(entry.purpose)&&entry.purpose.length<=255&&typeof entry.compatibleOnly==='boolean',
        'Zuordnung, Menge und Zweck prüfen.')
      check(!used.has(entry.id),'Doppelte Zuordnung.')
      used.add(entry.id)
    }
  }
  const next={...a,...f,id:e.articleId}
  check([next.number,next.name,next.unit,next.kind].every(text) && ['bulk','single'].includes(next.mode),
    'Artikelnummer, Name, Einheit, Artikelart und Bestandsführung prüfen.')
  check(!articles.some(x=>x!==a && x.number===next.number),'Artikelnummer bereits vergeben.')
  check([next.rentCents,next.depositCents].every(v=>v==null || (Number.isSafeInteger(v) && v>=0)),
    'Mietpreis und Kaution bitte in ganzen Cent angeben.')
  check([next.target,next.minimum].every(n=>n==null || (Number.isSafeInteger(n) && n>=0)),
    'Soll- und Mindestbestand müssen ganze Mengen ab null sein.')
  validateRule(next.inspection,next.mode)
  if (!a) return articles.push(next)
  check(!parts.length || (a.mode===next.mode && a.unit===next.unit),
    'Bestandsführung und Einheit vorhandener Positionen dürfen sich nicht ändern.')
  const policy=({reminders,...rest}={})=>rest
  if (!isDeepStrictEqual(policy(a.inspection ?? {}),policy(next.inspection ?? {}))) {
    bulkDue.delete(a.id)
    // Retire the old schedule without lifting a pending release check.
    for (const p of parts) {
      if (next.inspection) p.needsCheck=true
      p.due=null
      delete p.uses
    }
  }
  Object.assign(a,next)
}

export function apply(s,e) {
  const {kind,articleId:id,part,qty}=e
  const a=s.articles.find(x=>x.id===id)
  const parts=s.parts.filter(p=>p.articleId===id)
  check(kind==='article' ? !a : a,'Artikel-ID fehlt oder ist schon vergeben.')
  if (kind==='article' || kind==='edit') return master(s,a,e,parts)
  const single=a.mode==='single'
  const p=parts.find(x=>x.id===part)
  if (kind==='zero') {
    check(!parts.some(x=>x.qty),'Vorhandenen Bestand über eine Bewegung korrigieren.')
    s.known.add(id)
    return
  }
  if (kind==='expected') {
    check(units(qty),'Erwartete Menge prüfen.')
    s.expected.push({id:e.id,articleId:id,qty,date:e.date,expectedAt:date(e.expectedAt)})
    return
  }
  if (kind==='inspect') {
    check(single ? p?.qty===1 : part===null,'Prüfung je Exemplar oder für den gesamten Mengenbestand erfassen.')
    // Returning to ready never substitutes for the subsequent control.
    const eligible=(single?[p]:parts).filter(x=>x.qty>0 && x.state==='ready')
    // Older journals could record a check while every target was under
    // repair or defective. Keep the event on disk, never use it as proof.
    if (!eligible.length && (single?[p]:parts).some(x=>x.qty>0 && ['repair','defect'].includes(x.state))) {
      s.exceptions.set(e.id,'Prüfung erst nach Ende der Reparatur oder Behebung des Defekts möglich.')
      return
    }
    // A returning lot can carry an obsolete date, even if it is the only one left.
    const result=inspect(a,eligible,e,single?p.due:s.bulkDue.get(id))
    // A due date submitted with a check is an assertion, never the source
    // of the next cycle. Old journals may contain the order-dependent date.
    if (e.due!==undefined && e.due!==result.due)
      s.exceptions.set(e.id,'Fälligkeit passt nicht zum Prüfverfahren.')
    if (!single && result.result==='pass') s.bulkDue.set(id,result.due)
    s.inspections.push(result)
    return
  }
  check(text(part),'Positions-ID fehlt.')
  if (kind==='in' || (kind==='correction' && !p)) {
    needReason(e)
    check(!s.parts.some(x=>x.id===part) && units(qty) && (!single || qty===1),
      'Neue Position mit eindeutiger ID und positiver Menge erforderlich.')
    check(single || e.inventory===undefined,'Mengenartikel haben keine Einzelnummer.')
    const entry={articleId:id,id:part,qty,bought:date(e.bought ?? e.date),state:'ready',locations:[]}
    check(entry.bought<=e.date,'Einkauf liegt nach dem Zugang.')
    if(e.needsCheck===true) entry.needsCheck=true
    if (single) inventory(s.parts,entry,e.inventory)
    if (e.locations) place(entry,e.locations)
    if (e.expectedId!==undefined) {
      const expected=s.expected.find(x=>x.id===e.expectedId && x.articleId===id)
      check(expected && expected.qty>=qty,'Zugang und angekündigte Restmenge abgleichen.')
      expected.qty-=qty
    }
    s.parts.push(entry)
    s.known.add(id)
  } else {
    check(p && (p.qty>0 || kind==='correction'),'Position fehlt oder ist nicht mehr im Bestand.')
    if (kind==='inventory') {
      check(single,'Inventarnummern sind nur für Einzelstücke vorgesehen.')
      return inventory(s.parts,p,e.number)
    }
    if (kind==='place') return place(p,e.locations)
    if (kind==='split') {
      check(!single && units(qty) && qty<p.qty && text(e.newPart) && !s.parts.some(x=>x.id===e.newPart),
        'Teilmenge oder neue Positions-ID prüfen.')
      const child={...p,id:e.newPart,qty,origin:p.id,locations:[]}
      p.qty-=qty
      place(p,e.remainingLocations ?? p.locations)
      place(child,e.locations ?? [])
      s.parts.push(child)
      return
    }
    if (kind==='state') {
      needReason(e)
      check(['ready','defect','repair','lost','retired'].includes(e.state),'Zustand unbekannt.')
      if (e.plannedEnd!=null) date(e.plannedEnd)
      if (e.state!=='ready') p.needsCheck=true
      p.state=e.state
      p.plannedEnd=e.plannedEnd ?? null
      return
    }
    // A fault after handover cannot undo the documented issue. Only the
    // dispatch transaction may record this usage during a damaged return.
    if(kind==='undoHire') {
      check(single && a.inspection?.uses && p.uses===e.after && (p.last??null)===e.last &&
        (p.needsCheck??false)===e.needsCheck,'Nutzung nach Folgeprüfung nicht rücksetzbar.')
      if(e.previous==null) delete p.uses
      else p.uses=e.previous
      if(!e.previousCheck) delete p.needsCheck
      return
    }
    if (kind==='hireUse') {
      check(single && e.issued===true && e.start>=p.bought,'Ausgabebeleg prüfen.')
      return usage(p,a.inspection,e)
    }
    if (kind==='use') {
      check(!e.issued || (p.state==='ready' && e.start>=p.bought),'Ausgabe und Positionszustand prüfen.')
      return usage(p,a.inspection,e)
    }
    check(['correction','out'].includes(kind),'Unbekannte Bewegung.')
    needReason(e)
    check(Number.isSafeInteger(qty) && qty!==0 && (kind!=='out' || qty<0) &&
      Number.isSafeInteger(p.qty+qty) && p.qty+qty>=0 && (!single || p.qty+qty<=1),
      'Bewegung ergibt eine unzulässige Bestandsmenge.')
    if (qty>0) {
      // Keep any already inspected remainder separate from new stock.
      if (p.qty>0 && p.result==='pass') throw Error('Zusatzmenge bitte als eigene Position korrigieren.')
      p.needsCheck=true
    }
    p.qty+=qty
    place(p,e.locations ?? (p.qty===0?[]:p.locations))
  }
  optionalText(e.reference,160)
  optionalText(e.note,500)
  s.movements.push({id:e.id,articleId:id,part,date:e.date,kind,qty,reason:e.reason,
    ...e.reference!=null&&{reference:e.reference},...e.note!=null&&{note:e.note}})
}

export function openJournal(path,rights={}) {
  const acl=new Map(Object.entries(rights).map(([actor,areas])=>[actor,new Set(areas)]))
  const db=path?.dialect==='innodb' || path instanceof DatabaseSync ? path : new DatabaseSync(path)
  if(db.dialect!=='innodb') db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL,
      effective TEXT NOT NULL, actor TEXT NOT NULL, recorded TEXT NOT NULL, body TEXT NOT NULL);`)
  initLocal(db)
  const insert=db.prepare('INSERT INTO events(id,effective,actor,recorded,body) VALUES(?,?,?,?,?)')
  const prior=db.prepare('SELECT body FROM events WHERE id=?')
  const version=()=>db.prepare('SELECT COALESCE(MAX(seq),0) AS n FROM events').get().n
  return {
    version,
    write(actor,input) {
      return this.batch(actor,[input],false,created=>created)
    },
    // Validate and render the complete result before committing any change.
    batch(actor,inputs,simulate,render,expectedVersion) {
      check(Array.isArray(inputs) && inputs.length>0 && inputs.length<=100,'Bitte Änderungen angeben.')
      const ids=new Set()
      // A dispatch return and the corresponding usage belong to one transaction.
      const nested=db.isTransaction
      db.exec(nested?'SAVEPOINT journal_batch':'BEGIN IMMEDIATE')
      try {
        // Compare inside the same writer lock, but allow an exact replay even
        // after another successful edit. Rolled back previews never count.
        const current=simulate||expectedVersion!==undefined?version():undefined
        let added=0
        for (const input of inputs) {
          const body=JSON.stringify(input)
          const e=JSON.parse(body)
          if(e.equipment!==undefined) check(['inventory','in'].includes(e.kind)&&acl.get(actor)?.has('catalog'),'Keine Schreibberechtigung für Zuordnungen.')
          check(grants.has(e.kind) && acl.get(actor)?.has(grants.get(e.kind)),'Keine Schreibberechtigung für diesen Bereich.')
          check(text(e.id) && !ids.has(e.id) && text(e.articleId) && !Object.hasOwn(Object.prototype,e.articleId),
            'Ungültige Meldungs- oder Artikel-ID.')
          ids.add(e.id)
          date(e.date)
          const previous=prior.get(e.id)
          if (previous) check(isDeepStrictEqual(JSON.parse(previous.body),e),'Meldungs-ID mit abweichenden Daten bereits vorhanden.')
          else {
            // Validate dates even when the requested snapshot predates the event.
            midnight(e.date)
            if (e.bought!=null) midnight(date(e.bought))
            insert.run(e.id,e.date,actor,new Date().toISOString(),body)
            added++
          }
        }
        check(!added || added===inputs.length,'Meldungs-ID bereits in einer anderen Änderung verwendet.')
        // Old journals contain only individual entries. Record membership
        // inside the same transaction, leaving old files untouched on reads.
        const first=inputs[0].id
        if (added && inputs.length>1) {
          if(db.dialect!=='innodb') db.exec(`CREATE TABLE IF NOT EXISTS batch_members(
            id TEXT PRIMARY KEY, first_id TEXT NOT NULL, position INTEGER NOT NULL, size INTEGER NOT NULL)`)
          const member=db.prepare('INSERT INTO batch_members VALUES(?,?,?,?)')
          inputs.forEach(({id},index)=>member.run(id,first,index,inputs.length))
        }
        if (!added) {
          const grouped=db.dialect==='innodb' || db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='batch_members'").get()
          const member=grouped && db.prepare('SELECT * FROM batch_members WHERE id=?')
          inputs.forEach(({id},index)=>{
            const old=member?.get(id)
            check(old ? old.first_id===first && old.position===index && old.size===inputs.length : inputs.length===1,
              'Meldungs-ID gehört zu einem anderen Vorgang. Bitte den vollständigen Vorgang unverändert wiederholen.')
          })
        }
        if(added && expectedVersion!==undefined && current!==expectedVersion)
          throw Object.assign(Error('Der Bestand wurde inzwischen geändert. Bitte neu laden.'),{code:'CONFLICT'})
        if (added) for(const e of [...inputs].sort((a,b)=>a.date.localeCompare(b.date))) change(db,JSON.parse(JSON.stringify(e)),apply)
        const result=render(added>0,current)
        if (nested) {
          if (simulate) db.exec('ROLLBACK TO journal_batch')
          db.exec('RELEASE journal_batch')
        } else db.exec(simulate?'ROLLBACK':'COMMIT')
        return result
      } catch (error) {
        db.exec(nested?'ROLLBACK TO journal_batch; RELEASE journal_batch':'ROLLBACK')
        throw error
      }
    },
    changeDates(start,end) {
      return db.prepare('SELECT DISTINCT on_day AS effective FROM lag_master WHERE on_day>? AND on_day<=? ORDER BY on_day')
        .all(date(start),date(end)).map(row=>row.effective)
    },
    snapshot(asOf,history=true) {
      const s=readValues(db,date(asOf),history)
      const catalog=attach(db,s,asOf,{...structuredClone(reference),articles:s.articles})
      const stock=Object.fromEntries([...s.known].map(id=>[id,[]]))
      const locations=[]
      for (const {articleId,locations:places,...p} of s.parts) {
        if (!p.qty) continue
        const rule=s.articles.find(a=>a.id===articleId).inspection
        stock[articleId].push({...p,checkStatus:status(p,rule,asOf),reminders:reminders(p,rule)})
        for (const place of places) locations.push({articleId,part:p.id,...place})
      }
      return {catalog,
        scenario:{asOf,stock,expected:s.expected},locations,movements:s.movements,inspections:s.inspections}
    },
    close:()=>db.close()
  }
}
