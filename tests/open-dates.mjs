import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openDesk} from '../dev/disposition/desk.mjs'
import {openDispatch} from '../dev/disposition/service.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'
import {newClock} from '../dev/disposition/time.mjs'
import {plan} from '../dev/kalender/plan.mjs'

test('Offene Termine unabhängig von der angezeigten Woche, Wochenansicht unverändert',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'open-dates-'))
  const path=join(dir,'desk.db')
  seed(path)
  const now=()=>received
  const dispatch=openDispatch(path,{now})
  const desk=openDesk(path,{now,rights:['read']})
  t.after(()=>{desk.close();dispatch.close();rmSync(dir,{recursive:true})})
  const wish={date:'2027-06-10',endDate:'2027-06-10',delivery:false,timeSlot:'vormittag'}
  const reserve=(ref,model)=>dispatch.run({action:'reserve',ref,model,key:'reserve-'+ref,
    slot:null,source:'online',r02:true,kit:true,workerClock:newClock(slot,received),wish})
  async function calendar(day,from){
    const data=await desk.run({action:'calendar',from,to:from+86400000})
    assert.equal(data.ok,true,data.message)
    const html=plan({...data,day})
    return {data,html,card:html.match(/<section class="panel open-dates">[\s\S]*?<\/section>/)?.[0]??''}
  }
  const earlier=()=>calendar('2027-05-01',received)
  assert.equal((await earlier()).card,'')
  reserve('WEB-M','M')
  const outside=await earlier()
  assert.match(outside.card,/Offene Termine · 1/)
  assert.match(outside.card,/data-open="WEB-M"/)
  assert.match(outside.card,/10\.06\.2027/)
  assert.deepEqual(outside.data.orders,[])
  assert.match(outside.html,/Alle Vorgänge dieser Woche · 0/)
  assert.equal(outside.html.match(/data-open="WEB-M"/g).length,1)
  const inside=await calendar(wish.date,slot.start)
  assert.equal(inside.card,outside.card)
  assert.equal(inside.data.orders.length,1)
  assert.match(inside.html,/Alle Vorgänge dieser Woche · 1/)
  reserve('WEB-P','P')
  dispatch.confirmPaid({action:'confirm',ref:'WEB-P',version:1,key:'payment'})
  const both=await earlier()
  assert.match(both.card,/Offene Termine · 2/)
  assert.match(both.card,/Gebucht · Termin offen/)
  dispatch.run({action:'plan',ref:'WEB-M',version:1,key:'schedule',slot,reason:'Abgestimmt'})
  const remaining=await earlier()
  assert.match(remaining.card,/Offene Termine · 1/)
  assert.doesNotMatch(remaining.card,/WEB-M/)
  dispatch.run({action:'cancel',ref:'WEB-P',version:2,key:'cancel',reason:'Absage'})
  assert.equal((await earlier()).card,'')
})
