import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {preview} from '../lager/engine.mjs'
import {local} from '../lager/berlin.mjs'
import {example} from './examples.mjs'

for(const id of ['R1','R6']) test('HB-LAG-D01 R01 · '+id,()=>{
  const text=readFileSync(new URL('./exports/'+id+'-R01.json',import.meta.url),'utf8')
  assert.equal(text,JSON.stringify(example(id),null,2)+'\n')
  const {catalog,scenario,locations,movements,inspections}=JSON.parse(text)
  const [part]=scenario.stock.mat
  assert.equal(part.qty,11)
  for(const rows of [locations,movements]) {
    assert.equal(rows.reduce((n,x)=>n+x.qty,0),11)
    assert.ok(rows.every(x=>x.articleId==='mat' && x.part===part.id))
  }
  assert.ok(locations.every(x=>x.site && x.place))
  assert.ok(movements.every(x=>x.id && x.reason && x.kind==='in' && x.date===part.bought))
  assert.deepEqual(inspections,[{articleId:'mat',part:null,date:part.last,result:part.result,due:part.due}])
  const [row]=preview(scenario,catalog).rows
  const ranges=row.segments.filter(s=>id==='R1'?s.free===0:s.missing>0)
  assert.deepEqual(ranges.map(s=>[local(s.from).slice(11),local(s.to).slice(11),s.free,s.missing,s.loss,s.refs]),
    [[id==='R1'?'09:00':'11:00','14:00',0,id==='R1'?0:1,id==='R1'?0:1,['M','P']]])
})
