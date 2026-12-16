import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,overview,matches} from './fixtures.mjs'
import {instant} from '../lager/berlin.mjs'

const get=(data,id)=>overview(data).find(row=>row.id===id)

for(const result of ['pass','fail']){
  test('R1a · Periodenwechsel über Prüfgrenze · '+result,()=>{
    const data=fixture('R1')
    const s=data.scenario
    const before=get(data,'mat')
    const record={articleId:'mat',part:null,date:'2027-06-11',result,due:'2027-12-11'}
    data.inspections.push(record)
    Object.assign(s.stock.mat[0],{last:record.date,result,due:record.due})
    const after=get(data,'mat')
    assert.deepEqual(after.segments,before.segments)
    assert.equal(after.parts[0].last,'2027-06-01')
    s.asOf='2027-06-11'
    s.to=instant('2027-06-11T08:00')
    const across=get(data,'mat')
    assert.equal(across.parts[0].result,result)
    assert.equal(across.parts[0].last,record.date)
    const cut=instant('2027-06-11T00:00')
    assert.equal(across.segments.find(seg=>seg.to===cut).free,11)
    assert.equal(across.segments.find(seg=>seg.from===cut).free,result==='pass'?11:0)
    s.asOf='2027-06-10'
    s.to=instant('2027-06-10T20:00')
    assert.deepEqual(get(data,'mat').segments,before.segments)
  })
}

test('R1c · Ausgemustert im Mischbestand, aktive Position separat prüfen',()=>{
  const data=fixture()
  const [a,b]=data.scenario.stock.M
  const markFailed=p=>data.inspections.push({articleId:'M',part:p.id,
    date:'2027-06-09',result:'fail',due:'2027-12-09'})
  const check=()=>matches(get(data,'M'),'','check')
  markFailed(a)
  assert.ok(check())
  a.state='retired'
  assert.equal(check(),false)
  assert.doesNotMatch(get(data,'M').status,/nicht bestanden/)
  markFailed(b)
  assert.ok(check())
  b.state='retired'
  assert.equal(check(),false)
  assert.equal(get(data,'M').stock,0)
  assert.equal(data.inspections.filter(i=>i.articleId==='M').length,4)
})

test('R1d · Einkauf vor Prüfung, sechs Monate bis zur Fälligkeit',()=>{
  const data=fixture()
  for(const [id,d] of [['cable','09'],['wind','10']]){
    const row=get(data,id)
    const [part]=row.parts
    assert.deepEqual(row.article.inspection,{value:6,unit:'Monate'})
    assert.ok(part.bought<part.last)
    assert.equal(part.last,'2026-12-'+d)
    assert.equal(part.due,'2027-06-'+d)
    assert.equal(row.free,0)
  }
})
