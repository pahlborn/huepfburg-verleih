// HB-DIS-D01 R01 · synthetic interchange fixtures, no customer connection.
import {instant} from '../lager/berlin.mjs'
import {openJournal} from '../lager-journal/journal.mjs'
import {pathToFileURL} from 'node:url'

export const received=instant('2027-05-01T10:00')
const at=time=>instant('2027-06-10T'+time)
export const slot={pack:at('08:00'),start:at('09:00'),party:at('10:00'),
  end:at('19:00'),ready:at('21:00'),delivery:false}
export const examples={
  D3:{ref:'D3',model:'P',slot,status:'held',accessories:'open',dueAt:instant('2027-05-04T10:00'),
    stages:[null,{need:6,held:4,free:0,missing:2},{need:6,held:4,free:0,missing:2},
      {need:6,held:3,free:1,missing:3},{need:6,held:4,free:0,missing:2}]},
  GA:{fixed:{P:'bag-P',C:'bag-C'},shared:'fan-1',proposal:'fan-2',missing:1},
  PK27:{ref:'PK27',status:'booked',line:{id:'mat',part:'mat-1',unit:'Stück',
    held:6,issued:4,returned:3,cleared:0,outside:1,toIssue:2,toReturn:1}}
}
export function seed(path,{mats=4}={}) {
  const j=openJournal(path,{local:['catalog','stock','inspection']})
  const events=[]
  function add(articleId,kind,values){
    events.push({articleId,kind,id:'fixture-'+events.length,date:'2027-01-01',...values})
  }
  function article(id,name,parts,inspection=null) {
    const single=Array.isArray(parts)
    add(id,'article',{fields:{bookingRole:id,number:id,name,mode:single?'single':'bulk',unit:'Stück',kind:'DEV',inspection}})
    for (const part of single?parts:[id+'-1']) {
      add(id,'in',{part,qty:single?1:parts,reason:'Testbestand',...single&&{inventory:'INV-'+part,...id==='bag'&&{equipment:[part.at(-1)+'-bag']},
        ...id==='fan'&&{equipment:part==='fan-1'?['P-fan','C-fan']:['M-fan','P-spare','C-spare']}}})
      if (inspection && single) add(id,'inspect',{part,result:'pass'})
    }
    if (inspection && !single) add(id,'inspect',{part:null,result:'pass'})
  }
  try {
    for(const id of ['M','P','C']) article(id,'Burg '+id,[id+'-1'])
    article('mat','Fallschutzmatte',mats,{months:12})
    article('vest','Warnweste',6)
    article('wind','Windmesser',['wind-1','wind-2','wind-3'],{uses:2,count:'rental'})
    article('bag','Tasche',['bag-M','bag-P','bag-C'])
    article('fan','Gebläse',['fan-1','fan-2'],{uses:2,count:'rental'})
    article('noise','Gebläse-Schallschutz',1)
    j.batch('local',events,false,()=>true)
  } finally {j.close()}
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  seed(':memory:')
  console.log(JSON.stringify(examples,null,2))
}
