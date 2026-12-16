// HB-LAG-D01 R01 · stable input for the independent UI prototype.
import {catalog} from '../lager/catalog.mjs'
import {scenarios} from '../lager/data.mjs'

export function example(id) {
  if (!['R1','R6'].includes(id)) throw Error('Beispiel unbekannt.')
  const scenario=scenarios.find(s=>s.id===id)
  const [lot]=scenario.stock.mat
  const key={articleId:'mat',part:lot.id}
  return structuredClone({
    catalog,scenario,
    locations:[
      {...key,site:'Garage',place:'Regal 2 / Fach 3',qty:6},
      {...key,site:'Anhänger',place:'Fach 1',qty:5}
    ],
    movements:[{id:'WE-01',...key,date:lot.bought,kind:'in',qty:lot.qty,reason:'Zugang zum Beispielbestand'}],
    inspections:[{articleId:'mat',part:null,date:lot.last,result:lot.result,due:lot.due}]
  })
}
