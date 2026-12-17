// The local preview owns all fixture data. It is not part of the internal bundle.
import {scenarios} from '../../lager/data.mjs'
import {instant} from '../../lager/berlin.mjs'
import {options} from './ansicht.mjs'
import {mount} from './app.mjs'

const nameOf=(data,id)=>data.catalog.articles.find(a=>a.id===id)?.name??id
function examples({data,example,demand}){
  const {articles}=data.catalog
  const has=id=>articles.some(a=>a.id===id)
  const choices=[['none','Ohne zusätzlichen Bedarf']]
  if(has('mat')) choices.push(['R1','R1 · Ohne Ausfall'],['R6','R6 · Mit Ausfall'])
  for(const id of ['M','P','C'].filter(has)){
    for(const set of ['','S1','S2']) choices.push([id+'-'+set,nameOf(data,id)+' · '+(set||'ohne Set')])
  }
  if(has('reserve')) choices.push(['MIN','Mindestbestand · 5 vermietet'])
  choices.push(['extra','Eigenen Bedarf prüfen'])
  return `<form id="simulation" class="case-options">
    <label class="pflege-case">Beispiel für den Mietzeitraum
    <select name="example" class="pflege-select">${options(choices,example)}</select></label>
    <label class="pflege-case" ${example==='extra'?'':'hidden'}>Artikel
      <select name="article" ${example==='extra'?'':'disabled'}>${options(articles.map(a=>[a.id,a.name+' · '+a.number]),demand.id)}</select></label>
    <label class="pflege-case" ${example==='extra'?'':'hidden'}>Bedarf
      <input type="number" min="1" step="1" required name="qty" ${example==='extra'?'':'disabled'} value="${demand.qty}"></label>
    <button class="btn">Bedarf prüfen</button>
    <span>${['R1','R6'].includes(example)?'Belegung am 10.06.2027. ':''}Keine Reservierung.</span>
  </form>`
}

function scenario(view,period){
  const {example,demand}=view
  const sample=scenarios.find(x=>x.id===example)
  if(sample) return {...period,bindings:sample.bindings,losses:sample.losses}
  if(example==='MIN') return {...period,bindings:[{ref:'Vermietung',from:period.from,to:period.to,items:[{id:'reserve',qty:5}]}]}
  const [model,set]=example.split('-')
  const selection=example==='extra'?{extra:[demand]}:example==='none'?{}:
    {model,version:3,offers:set?[set]:[],surface:set==='S2'?'hartflaeche':'rasen'}
  return {...period,request:{ref:'Vorschau',selection}}
}

function change(e,find){
  if(e.target.name==='example'){
    const extra=e.target.value==='extra'
    for(const label of find('#simulation').querySelectorAll('label:not(:first-child)')) {
      label.hidden=!extra
      label.querySelector('input,select').disabled=!extra
    }
    return true
  }
}

mount('Lokal · DEV',document.body.dataset.desk?null:{
  period:{asOf:'2027-06-10',from:instant('2027-06-10T08:00'),to:instant('2027-06-10T20:00')},
  manual:'<p>Weitere Beispiele findest du im Handbuch zur Lagerverwaltung unter „Speichern und wiederöffnen“ in <code>docs/ep-03/hb-dev-013/handbuch.md</code>.</p>',
  defaults:{example:'none',demand:{id:'',qty:1}},
  scenario,change,controls:examples,
  preselect(data,view){
    if(!data.scenario.stock.mat?.some(p=>p.id==='M-11'))return false
    view.example='R6'
    return true
  },
  selection:({example,demand})=>({example,demand}),
  select(view,fields){
    view.example=fields.get('example')
    if(view.example==='extra')view.demand={id:fields.get('article'),qty:Number(fields.get('qty'))}
  }
})
