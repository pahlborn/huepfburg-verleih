// Calendar dates, independent of machine timezone and DST.
export function check(value,message) {
  if (!value) throw new Error(message)
}
export function date(value) {
  check(typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value,
    'Bitte ein gültiges Kalenderdatum eingeben.')
  return value
}
const positive=n=>Number.isSafeInteger(n) && n>0
const iso=d=>date(d.toISOString().slice(0,10))
function advance(start,rule) {
  const d=new Date(date(start))
  if (rule.days) d.setUTCDate(d.getUTCDate()+rule.days)
  else {
    const day=d.getUTCDate()
    d.setUTCMonth(d.getUTCMonth()+rule.months+1,0)
    d.setUTCDate(Math.min(day,d.getUTCDate()))
  }
  return iso(d)
}
export function validateRule(rule,mode) {
  if (rule==null) return
  const allowed=['days','months','uses','count','fixed','fixedAllowed','reminders']
  check(typeof rule==='object' && Object.keys(rule).every(k=>allowed.includes(k)) &&
    ['days','months','uses'].some(k=>positive(rule[k])) &&
    ['days','months','uses'].every(k=>!(k in rule) || positive(rule[k])) &&
    !(rule.days && rule.months),'Bitte das Prüfintervall überprüfen.')
  check(!rule.uses || mode==='single','Mengenartikel werden gemeinsam nach Zeit geprüft.')
  check(rule.uses ? ['rental','day'].includes(rule.count) : !('count' in rule),
    'Eine Nutzungsgrenze braucht die Zählweise Vermietung oder Miettag.')
  check([rule.fixed,rule.fixedAllowed].every(x=>x===undefined || typeof x==='boolean') &&
    (!rule.fixed || (rule.fixedAllowed && (rule.days || rule.months))),
    'Ein fester Turnus braucht ein dafür zugelassenes Prüfverfahren.')
  check(rule.reminders===undefined || (Array.isArray(rule.reminders) && rule.reminders.every(positive)),
    'Erinnerungsabstände müssen positive ganze Kalendertage sein.')
}

export function inspect(article,parts,event) {
  const rule=article.inspection
  const {date:when,result,part}=event
  check(parts.length && ['pass','fail'].includes(result),'Prüfbestand oder Prüfergebnis fehlt.')
  let due=null
  if (rule?.months || rule?.days) {
    const previous=parts.find(p=>p.due)?.due
    const regular=advance(when,rule)
    // Keep an already advanced cycle on a repeat inspection. A failed
    // inspection never advances a deadline or resets the usage counter.
    due=result==='fail' ? previous ?? null : regular
    if (result==='pass' && rule.fixed && previous && when<previous)
      due=previous>=regular ? previous : advance(previous,rule)
  }
  check(event.due===undefined || event.due===due,'Fälligkeit passt nicht zum Prüfverfahren.')
  for (const p of parts) {
    Object.assign(p,{last:when,result,due})
    if (result==='pass') {
      delete p.needsCheck
      if (rule?.uses) p.uses=0
    }
  }
  return {articleId:article.id,part,date:when,result,due}
}

export function usage(p,rule,event) {
  const {start,end,issued}=event
  check(date(start)<=date(end) && end===event.date && typeof issued==='boolean',
    'Bitte Ausgabe und abgeschlossenen Nutzungszeitraum prüfen.')
  if (!issued || !rule?.uses) return
  check(!p.last || start>=p.last,'Nutzung und Prüfung zeitlich trennen.')
  p.uses=(p.uses ?? 0)+(rule.count==='day' ? 1+(Date.parse(end)-Date.parse(start))/86400000 : 1)
}

// Suggestions only, no calendar connection. No projected date for a usage limit.
export function reminders(part,rule) {
  if (!part.due || !(rule?.months || rule?.days)) return []
  return [...new Set(rule.reminders ?? [30,7,1])].sort((a,b)=>b-a)
    .map(days=>iso(new Date(Date.parse(part.due)-days*86400000)))
}

export function status(p,rule,asOf) {
  if (p.result==='fail') return 'Mangel'
  if (p.needsCheck) return 'Kontrolle offen'
  if (rule===null) return 'Prüffrei'
  if (!rule || !p.last || p.result!=='pass') return 'Prüfnachweis ungeklärt'
  if (p.due && p.due<=asOf) return p.due===asOf?'Heute fällig':'Überfällig'
  if (rule.uses && p.uses>=rule.uses) return 'Nutzungsgrenze erreicht'
  return 'Geprüft'
}
