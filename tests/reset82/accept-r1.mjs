// #79 I04-R1-K. Offline evidence evaluation only. Node 24/26:
// node tests/reset82/accept-r1.mjs DIR [--self-test]
// DIR contains the four R1-V CSVs ending in {24,26}-{bucket,warehouse}.csv.
// Before any future product regression finish build:booking first. Never run
// migrations while the worker is still building. This evaluation runs neither.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {additional} from './r1-preparation.mjs'

const product='751e044eebdd30ec8bce741c4ccff5b30a1818d5'
const adapter='6dfdcf260c517fb381653446739eb2bc8426249f'
const digest=b=>createHash('sha256').update(b).digest('hex')
const files={
  'vectors.json':'f397b4dd5bfe5f821694db4b023be7505604868d70e1e63d6bd2c92bd2d728d5',
  'r1-preparation.mjs':'ca9f5e1be9b79593402ba8a2a6dea2558553f9ced311e22227ba9ca4ac0ebf47',
  'verify-r1.mjs':'e0ed2dbb6ad7a10f6ba059d734fe8cee305ac57fc62309951c0eaf5a0fbe72f9'
}
for(const [file,pin] of Object.entries(files))
  assert.equal(digest(readFileSync(new URL(file,import.meta.url))),pin,file)
const {cases}=JSON.parse(readFileSync(new URL('vectors.json',import.meta.url)))
const header='node,schema,control,id,want,status,stage,first,code,attempts,effects,before,mid,after,preCal,postCal,ms'
const oldExtra=['private','history','route-body','lock-body'].map(id=>({id,want:'stop'}))
const has=(list,id)=>list.split(' ').includes(id)
const negative={'B01-bare':['K-N01','FOREIGN_PROOF','ORIGIN'],'B01-unknown':['K-N02','EVENT_OWNER','EVENT']}
const blocked='preview success shared-terms etag scope race worker-race restore before-calendar after-calendar lost unclear before-commit after-commit failed-postcheck repeat partial-external restored-valid parallel'
const masked='no-backup not-paused worker event missing history'
const codes={
  PLAN:'preview',TARGET:'prod ambiguous',ATTESTATION:'unverified',NOT_TEST:'mixed',
  SCHEMA:'unknown',TABLES:'partial',RECOVERY:'no-backup',PAUSE:'not-paused worker worker-race',
  CALENDAR:'calendar',RESTORE_ID:'event owner restore',UNOWNED_EVENT:'manual private',
  EVENT_MISMATCH:'castle period',MISSING_EVENT:'missing',HOLD_LINK:'orphan-hold',
  PAYMENT_LINK:'reverse duplicate-owner checkout',SHARED_PAYMENT:'shared',PAYMENT_STATUS:'payment',
  PENDING_EFFECT:'callback outbox reminder',TERMS:'missing-contract',UNKNOWN_OBJECT:'unknown-json orphan-reverse',
  LEASE_REQUIRED:'replay',ROUTE_REQUIRED:'route',AUDIT_CHAIN:'journal',JSON_REFERENCE:'allocation',
  DISPOSITION:'disposition',STOCK_LINK:'missing-article',STALE_PLAN:'etag scope race',
  DELETION_PROOF:'history',ROUTE:'route-body',LEASE:'lock-body',UNCONFIRMED:'unclear',
  CHECKED:'success shared-terms free-day before-calendar after-calendar lost before-commit after-commit failed-postcheck repeat partial-external restored-valid parallel'
}
function pathSpec(id,schema,group){
  // The archived runs keep their original exit and classifications. They can
  // never supply a missing row for a current acceptance obligation.
  if(group!=='proved'&&(has(blocked,id)||has(masked,id)))
    return {status:has(blocked,id)?'BLOCK':'MASKED',stage:'preview',code:'FOREIGN_PROOF'}
  const code=id==='receipt'?(schema==='bucket'?'JSON_REFERENCE':'RECEIPT'):
    Object.keys(codes).find(k=>has(codes[k],id))
  assert.ok(code,id)
  const stage=code==='CHECKED'?'verify':id==='unclear'?'resume':
    has('no-backup not-paused worker etag scope race worker-race restore',id)?'execute':
    group==='proved'&&has('private history',id)?'preview+execute':'preview'
  const first=has('before-calendar after-calendar lost unclear before-commit after-commit partial-external',id)?'INJECT':
    id==='failed-postcheck'?'AVAILABILITY':id==='parallel'?'BUSY':''
  const effects=has('shared-terms partial-external',id)?2:stage==='verify'||stage==='resume'?1:0
  return {code,stage,first,effects}
}
function extensionSpec({id,want},layer){
  const profile=layer==='profile'
  const [family,...parts]=id.split('-'),suffix=parts.join('-')
  if(negative[id])return {stage:'preview',code:negative[id][profile?2:1],attempts:0}
  const stage=has('B01-late B02-stale B03-stale',id)?'execute':'preview'
  if(family==='H'){
    const resumed=suffix.startsWith('resume-')
    const absent=has('empty local other',suffix.replace(/^resume-/,''))
    const reason=absent?(resumed?'UNCONFIRMED':'DELETION_PROOF'):
      profile?'DELETION':id.endsWith('no-id')?'CALENDAR':'DELETION_PROOF'
    if(want==='STOP')return {stage,code:reason,attempts:0}
    return {stage:'verify',code:'checked',first:want==='HOLD'?reason:'',
      mid:id==='H-commit'?'after':resumed||id==='H-interrupted'?'before':null,
      effects:2,attempts:id==='H-interrupted'?3:2}
  }
  if(want==='ALLOW')return {stage:'verify',code:'checked',attempts:2,effects:2}
  if(family==='B01'){
    const code=profile&&has('creator late',suffix)?'ORIGIN':
      ({digest:'EVENT',revision:'SNAPSHOT',unsigned:'SIGNATURE'})[suffix]??'FOREIGN_PROOF'
    return {stage,code,attempts:0}
  }
  const lock=family==='B02'
  const code=({reverse:'ORPHAN',shared:'BINDING',swapped:'BINDING',historical:'SOURCE',conflict:'SOURCE',
    active:'LEASE',inquiry:'ROUTE',payload:lock?'LEASE':'ROUTE'})[suffix]??(lock?'LEASE_REQUIRED':'ROUTE_REQUIRED')
  return {stage,code,attempts:0}
}

function load(dir,node,schema){
  const suffix=node.slice(1,3)+'-'+schema+'.csv'
  const matches=readdirSync(dir).filter(x=>x===suffix||x.endsWith('-'+suffix))
  assert.equal(matches.length,1,suffix)
  const raw=readFileSync(join(dir,matches[0]),'utf8')
  const [head,...lines]=raw.replace(/\r?\n$/,'').split(/\r?\n/)
  assert.equal(head,header)
  const fields=head.split(',')
  const rows=lines.map((line,i)=>{
    const values=line.split(',')
    assert.equal(values.length,fields.length,'columns '+(i+2))
    const row=Object.fromEntries(fields.map((f,j)=>[f,values[j]]))
    assert.equal(row.node,node)
    assert.equal(row.schema,schema)
    assert.match(row.ms,/^\d+(\.\d+)?$/)
    return row
  })
  return {node,schema,rows,sha256:digest(raw)}
}
function evaluate({node,schema,rows,sha256}){
  const byKey=new Map()
  for(const r of rows){
    const key=r.control+'/'+r.id
    assert.ok(!byKey.has(key),'duplicate '+key)
    byKey.set(key,r)
  }
  const historical={exit:1,original:{},prior:{}}
  const acceptance={negative:[],proved:0,core:0,profile:0}
  const base=cases.filter(x=>schema==='warehouse'||x.schema==='both')
  for(const group of ['original','prior','proved','core','profile']){
    const layer=['core','profile'].includes(group)
    const targets=layer?additional.filter(t=>t.layers.includes(group)):
      group==='original'?base:[...base,...oldExtra]
    for(const t of targets){
      const key=group+'/'+t.id,r=byKey.get(key)
      assert.ok(r,'missing '+key)
      byKey.delete(key)
      const spec=layer?extensionSpec(t,group):pathSpec(t.id,schema,group)
      const {stage,code,first='',mid,status='OK',effects=0,attempts=''}=spec
      const expected={want:t.want,status,stage,code,first,effects:String(effects),attempts:String(attempts)}
      for(const [field,value] of Object.entries(expected))assert.equal(r[field],value,key+' '+field)
      for(const field of ['before','after','preCal','postCal'])assert.match(r[field],/^[a-f0-9]{14}$/,key+' '+field)
      assert.equal(r.mid,mid?r[mid]:'',key+' checkpoint')
      assert.equal(r.before!==r.after,effects>0&&stage!=='resume',key+' DB delta')
      assert.equal(r.preCal!==r.postCal,effects>0,key+' calendar delta')
      if(group==='original'||group==='prior'){
        const counts=historical[group]
        counts[status]=(counts[status]??0)+1
      }else if(layer&&negative[t.id]){
        acceptance.negative.push({case:negative[t.id][0],source:key,stage,code,attempts,effects})
      }else acceptance[group]++
    }
  }
  assert.equal(byKey.size,0,'unexpected '+[...byKey.keys()].join(','))
  return {node,schema,sha256,rows:rows.length,historical,acceptance}
}
function challenge(data){
  const probes={
    missing:['proved/success',rows=>rows.splice(rows.findIndex(x=>x.control==='proved'&&x.id==='success'),1),/missing proved\/success/],
    wrongReason:['core/B01-bare',(_,r)=>r.code='ORIGIN',/B01-bare code/],
    effect:['profile/B01-bare',(_,r)=>r.effects='1',/B01-bare effects/],
    masked:['proved/worker-race',(_,r)=>r.stage='preview',/worker-race stage/],
    duplicate:['core/B03-loss',(rows,r)=>rows.push(r),/duplicate/],
    unexpected:['proved/preview',(rows,r)=>rows.push({...r,id:'extra'}),/unexpected/],
    checkpoint:['core/H-resume-410',(_,r)=>r.mid=r.after,/checkpoint/],
    drift:['core/B02-swapped',(_,r)=>r.after=r.preCal,/DB delta/],
    retry:['profile/H-interrupted',(_,r)=>r.attempts='4',/attempts/],
    first:['profile/H-resume-404',(_,r)=>r.first='BUSY',/first/],
    verdict:['proved/success',(_,r)=>r.status='MASKED',/status/],
    history:['original/success',(_,r)=>r.status='OK',/status/]
  }
  for(const [key,change,reason] of Object.values(probes)){
    const copy=structuredClone(data)
    const row=copy.rows.find(r=>r.control+'/'+r.id===key)
    assert.ok(row)
    change(copy.rows,row)
    assert.throws(()=>evaluate(copy),reason)
  }
  return Object.keys(probes)
}
const [dir,flag,...other]=process.argv.slice(2)
assert.ok(dir&&(!flag||flag==='--self-test')&&!other.length,'DIR [--self-test]')
const results=[]
for(const node of ['v24.24.0','v26.15.0'])for(const schema of ['bucket','warehouse']){
  const data=load(dir,node,schema)
  const result=evaluate(data)
  if(flag)result.rejected=challenge(data)
  results.push(result)
}
console.log(JSON.stringify({product,adapter,results,currentExit:0},null,2))
