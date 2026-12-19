import {formular,titles} from './formulare.mjs'
import {exchange,Rejected} from './dienst.mjs'
import {texte as t} from './texte.mjs'
import {esc,date} from '../shared.mjs'

const recap=pairs=>'<dl class="lf-summary">'+pairs.map(([k,v])=>
  '<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'
function balance(data,id){
  const s=data.summary[id]
  if(!s) return ''
  return recap([[t.stock,s.total??t.unknown],[t.ready,s.ready??t.unknown],[t.free,s.free??t.unknown]])+
    (s.warning?'<p class="minimum-note">'+esc(t.warning(s.ready,s.minimum))+'</p>':'')
}

export function change(kind,ctx,scenario,done){
  const d=document.createElement('dialog')
  d.className='lform'
  d.setAttribute('aria-labelledby','lf-title')
  d.innerHTML=`<form novalidate autocomplete="off">
    <div class="lf-heading"><div class="lf-step">Lager · <span>Eingabe</span></div>
      <h2 id="lf-title">${titles[kind]}</h2>${ctx.article?`<p>${esc(ctx.article.number)} · ${esc(ctx.article.name)}</p>`:''}</div>
    <div class="lf-body"><div role="alert" id="lf-error" tabindex="-1"></div>
      <div data-entry></div><div data-preview tabindex="-1" hidden></div></div>
    <div class="lf-controls"><button type="button" data-close>Abbrechen</button>
      <button type="button" data-back hidden>Zurück zur Eingabe</button>
      <button type="submit">${t.preview}</button></div></form>`
  document.body.append(d)
  const find=s=>d.querySelector(s)
  const form=find('form'),entry=find('[data-entry]'),preview=find('[data-preview]')
  const close=find('[data-close]'),back=find('[data-back]'),submit=find('[type=submit]')
  const error=find('#lf-error'),draft=formular(kind,ctx,entry)
  let checked
  let stage='entry',pending,busy=false
  const guarded=()=>busy||stage==='unknown'
  function leave(e){
    if(guarded()){e.preventDefault();e.returnValue=true}
  }
  window.addEventListener('beforeunload',leave)
  d.oncancel=e=>{if(guarded()) e.preventDefault()}
  close.onclick=()=>d.close()
  d.addEventListener('close',()=>{
    if(stage==='retry') done(checked,pending.events[0],false)
  })
  d.onclose=()=>{window.removeEventListener('beforeunload',leave);d.remove()}
  function show(next,message=''){
    stage=next
    error.textContent=message
    const editing=next==='entry'
    entry.hidden=!editing
    preview.hidden=editing
    close.hidden=next==='unknown'
    close.textContent=next==='retry'?'Gelesenen Stand übernehmen':'Abbrechen'
    back.hidden=next!=='preview'
    find('.lf-step span').textContent=editing?'Eingabe':next==='preview'?'Vorschau':'Abgleich'
    submit.textContent=({entry:t.preview,preview:t.save,unknown:t.reconcile,retry:t.resend})[next]
    find('.lf-body').scrollTop=0
    if(message) error.focus()
    else if(!editing) preview.focus()
    else entry.querySelector('input:not(:disabled),select')?.focus()
  }
  back.onclick=()=>{pending=null;show('entry')}
  form.oninput=()=>{error.textContent=''}
  form.onsubmit=async e=>{
    e.preventDefault()
    if(busy) return
    const step=stage
    if(step==='entry'){
      try{
        const {event,summary}=draft()
        pending={events:[{...event,id:crypto.randomUUID()}],scenario,summary}
      }catch(err){
        show('entry',err.message)
        form.elements.namedItem(err.field)?.focus()
        return
      }
    }
    const {events,summary}=pending
    const [event]=events
    const writing=step==='preview'||step==='retry'
    busy=true
    entry.inert=true
    for(const button of [close,back,submit]) button.disabled=true
    submit.textContent=writing?t.saving:t.loading
    try{
      if(step==='entry'){
        const data=await exchange({action:'preview',events,scenario,stockVersion:ctx.stockVersion})
        preview.innerHTML=recap(summary)+(event.date>scenario.asOf?
          '<p>Diese Änderung ist erst am '+date(event.date)+' im Bestand sichtbar.</p>':
          '<h3>Nach dem Speichern am gewählten Stichtag</h3>'+balance(data,event.articleId))
        show('preview')
      }else if(step==='unknown'){
        const data=await exchange({action:'read',scenario})
        checked=data
        preview.innerHTML='<h3>Gespeicherter Stand</h3>'+balance(data,event.articleId)+
          '<p>Zur Bestätigung denselben Vorgang erneut senden. Er wird nur einmal gebucht.</p>'+recap(summary)
        show('retry')
      }else{
        const data=await exchange({action:'write',events,scenario,stockVersion:ctx.stockVersion})
        stage='done'
        d.close()
        done(data,event)
      }
    }catch(err){
      if(stage==='done') throw err
      if(step==='retry'&&err instanceof Rejected){
        show('retry',err.message+' Die ursprüngliche Speicherung bleibt unbestätigt.')
      }else if(step==='unknown'||step==='retry'||(writing&&!(err instanceof Rejected))){
        show('unknown',t.uncertain+(step==='unknown'?' '+t.loadError:''))
      }else{
        show('entry',(writing?t.failed+' ':'')+(err instanceof Rejected?err.message:t.loadError))
        pending=null
      }
    }finally{
      busy=false
      entry.inert=false
      for(const button of [close,back,submit]) button.disabled=false
    }
  }
  d.showModal()
}
