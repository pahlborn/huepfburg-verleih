import {mountM04} from './m04.mjs'
import {supported} from './erfassung.mjs'
import {esc,date} from '../shared.mjs'
import {instant,local} from '../../lager/berlin.mjs'
import {texte as t,hilfe} from './texte.mjs'
import {header,overview,listing,detail} from './ansicht.mjs'
import {rowsOf} from './model.mjs'
import {change} from './dialog.mjs'
import {titles} from './formulare.mjs'
import {exchange,Rejected} from './dienst.mjs'

export function mount(label,simulation){
  const app=document.querySelector('#app')
  const find=s=>app.querySelector(s)
  const view={query:'',criterion:'all',current:null,...simulation?.defaults}
  let period=simulation?.period
  if(!period){
    // The caller supplies the actual interval, independent of the selected calendar day.
    const args=new URLSearchParams(location.search)
    const from=Number(args.get('from')),to=Number(args.get('to'))
    if(Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&from<to&&Math.abs(from)<8e15&&Math.abs(to)<8e15)
      period={from,to,asOf:local(from).slice(0,10)}
    else {
      const midnight=instant(local(Date.now()).slice(0,10)+'T00:00')
      period={from:midnight,to:instant(local(midnight+36*3600000).slice(0,10)+'T00:00'),asOf:local(midnight).slice(0,10)}
    }
  }
  let origin,loading=false
  const current=()=>view.rows.find(r=>r.id===view.current)
  function scenario(){
    return simulation?simulation.scenario(view,period):period
  }
  function render(message='',confirmed=true){
    const row=current()
    if(!row) view.current=null
    app.innerHTML=header(label)+`<main class="wrap pflege-main ${row?'article-view':'home'}">
      <div class="pflege-note success" role="status">${confirmed?esc(message):''}</div>
      <div class="pflege-note${confirmed?'':' warning'}" role="alert" aria-atomic="true">${confirmed?'':esc(t.unconfirmed)}</div>
      ${row?detail(view.data,row):overview(view,simulation?.controls(view))}</main>`
    if(row){
      find('h1').focus({preventScroll:true})
      scrollTo(0,0)
    }
  }
  function accept(data){
    const rows=rowsOf(data)
    Object.assign(view,{data,rows})
  }
  function failed(){
    app.innerHTML=header(label)+`<main class="wrap panel pflege-empty"><h1>Lagerverwaltung</h1>
      <p role="alert">${t.loadError}</p><button class="btn primary" data-action="reload">${t.retry}</button></main>`
  }
  async function load(initial=false){
    if(loading) return
    loading=true
    const old=structuredClone(view.data?.scenario)
    app.inert=true
    const status=find('[role=status]')
    if(status) status.textContent=t.loading
    try{
      let data=await exchange({action:'read',scenario:scenario()})
      if(initial&&simulation?.preselect(data,view)){
        data=await exchange({action:'read',scenario:scenario()})
      }
      accept(data)
      render()
    }catch(err){
      if(err instanceof Rejected&&old&&find('[role=alert]')){
        if(status) status.textContent=''
        find('[role=alert]').textContent=err.message
      }else failed()
      return false
    }finally{app.inert=false;loading=false}
    return true
  }
  function remember(button){
    origin={y:scrollY,open:find('.dates')?.open,selector:button.matches('.overview')?'.overview':
      button.dataset.id?`#listing [data-id="${CSS.escape(button.dataset.id)}"]` :button.matches('[data-action=capture-new]')?'[data-action=capture-new]':'[data-action=new]'}
  }
  function back(){
    view.current=null
    render()
    find('.dates').open=origin.open
    const source=find(origin.selector)
    const target=source??find('#query')??find('[data-action=new]')
    target.focus({preventScroll:true})
    if(source) scrollTo(0,origin.y)
    else target.scrollIntoView({block:'center'})
  }
  function help(){
    const d=document.createElement('dialog')
    d.className='pflege-help'
    d.setAttribute('aria-labelledby','help-title')
    d.innerHTML='<h2 id="help-title">Hilfe zur Lagerverwaltung</h2>'+hilfe+(simulation?.manual??'')+'<button class="btn">Schließen</button>'
    document.body.append(d)
    d.querySelector('button').onclick=()=>d.close()
    d.onclose=()=>d.remove()
    d.showModal()
  }
  function capture(articleId,partId,message=''){
    const select=(id,part)=>capture(id,part)
    const legacy=id=>{
      view.current=id
      render()
      if(!id) find('[data-action=new]').click()
    }
    const done=(data,id,part)=>{
      accept(data)
      capture(id,part,t.saved)
    }
    mountM04(app,{data:view.data,articleId,partId,scenario:scenario(),select,legacy,done,back,message})
  }
  app.onclick=e=>{
    const button=e.target.closest('button[data-action]')
    if(!button||loading) return
    const {action,id}=button.dataset
    if(action==='help') return help()
    if(action==='reload') return load(!view.data)
    if(action==='clear'){
      view.query=''
      view.criterion='all'
      render()
      find('#query').focus()
      return
    }
    if(action==='back') return back()
    if(action==='detail'){
      remember(button)
      view.current=id
      return render()
    }
    if(action==='capture-new'){
      remember(button)
      return capture()
    }
    const row=current()
    if(action==='capture-edit'&&row&&supported(row.article))return capture(row.id)
    if(!Object.hasOwn(titles,action))return
    if(action==='new') remember(button)
    const {catalog,locations,scenario:{asOf,expected}}=view.data
    const ctx={stockVersion:view.data.stockVersion,articleId:row?.id??crypto.randomUUID(),article:row?.article,parts:row?.parts??[],locations,catalog,asOf,expected}
    find('.success').textContent=''
    change(action,ctx,scenario(),(data,event,confirmed=true)=>{
      accept(data)
      view.current=event.articleId
      render(t.saved+(event.date>period.asOf?' Sichtbar ab '+date(event.date)+'.':''),confirmed)
    })
  }
  app.oninput=e=>{
    if(e.target.closest('.m04'))return
    if(simulation?.change(e,find))return
    if(!['query','criterion'].includes(e.target.id)) return
    view.query=find('#query').value
    view.criterion=find('#criterion').value
    find('#listing').innerHTML=listing(view)
  }
  app.onsubmit=async e=>{
    e.preventDefault()
    if(e.target.closest('.m04'))return
    const fields=new FormData(e.target)
    const open=find('.dates').open
    const previous={period,selection:simulation?.selection(view)}
    if(e.target.id==='period'){
      try{
        const from=instant(fields.get('from')),to=instant(fields.get('to')),asOf=fields.get('asOf')
        if(to<=from) throw Error('Bitte das Ende nach dem Beginn wählen.')
        if(instant(asOf+'T00:00')>from) throw Error('Der Stichtag muss vor oder am Beginn des Zeitraums liegen.')
        period={from,to,asOf}
      }catch(err){find('#period-error').textContent=err.message;return}
    }else if(simulation)simulation.select(view,fields)
    else return
    if(await load()){
      find('.dates').open=open
      find('#'+e.target.id+' button')?.focus({preventScroll:true})
    }else{
      period=previous.period
      Object.assign(view,previous.selection)
    }
  }
  app.innerHTML=`<main class="wrap pflege-empty"><p role="status">${t.loading}</p></main>`
  load(true)
}
