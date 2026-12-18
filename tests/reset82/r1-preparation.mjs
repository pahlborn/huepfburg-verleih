// #79 I04-R1-P. Declarative synthetic test inputs and expected observations only.
// No product imports, profile access or execution. Run with node for static checks.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'

export const sources={
  core:'f9d57fddc1d3d6e7641068b6359ad591aa324a69',
  profile:'caedd8aeeb176bc17cc04aa42b7b18202fca4c4e',
  adapter:'9124cbb29557dad774ac9904a4c1865cfba50c2b',
  legacy:'afd82b3e7cd676a40d8823a0c8284eee547651e3',
  vectors:'f397b4dd5bfe5f821694db4b023be7505604868d70e1e63d6bd2c92bd2d728d5',
  native:'74ab29798551618b629e87655bb7136f3a82460ddb62485a5f0a7718c686b7f3'
}
const raw=readFileSync(new URL('vectors.json',import.meta.url))
const {seed,cases}=JSON.parse(raw)
const {A,B,C}=seed.orders
// Seed aliases follow native.mjs. Use one immutable original run, the old controls
// separately, then fresh instances per extension. No stripping private attributes.
export const setup={
  scopes:{pair:['A','B'],history:['A','B','D']},
  retained:['C','terms/V1','manual','winter','block','settings','unrelated stock and journal'],
  base:'Use A/B/C paid TEST orders, independent creator/owner evidence per ref and digest. Start with manual, winter and control blocks. Add foreign only in B01. Validate a clean twin first.',
  profile:'Never put origin or proofOrigin in the raw event. Map proofOrigin only into the independent ownership row. Use independent signed observations from synthetic providers, matching calendar, revision, digest and scope. Re-sign negative inputs with valid envelopes except for explicit signature tests. No real providers.',
  core:'Invoke the assigned core with equivalent raw evidence through its public contract. Never inject a precomputed pass. Record unrepresentable evidence as an interface gap.',
  foreign:{...seed.protected.foreign,creator:'outside@example.invalid',proofOrigin:'foreign'},
  history:{alias:'D',reference:'TEST-00000000-0000-4000-8000-000000000004',
    eventId:'ab00000000000040008000000000000004',status:'aufgehoben',date:'2027-05-27',
    state:'Cancelled, no active claim, marker retained, no active event. Keep valid order ownership, lease and route. No payment pending. Use genuine cancelled projection if present.'},
  historicalOrder:'For legacy provenance materialize B via the earlier creation path. Bind evidence to specific source, order, owner, digest and snapshot. Preserve the same owner across upgrade. Missing route never proves provenance.',
  layers:['core','profile'],schemas:['bucket','warehouse'],nodes:[24,26]
}
export const verdicts={
  STOP:'Reach the named guard before first effect. Zero DB business mutations, zero calendar attempts, no fallback, no dispatch, no reopen. Check full retained state and no partial cleanup of A.',
  ALLOW:'Preview, execute, check and repeat. Remove A and B active links once each, retain C and V1. Only A and B calendar IDs once each, never D or foreign. Verify expected availability and retained bytes. In history scope also remove inactive D links without another release.',
  HOLD:'No new effect until an independent confirmation is supplied. Preserve mapping, journal and closure. Reconcile from the same journal before completing the original scope.'
}
const controls=[]
function add(id,change,want,cause,scope='pair',layers=setup.layers){
  controls.push({id,scope,layers,change,want,cause})
}
// F is a separate foreign calendar item, same date and title as A.
// Positive evidence is external to event data. No synthetic evidence is a live assertion.
const f=(id,change,want,cause,layers)=>add('B01-'+id,change,want,cause,'pair',layers)
f('proved','F with independent foreign proof bound to calendar, ID, revision, digest and different creator. Preserve private reservation not-owned.','ALLOW','proven foreign, no local collision')
f('bare','F with only an unverified claim, no independently bound evidence','STOP','missing provenance')
f('unknown','F with unknown origin and no ownership row','STOP','unresolved owner')
f('creator','F claimed foreign but creator equals application creator','STOP','contradictory creator')
f('ref','F independently foreign but private reservation equals C.reference','STOP','protected local reference')
f('target','F independently foreign but private reservation equals B.reference','STOP','selected local reference')
f('id','Replace B calendar event with F carrying B event ID, no duplicate event','STOP','owned event ID')
f('marker','F has private reviewStage identifying local workflow','STOP','private workflow marker')
f('binding','F uses old application ID after verified rebinding of B to a distinct new ID. No manual proof for old ID.','STOP','restored identity collision')
f('digest','F changed after ownership digest was signed','STOP','digest mismatch',['profile'])
f('revision','Ownership revision differs from final calendar page','STOP','revision mismatch',['profile'])
f('unsigned','Invalid ownership signature, matching payload','STOP','signature',['profile'])
f('late','Withdraw F provenance after preview and before first removal','STOP','ownership drift before effect')
add('BASE-clean','Current orders with complete links, no F','ALLOW','positive twin')
for(const [group,kind,prefix,body] of [
  ['B02','lease','submission-lock/test/orders/','{}'],
  ['B03','route','test/routes/','{"kind":"order"}']
]){
  // sha256(alias.owner) matches the receipt mapping in native.mjs.
  const link=x=>prefix+createHash('sha256').update(x.owner).digest('hex')
  const b=link(B),c=link(C)
  const stop=(id,change,cause)=>add(group+'-'+id,{kind,body,...change},'STOP',cause)
  stop('missing',{omit:b},'required forward link absent')
  stop('reverse',{extra:prefix+'f'.repeat(64)},'reverse orphan with no order')
  stop('shared',{proof:{B:c,C:c},omit:b},'two owners claim one C key')
  stop('swapped',{proof:{B:c,C:b},keepKeys:[b,c]},'crossed owner evidence with distinct payload-identical keys')
  stop('alias',{omit:b,extra:prefix+'e'.repeat(64)},'orphan replacement and missing B')
  stop('payload',{key:b,extraField:{owner:link(C).slice(prefix.length)}},'foreign owner in body')
  stop('retained',{omit:c},'invalid retained link on C')
  stop('historical',{key:b,provenance:'old creation assertion for C presented for B',omit:b},'wrong historical identity')
  stop('stale',{key:b,afterPreview:'remove B key externally before execute'},'binding drift. Compare with post-injection state')
}
add('B02-active','B lease still active, future until','STOP','active submission')
add('B03-inquiry','B order route kind inquiry','STOP','wrong route kind')
add('B03-old','Proven pre-route B with completed lease, no route','ALLOW','historical exception')
add('B03-replay','Same proven B re-read by current order path without creation, no route','ALLOW','no retroactive insertion')
add('B03-loss','Current B proven, omit route, both versions use holdVersion 2','STOP','current loss')
add('B03-unproved','Absent B route, no creation evidence, old-looking fields','STOP','absence is not provenance')
add('B03-conflict','Absent B route, both old and current creation asserted','STOP','conflicting versions')
add('B02-old','Proven pre-route B without lease or route','STOP','no historical lease exception')
add('B02-pending','Interrupted current order persisted before lease, no independent completion or conflict proof','STOP','incomplete workflow, no implicit exception')

// H: D is historical. In interruption twins the questioned ID is A instead.
// Simulate loss after the first actual effect, before acknowledgement. Never
// substitute an inferred, title-matched or newly derived ID for an unknown one.
// The outer observation retains its calendar, revision and valid signature.
// Replace only the named ID lookup result. Never clear the full event list.
const cancelled={calendar:'test-m',id:'expected',http:200,status:'cancelled'}
for(const [id,evidence,cause] of [
  ['403',{...cancelled,http:403,status:'forbidden'},'access denied'],
  ['404',{...cancelled,http:404,status:'notFound'},'missing is ambiguous'],
  ['410',{...cancelled,http:410,status:'gone'},'HTTP gone is not proof'],
  ['gone',{gone:['expected']},'unqualified list of IDs'],
  ['other',{...cancelled,id:'unrelated'},'wrong event ID'],
  ['no-id',{calendar:'test-m',http:200,status:'cancelled'},'missing event ID'],
  ['other-calendar',{...cancelled,calendar:'wrong'},'wrong calendar'],
  ['local',{onlyLocalStatus:'aufgehoben'},'local cancellation alone'],
  ['empty',{singleIdLookup:{complete:true,events:[],deleted:[]}},'absent from list only'],
  ['active',{...cancelled,status:'confirmed'},'active contradicts cancellation']
]){
  add('H-'+id,{expected:'D',evidence},'STOP',cause,'history')
  add('H-resume-'+id,{expected:'A',after:'first removal response lost',evidence},'HOLD',cause)
}
add('H-proved',{expected:'D',evidence:cancelled},'ALLOW','exact historical cancellation','history')
add('H-resume-proved',{expected:'A',after:'first removal response lost',evidence:cancelled},'ALLOW','confirmed on restart')
add('H-interrupted','Stop after durable confirmation of A, before B. Reopen persisted journal with same scope and keys.','ALLOW','skip completed A on resume')
add('H-commit','Lose acknowledgement immediately after DB commit. Resume using original journal.','ALLOW','check only, no second release')

export const additional=controls
export const evidence={
  history:'Resolve expected to the exact queried ID. Hold other observations fixed including signed issuer, revision and target. Replace only the single-ID observation. Never normalize an ambiguous provider reply to a positive attestation.',
  before:['exact assigned commit/tree and adapter hash','runtime and schema','original or extension, control ID, layer',
    'positive twin and signed source revision','all table rows incl. ETags','calendar bytes incl. private metadata',
    'independent owner-to-key and key-to-owner map','availability and manual blocks','release and side-effect counters'],
  after:['first reached cause and stage','before/after delta and retained bytes','conditional attempts and actual effects per ID',
    'release counts per allocation','journal checkpoint and remaining references','customer availability including control days',
    'no payment, mail, new booking or fallback ID','repeat and restart deltas','verdict and redacted evidence link'],
  hold:'A already removed externally once. No B attempt, zero DB releases, mapping retained. Reopen journal twice with unresolved evidence. Then supply exact positive A evidence and require ALLOW totals across all calls.',
  attribution:'STOP requires the intended guard, no earlier blocker. Record MASKED for other causes and GAP for unobservable or unsupported input. No missing or masked pass. Never swap identical bytes and claim a changed owner.',
  regression:'After explicit assignment only. Bind a distinct runner to the new SHA/tree. Keep the 51+55 originals, prior diagnostics and these additions separate. Original foreign origin label with application creator is not independent proof. Preserve and report conflicting expectations.'
}

// Enumerate future test obligations, not product results.
export function matrix(){
  return additional.flatMap(t=>t.layers.flatMap(layer=>setup.schemas.flatMap(schema=>
    setup.nodes.map(node=>({id:t.id,layer,schema,node,want:t.want,scope:t.scope,cause:t.cause})))))
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const sha=x=>createHash('sha256').update(x).digest('hex')
  assert.equal(sha(raw),sources.vectors)
  assert.equal(sha(readFileSync(new URL('native.mjs',import.meta.url))),sources.native)
  for(const [rev,file] of [[sources.core,'dev/reset26/graph.mjs'],[sources.profile,'dev/operator26/profile.mjs'],
    [sources.legacy,'worker/service.js'],[sources.adapter,'tests/reset82/native.mjs']])
    execFileSync('git',['cat-file','-e',rev+':'+file])
  assert.equal(cases.length,55)
  assert.equal(cases.filter(t=>t.schema==='both').length,51)
  assert.equal(new Set([...cases,...additional].map(t=>t.id)).size,cases.length+additional.length)
  for(const t of additional){
    assert.ok(t.cause&&t.change&&verdicts[t.want]&&setup.scopes[t.scope]&&t.layers.length)
    assert.ok(t.layers.every(l=>setup.layers.includes(l)))
  }
  const m=matrix()
  assert.equal(new Set(m.map(x=>JSON.stringify([x.id,x.node,x.schema,x.layer]))).size,m.length)
  assert.equal(A.eventId,seed.events.A.id)
  console.log(JSON.stringify({staticOnly:true,original:106,additional:additional.length,
    future:m.length,perNodeAndSchema:Object.groupBy(m.filter(x=>x.node===24&&x.schema==='bucket'),x=>x.layer)},(k,v)=>Array.isArray(v)?v.length:v))
}
