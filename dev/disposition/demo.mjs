// Run the same three independent walkthroughs as HB-DEV-015 on actual SQLite.
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openJournal} from '../lager-journal/journal.mjs'
import {openDispatch} from './service.mjs'
import {examples,received,seed,slot} from './examples.mjs'
import assert from 'node:assert/strict'

function scenario(ref,offset,run) {
  const dir=mkdtempSync(join(tmpdir(),'dis-demo-'))
  const path=join(dir,'journal.db')
  seed(path,{mats:ref==='PK27'?6:4})
  const plan=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+offset*86400000:v]))
  let now=received,n=0
  if (ref==='PK27') {
    const j=openJournal(path,{dev:['stock']})
    try {j.write('dev',{id:'defect',kind:'state',state:'defect',articleId:'fan',part:'fan-1',
      date:'2027-05-01',reason:'Defektes Testgerät'})} finally {j.close()}
  }
  const service=openDispatch(path,{now:()=>now})
  const send=(action,fields={},id=ref)=>{
    const version=action==='reserve'?undefined:service.run({action:'read',ref:id}).version
    const order=service.run({ref:id,action,version,key:ref+'-'+ ++n,reason:'DEV-Prüfung',...fields})
    console.log(JSON.stringify({action,order}))
    return order
  }
  try {run(send,plan,at=>{now=at})}
  finally {service.close();rmSync(dir,{recursive:true})}
}

scenario('D3',0,(send,slot)=>{
  const first=send('reserve',{model:'P',slot})
  assert.equal(first.dueAt,examples.D3.dueAt)
  assert.equal(first.mat,null)
  for(const {held:mats,...rest} of examples.D3.stages.slice(1)) {
    const {mat:{expected,...actual}}=send('edit',{mats})
    assert.deepEqual(actual,{held:mats,...rest})
  }
})
scenario('GA-02',-1,(send,slot)=>{
  send('reserve',{model:'C',kit:true,slot},'GA-01')
  send('confirm',{},'GA-01')
  send('reserve',{model:'P',kit:true,allowMissingFan:true,slot})
  const part=examples.GA.proposal
  send('propose',{part})
  send('reserve',{model:'M',kit:true,slot},'Zwischenbelegung')
  assert.throws(()=>send('replace',{part}),{code:'CONFLICT'})
  send('cancel',{},'Zwischenbelegung')
  send('replace',{part})
  const o=send('confirm')
  assert.deepEqual(o.lines.map(l=>l.part),['P-1',examples.GA.fixed.P,part])
})
scenario('PK27',1,(send,slot,at)=>{
  send('reserve',{model:'P',kit:true,allowMissingFan:true,mats:6,slot})
  const part=examples.GA.proposal
  send('propose',{part})
  send('replace',{part})
  send('confirm')
  at(slot.start)
  send('issue',{items:[{part:'mat-1',qty:4},{part,qty:1}]})
  at(slot.end)
  const back=send('return',{items:[{part:'mat-1',qty:3},{part,qty:1}]})
  const mat=back.lines.find(l=>l.id==='mat')
  for(const [k,v] of Object.entries(examples.PK27.line)) assert.equal(mat[k],v)
  assert.equal(back.lines.find(l=>l.part===part).returned,1)
  send('check',{all:true})
  send('release',{all:true})
})
