import {link} from './links.mjs'
import {insert} from './schema.mjs'
import {check} from './inspection.mjs'

const bit=v=>v==null?null:Number(v)
const optional=(obj,key,v)=>{if(v!=null)obj[key]=v}
const put=(db,name,row)=>db.prepare(insert('lag_'+name,row)).run(...row.map(x=>x??null))
function current(db,table,day) {
  return db.prepare('SELECT t.* FROM lag_'+table+' t JOIN (SELECT article,MAX(on_day) AS d FROM lag_master WHERE on_day<=? GROUP BY article) m ON m.article=t.article AND m.d=t.on_day'+
    (table==='master'?' JOIN lag_article a ON a.article=t.article ORDER BY a.created_idx':['place','reminder','stock'].includes(table)?' ORDER BY t.idx':'')).all(day)
}

export function readValues(db,day,history=false) {
  const s={articles:[],parts:[],known:new Set(),exceptions:new Map(),bulkDue:new Map(),expected:[],movements:[],inspections:[]}
  for(const r of current(db,'master',day)) {
    const a={id:r.article,number:r.number_id,name:r.label,kind:r.category,mode:r.tracking,unit:r.unit_name}
    for(const [key,value] of Object.entries({rentCents:r.rent,depositCents:r.deposit,target:r.target_qty,minimum:r.minimum_qty,exchangeGroup:r.exchange_name,
      barcode:r.barcode,manufacturer:r.manufacturer,note:r.article_note})) optional(a,key,value)
    if(r.policy==='free') a.inspection=null
    if(r.policy==='rule') {
      const rule=a.inspection={}
      for(const [key,value] of Object.entries({days:r.rule_days,months:r.months_n,uses:r.uses_n,count:r.counter})) optional(rule,key,value)
      if(r.fixed_cycle!=null) rule.fixed=!!r.fixed_cycle
      if(r.allowed!=null) rule.fixedAllowed=!!r.allowed
      if(r.custom_notice) rule.reminders=[]
    }
    if(r.known) s.known.add(a.id)
    if(r.bulk_due) s.bulkDue.set(a.id,r.bulk_due)
    s.articles.push(a)
  }
  for(const table of ['set_use','product_use']){
    for(const r of current(db,table,day)){
      const a=s.articles.find(x=>x.id===r.article)
      a.assignments??=[]
      a.assignments.push({type:r.offer?'set':'model',id:r.offer??r.model,qty:r.qty,
        purpose:r.description,compatibleOnly:!!r.compatible})
    }
  }
  for(const r of current(db,'reminder',day)) s.articles.find(a=>a.id===r.article).inspection.reminders.push(r.days_n)
  const origins=new Map(db.prepare('SELECT part,origin FROM lag_part WHERE origin IS NOT NULL').all().map(r=>[r.part,r.origin]))
  for(const r of current(db,'stock',day)) {
    const p={id:r.part,articleId:r.article,qty:r.qty,bought:r.bought,state:r.condition_id,locations:[]}
    for(const [key,value] of Object.entries({origin:origins.get(r.part),inventory:r.inventory,plannedEnd:r.planned_end,
      last:r.last_day,result:r.result_id,uses:r.used_n})) optional(p,key,value)
    if(r.result_id||r.due_day) p.due=r.due_day
    if(r.needs_check) p.needsCheck=true
    s.parts.push(p)
  }
  for(const r of current(db,'place',day)) s.parts.find(p=>p.id===r.part).locations.push({site:r.site,place:r.place_name,qty:r.qty})
  for(const r of current(db,'expected',day)) s.expected.push({id:r.id,articleId:r.article,qty:r.qty,date:r.reported,expectedAt:r.arrival})
  if(history) {
    const rows=name=>db.prepare('SELECT r.* FROM lag_'+name+' r JOIN events e ON e.id=r.id WHERE r.on_day<=? ORDER BY r.on_day,e.seq').all(day)
    for(const r of rows('movement')) s.movements.push({id:r.id,articleId:r.article,part:r.part,date:r.on_day,kind:r.kind,qty:r.qty,reason:r.reason,
      ...r.document_ref!=null&&{reference:r.document_ref},...r.movement_note!=null&&{note:r.movement_note}})
    for(const r of rows('inspection')) s.inspections.push({articleId:r.article,part:r.part,date:r.on_day,result:r.result_id,due:r.due_day})
  }
  return s
}

function save(db,s,id,day) {
  const a=s.articles.find(a=>a.id===id)
  if(a.assignments?.length){
    // A fixed component already occupies this target in the article form.
    // Validate the effective assignment also on later affected master days.
    const role=db.prepare(`SELECT purpose FROM lag_assignment WHERE article=? AND on_day=(
      SELECT MAX(on_day) FROM lag_links WHERE on_day<=?)`).get(id,day)?.purpose
    const target=['mat','wind','vest'].includes(role)?'S1':role
    check(!a.assignments.some(x=>x.id===target),'Set oder Burg bereits durch die Stückliste zugeordnet.')
  }
  const rule=a.inspection
  const parts=s.parts.filter(p=>p.articleId===id)
  for(const table of ['set_use','product_use','place','stock','reminder','expected','master'])
    db.prepare('DELETE FROM lag_'+table+' WHERE article=? AND on_day=?').run(id,day)
  put(db,'master',[id,day,a.number,a.name,a.kind,a.unit,a.mode,a.exchangeGroup,a.rentCents,a.depositCents,a.target,a.minimum,
    Number(s.known.has(id)),rule===undefined?'unknown':rule===null?'free':'rule',rule?.days,rule?.months,rule?.uses,rule?.count,
    bit(rule?.fixed),bit(rule?.fixedAllowed),Number(!!rule?.reminders),s.bulkDue.get(id),a.barcode,a.manufacturer,a.note])
  for(const x of a.assignments??[]){
    const set=x.type==='set'
    put(db,set?'set_use':'product_use',[id,day,x.id,set?1:3,x.qty,x.purpose,bit(x.compatibleOnly)])
  }
  rule?.reminders?.forEach((days,i)=>put(db,'reminder',[id,day,i,days]))
  for(const [idx,p] of parts.entries()) {
    put(db,'stock',[id,day,p.id,idx,p.qty,p.bought,p.inventory,p.state,p.plannedEnd,bit(p.needsCheck),p.last,p.result,p.due,p.uses])
    p.locations.forEach((l,i)=>put(db,'place',[id,day,p.id,i,l.site,l.place,l.qty]))
  }
  for(const x of s.expected) if(x.articleId===id) put(db,'expected',[id,day,x.id,x.qty,x.date,x.expectedAt])
}

// Apply only the incoming command. A backdated quantity delta also changes
// later balances. Never silently invalidate a later inspection or split.
export function change(db,e,apply,legacy=false) {
  const {articleId:id,date:day,kind}=e
  if(kind==='split'||(e.qty<0&&['out','correction'].includes(kind)))
    if(db.prepare('SELECT 1 FROM lag_line WHERE part=? AND (issued>cleared OR (packed_ms IS NOT NULL AND issued=0)) LIMIT 1').get(e.part))
      throw Object.assign(Error('Offene Ausgabe zuerst zurücknehmen und freigeben.'),{code:'CONFLICT'})
  if(e.qty<0&&['out','correction'].includes(kind))
    check(!db.prepare(`SELECT 1 FROM lag_equipment q JOIN lag_override o
      ON o.article=q.article AND o.target_id=q.part AND o.on_day=q.on_day AND o.field_id='equipment'
      WHERE q.article=? AND q.part=? AND q.on_day>? LIMIT 1`).get(id,e.part,day),
      'Spätere Einzelzuordnung vor Rückdatierung prüfen.')
  const s=readValues(db,day)
  const before=structuredClone(s)
  apply(s,e)
  if(!legacy) for(const message of s.exceptions.values()) check(false,message)
  if(kind==='article') put(db,'article',[id,db.prepare('SELECT COUNT(*) AS n FROM lag_article').get().n])
  for(const p of s.parts) if(!before.parts.some(x=>x.id===p.id)) put(db,'part',[p.id,id,p.origin])
  for(const x of s.movements) put(db,'movement',[e.id,id,e.part,day,kind,x.qty,x.reason,x.reference,x.note])
  for(const x of s.inspections) put(db,'inspection',[e.id,id,e.part,day,x.result,x.due])
  link(db,e,s.articles.find(a=>a.id===id))
  save(db,s,id,day)
  // Explicit field boundaries distinguish a later edit to the same value
  // from a carried value on a day when another property changed.
  const fields=kind==='edit'?Object.keys(e.fields):[kind,...e.locations&&kind!=='place'?['place']:[]]
  if(e.equipment!==undefined||e.qty<0) fields.push('equipment')
  const target=e.part??''
  for(const key of fields) {
    if(!db.prepare('SELECT 1 FROM lag_override WHERE article=? AND on_day=? AND target_id=? AND field_id=?').get(id,day,target,key))
      put(db,'override',[id,day,target,key])
  }
  const pending=new Set(fields)
  const later=db.prepare('SELECT DISTINCT on_day FROM lag_master WHERE on_day>? ORDER BY on_day').all(day)
  for(const {on_day:d} of later) {
    const next=readValues(db,d)
    if(db.prepare('SELECT 1 FROM lag_master WHERE article=? AND on_day=?').get(id,d)) {
      for(const row of db.prepare('SELECT field_id FROM lag_override WHERE article=? AND on_day=? AND target_id=?').all(id,d,target))
        pending.delete(row.field_id)
      const old=before.parts.find(p=>p.id===e.part)
      const part=next.parts.find(p=>p.id===e.part)
      if(old&&part&&['out','correction'].includes(kind)) {
        const a=next.articles.find(a=>a.id===id)
        part.qty+=e.qty
        check(part.qty>=0&&Number.isSafeInteger(part.qty)&&(a.mode!=='single'||part.qty<=1)&&
          part.locations.reduce((n,x)=>n+x.qty,0)<=part.qty,'Rückdatierung verletzt einen späteren Bestand.')
        if(e.qty>0 && (!part.last||part.last<day)) part.needsCheck=true
      } else if(pending.has(kind)||kind==='edit'&&pending.size) {
        check(!next.parts.some(p=>p.articleId===id && p.last>=d && (!e.part||e.part===p.id)),
          'Rückdatierung würde eine spätere Prüfung verändern.')
        check(['in','expected','inventory','place','state','edit'].includes(kind),
          'Spätere Änderung vor Rückdatierung prüfen.')
        const patch=kind==='edit'?{...e,fields:Object.fromEntries(Object.entries(e.fields).filter(([key])=>pending.has(key)))}:e
        apply(next,patch)
      }
      save(db,next,id,d)
    }
    const numbers=next.articles.map(a=>a.number)
    const inventory=next.parts.map(p=>p.inventory).filter(Boolean)
    check(new Set(numbers).size===numbers.length&&new Set(inventory).size===inventory.length,'Nummer später bereits vergeben.')
  }
}
