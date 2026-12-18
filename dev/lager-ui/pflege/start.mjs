import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {fixture} from '../fixtures.mjs'
import {openJournal} from '../../lager-journal/journal.mjs'

// Seed only a new example database. All writes go through the journal.
function seed(path){
  const data=fixture()
  const events=[]
  const add=event=>events.push({...event,id:'demo-'+events.length})
  for(const a of data.catalog.articles){
    const {id,number,name,mode,unit,kind,rentCents,depositCents}=a
    const fields={number,name,mode,unit,kind,rentCents,depositCents}
    if(['M','P','C','mat','vest','wind','noise'].includes(id)) fields.bookingRole=id
    if(a.inspection===null) fields.inspection=null
    if(a.inspection||id==='mat') fields.inspection={months:6}
    add({articleId:id,date:'2026-10-01',kind:'article',fields})
    const parts=data.scenario.stock[id]
    if(!parts) continue
    if(!parts.length) add({articleId:id,date:'2027-01-15',kind:'zero'})
    for(const p of parts){
      const base={articleId:id,part:p.id}
      const locations=data.locations.filter(l=>l.articleId===id&&l.part===p.id)
      add({...base,kind:'in',qty:p.qty,inventory:p.inventoryNumber,date:p.bought,reason:'Erstbestand',locations})
      if(p.last) add({...base,part:mode==='bulk'?null:p.id,date:p.last,kind:'inspect',result:p.result})
      if(p.state!=='ready') add({...base,date:'2027-06-02',kind:'state',state:p.state,reason:'Schaden bei Kontrolle'})
    }
  }
  const base={date:'2027-06-01',articleId:'reserve'}
  add({...base,kind:'article',fields:{number:'Z-09',name:'Reservematte',kind:'Fallschutz',
    mode:'bulk',unit:'Stück',inspection:null,minimum:12}})
  for(const [part,qty,site] of [['shelf',6,'Garage'],['one',1,'Garage'],['rented',5,'Anhänger']]){
    add({...base,kind:'in',qty,part,reason:'Erstbestand',locations:[{site,place:'Fach 1',qty}]})
  }
  const journal=openJournal(path,{local:['catalog','stock','inspection']})
  try{journal.batch('local',events,false,()=>null)}finally{journal.close()}
}

const [mode,port='8787',html='pflege.html']=process.argv.slice(2)
if(!['beispiel','leer'].includes(mode)||!/^\d+$/.test(port)||Number(port)>65535)
  throw Error('Bitte beispiel oder leer und optional den lokalen Port angeben.')
if(!existsSync(html)) throw Error('Die HTML-Datei fehlt. Bitte zuerst die Pflegeansicht bauen.')
const db=resolve('lager-'+mode+'.sqlite')
if(mode==='beispiel'&&!existsSync(db)){
  if((process.env.LAGER_ROLE??'owner')!=='owner') throw Error('Beispiel zuerst mit der Rolle owner anlegen.')
  seed(db)
}
console.log('Lokaler DEV-Bestand · '+db)
process.argv.splice(2,Infinity,db,port,resolve(html))
await import('../../lager-journal/server.mjs')
