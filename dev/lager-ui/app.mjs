import {instant} from '../lager/berlin.mjs'
import {fixture,changeCase,overview,matches} from './fixtures.mjs'
import {home,listing} from './home.mjs'
import {openForm} from './forms.mjs'
import {detail} from './detail.mjs'

const app=document.querySelector('#app')
const find=s=>app.querySelector(s)
let data=fixture(),query='',criterion='all',current=null,origin,rows
const filtered=()=>rows.filter(r=>matches(r,query,criterion))
function render(notice=''){
  rows=overview(data)
  if(current){
    app.innerHTML=detail(data,rows.find(r=>r.id===current),notice)
    find('h1').focus({preventScroll:true})
    window.scrollTo(0,0)
  }else{
    app.innerHTML=home({data,rows:filtered(),mat:rows.find(r=>r.id==='mat'),query,criterion})
  }
}
function remember(button){
  origin={y:scrollY,open:find('.dates').open,selector:button.matches('.overview')?'.overview':
    button.dataset.id?`#listing [data-id="${CSS.escape(button.dataset.id)}"]`:'[data-action=new]'}
}
function back(){
  current=null
  render()
  find('.dates').open=origin.open
  ;(find(origin.selector)??find('#query')).focus({preventScroll:true})
  window.scrollTo(0,origin.y)
}
function confirmReset(){
  const dialog=document.querySelector('.reset')
  dialog.returnValue=''
  dialog.onclose=()=>{
    if(dialog.returnValue!=='reset') return
    data=fixture()
    query=''
    criterion='all'
    origin=current=null
    render()
    window.scrollTo(0,0)
    find('[data-action=reset]').focus({preventScroll:true})
  }
  dialog.showModal()
}
app.addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button) return
  const {action,id,case:example}=button.dataset
  if(example){
    const open=find('.dates').open
    changeCase(data,example)
    render()
    find('.dates').open=open
    find(`[data-case="${example}"]`).focus({preventScroll:true})
  }else if(action==='reset') confirmReset()
  else if(action==='back') back()
  else if(action==='detail'){
    remember(button)
    current=id
    render()
  }else if(action){
    if(action==='new') remember(button)
    openForm(action,data,current,(next,id,message)=>{
      data=next
      current=id
      render(message)
    })
  }
})
app.addEventListener('input',e=>{
  if(e.target.id!=='query'&&e.target.id!=='criterion') return
  query=find('#query').value
  criterion=find('#criterion').value
  find('#listing').innerHTML=listing({rows:filtered()})
})
app.addEventListener('submit',e=>{
  e.preventDefault()
  const values=new FormData(e.target)
  try {
    const from=instant(values.get('from')),to=instant(values.get('to')),asOf=values.get('asOf')
    if(to<=from) throw Error('Bitte das Ende nach dem Beginn wählen.')
    instant(asOf+'T00:00')
    Object.assign(data.scenario,{from,to,asOf})
  } catch(error){
    find('#period-error').textContent=error.message
    return
  }
  render()
  find('.dates').open=true
  find('#period button').focus({preventScroll:true})
})
render()
