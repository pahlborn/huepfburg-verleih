import {materialLabel} from '../../material-label.mjs'
import {esc} from '../shared.mjs'

const actions={pack:'Gepackt',finishPack:'Packliste abgeschlossen',issue:'Ausgegeben',return:'Zurückgegeben',check:'Geprüft',release:'Freigegeben',correct:'Korrigiert'}
const actionLabel=h=>h.action==='check'&&h.passed===false?'Beanstandet':h.action==='correct'?`Korrektur: ${actions[h.step]??h.step??'Schritt unbekannt'}`:actions[h.action]??h.action
const timestamp=at=>Number.isFinite(at)?new Intl.DateTimeFormat('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'}).format(at)+' Uhr':''

export function materialView(data,articleId,partId){
  const entry=(data.material??[]).find(x=>x.id===articleId&&x.part===partId)
  const places=data.locations.filter(x=>x.articleId===articleId&&x.part===partId)
  const location=places.length?places.map(x=>[x.site,x.place].join(' · ')).join(', '):'Nicht zugeordnet'
  const history=entry?.history??[]
  return `<section class="material"><h2>Materialkreislauf</h2>
    <dl><div><dt>Aufenthaltsort</dt><dd>${esc(entry?.location??'Nicht bekannt')}</dd></div>
    <div><dt>Materialstatus</dt><dd>${esc(materialLabel(entry?.state)??'Nicht bekannt')}</dd></div>
    <div><dt>Erhaltener Lagerplatz</dt><dd>${esc(location)}</dd></div></dl>
    ${entry&&(entry.at!=null||entry.actor)?`<p>${[entry.at!=null?timestamp(entry.at):'',entry.actor].filter(Boolean).map(esc).join(' · ')}</p>`:''}
    ${entry?.balances?.map(b=>`<p><b>${esc(b.ref)}</b> · ${b.held} eingeplant · ${b.outside} beim Kunden · ${b.inspection} ${b.failed?'gesperrt':'zur Prüfung'} · ${b.release} geprüft · ${b.cleared} freigegeben</p>`).join('')??''}
    <details><summary>Verlauf</summary>${history.length?`<ol>${history.map(h=>`<li><strong>${esc(actionLabel(h))}</strong>${h.qty?' · '+esc(h.qty)+' Stück':''}${h.ref?' · '+esc(h.ref):''} · ${esc(timestamp(h.at))} · ${esc(h.actor)}${h.reason?' · '+esc(h.reason):''}</li>`).join('')}</ol>`:'<p>Kein Verlauf vorhanden.</p>'}</details></section>`
}
