import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openJournal} from '../dev/lager-journal/journal.mjs'
import {execute} from '../dev/lager-journal/service.mjs'

const start='2027-06-10', later='2027-06-11'
for (const [mode,inspection,due] of [
  ['bulk',{days:30},'2027-07-10'],
  ['single',{months:6},'2027-12-10'],
  ['single',{months:6,uses:2,count:'rental',reminders:[7,1]},'2027-12-10']
]) for (const state of ['pass','fail','repair']) {
  test('K03 R1-A · '+JSON.stringify(inspection)+' → prüffrei · '+state,t=>{
    const dir=mkdtempSync(join(tmpdir(),'lager-k03-'))
    const open=()=>openJournal(join(dir,'journal.db'),{local:['catalog','stock','inspection']})
    let journal=open()
    t.after(()=>{journal.close(); rmSync(dir,{recursive:true})})
    const part='P', reason='Probe', single=mode==='single'
    let seq=0
    function write(kind,values,date=start) {
      journal.write('local',{articleId:'mat',id:String(++seq),date,kind,...values})
    }
    const read=asOf=>execute(journal,{action:'read',scenario:{asOf,to:Date.parse(due)+86400000}})
    const check=(result,date)=>write('inspect',{part:single?part:null,result},date)
    write('article',{fields:{number:'M',name:'Matte',unit:'Stück',kind:'Zubehör',mode,inspection}})
    write('in',{part,qty:1,reason,...single && {inventory:'M1'}})
    check('pass')
    if (inspection.uses) write('use',{part,start,end:start,issued:true})
    const prior=read(start).scenario.stock.mat[0]
    assert.equal(prior.due,due)
    if (inspection.uses) assert.equal(prior.uses,1)
    write('edit',{fields:{name:'Matte neu'}})
    assert.deepEqual(read(start).scenario.stock.mat[0],prior)
    write('edit',{fields:{inspection}})
    assert.deepEqual(read(start).scenario.stock.mat[0],prior)
    if (state==='fail') check('fail',later)
    if (state==='repair') write('state',{part,state,reason},later)
    write('edit',{fields:{inspection:null}},later)
    if (state==='repair') write('state',{part,state:'ready',reason},later)
    function verify() {
      const current=read(later)
      const [p]=current.scenario.stock.mat
      assert.equal(p.due,null)
      assert.equal(p.uses,undefined)
      assert.deepEqual(p.reminders,[])
      assert.equal(p.checkStatus,{pass:'Prüffrei',fail:'Mangel',repair:'Kontrolle offen'}[state])
      assert.equal(current.summary.mat.free,state==='pass'?1:0)
      const row=current.preview.rows.find(r=>r.id==='mat')
      assert.equal(row.parts[0].days,null)
      assert.equal(row.segments.length,1)
      assert.equal(current.inspections[0].due,due)
      assert.deepEqual(read(start).scenario.stock.mat[0],prior)
    }
    verify()
    journal.close()
    journal=open()
    verify()
    if (state!=='pass') {
      check('pass',later)
      assert.equal(read(later).summary.mat.free,1)
    }
    write('edit',{fields:{inspection}},later)
    assert.equal(read(later).summary.mat.free,0)
    assert.equal(read(later).scenario.stock.mat[0].due,null)
    check('pass',later)
    assert.equal(read(later).scenario.stock.mat[0].due,single?'2027-12-11':'2027-07-11')
    assert.equal(read(later).inspections[0].due,due)
  })
}
