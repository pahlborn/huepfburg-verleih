// PI-HB-01 / MS2 2A R03. Synthetic DEV orders via two independent desks.
// node --test dev/disposition/r03-integrity.test.mjs
// HB_R03_ENGINES=sqlite,innodb also runs against isolated local InnoDB instances.
import assert from 'node:assert/strict'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {openInnoDesk} from '../innodb/desk.mjs'
import {connection, startLocal} from '../innodb/local.mjs'
import {importFixture, install} from '../innodb/migrate.mjs'
import {openJournal} from '../lager-journal/journal.mjs'
import {openDesk} from './desk.mjs'
import {received, seed, slot} from './examples.mjs'

const engines = (process.env.HB_R03_ENGINES ?? 'sqlite').split(',')
assert(engines.every(e => ['sqlite', 'innodb'].includes(e)))
const reserve = (model, fullSet = true) => ({
  action: 'reserve', model, ref: model, key: 'reserve-' + model, slot, kit: true, fullSet,
  reason: 'DEV Materialprüfung', surface: 'rasen',
})
const command = ({ref, version}, action, extra = {}) => ({
  ref, version, action, key: [ref, version, action].join('/'), ...extra,
})
const mat = o => o.lines.find(l => l.id === 'mat')
const one = l => ({positionIds: [l.positionId]})
const issue = o => command(o, 'issue', {positionIds: o.lines.map(l => l.positionId)})
const correction = (o, step) => command(o, 'correct', {
  ...one(mat(o)), step, confirmed: true, reason: 'DEV Korrektur',
})
const clean = {clean: true, dry: true, passed: true, reason: 'Sauber und trocken'}
const wet = {clean: true, dry: false, passed: false, reason: 'Nass'}

async function setup(t, engine, mats = 6, separateFan = false) {
  const dir = mkdtempSync(join(tmpdir(), 'r03-integrity-'))
  const path = join(dir, 'dev.sqlite')
  const desks = []
  let at = received, server, db
  const options = {actor: 'DEV Material', now: () => at}
  t.after(async () => {
    try {
      await Promise.all(desks.map(d => d.close()))
    } finally {
      if (server) {
        db?.destroy()
        await server.close()
      } else db?.close()
      rmSync(dir, {recursive: true, force: true})
    }
  })
  seed(path, {mats})
  if(separateFan){
    const journal=openJournal(path,{fixture:['catalog','stock','inspection']})
    try{
      journal.write('fixture',{id:'separate',date:'2027-01-02',articleId:'fan',kind:'inventory',
        part:'fan-1',number:'INV-P-FAN',equipment:['P-fan']})
      journal.write('fixture',{id:'extra',date:'2027-01-02',articleId:'fan',kind:'in',qty:1,
        part:'fan-3',inventory:'INV-C-FAN',equipment:['C-fan'],reason:'Eigenes Hauptgebläse'})
      journal.write('fixture',{id:'pass',date:'2027-01-02',articleId:'fan',kind:'inspect',part:'fan-3',result:'pass'})
    }finally{journal.close()}
  }
  if (engine === 'innodb') {
    server = await startLocal()
    db = await connection(server.socket)
    await install(db)
    await importFixture(db, path)
  } else db = new DatabaseSync(path)
  for (let i = 0; i < 2; i++) {
    desks.push(server ? await openInnoDesk({...options, socket: server.socket}) : openDesk(path, options))
  }
  const [desk, other] = desks
  const sql = async q => server ? (await db.query(q))[0] : db.prepare(q).all()
  async function run(c) {
    const r = await desk.run(c)
    assert.equal(r.ok, true, [c.action, c.step, r.code, r.message].join(' '))
    return r.order
  }
  async function book(model, fullSet) {
    return run(command(await run(reserve(model, fullSet)), 'confirm'))
  }
  async function pack(order) {
    at = slot.pack
    for (const l of order.lines) order = await run(command(order, 'pack', one(l)))
    return run(command(order, 'finishPack'))
  }
  async function issued() {
    const order = await pack(await book('P'))
    at = slot.start
    const out = await run(issue(order))
    at = slot.end
    assert.equal(mat(out).issued, 6)
    return out
  }
  const read = ref => run({action: 'read', ref})
  return {desk, other, sql, run, book, pack, issued, read, time: value => { at = value }}
}

for (const engine of engines) {
  test(engine + ' · letzte Matten nur einmal binden und Ausgabe ohne Packabschluss abweisen', async t => {
    const f = await setup(t, engine)
    const pair = await Promise.all([f.desk.run(reserve('M')), f.other.run(reserve('P'))])
    assert.equal(pair.filter(r => r.ok).length, 1)
    assert.equal(pair.find(r => !r.ok).code, 'CONFLICT')
    const winner = pair.find(r => r.ok).order
    assert.equal((await f.sql('SELECT ref FROM lag_reservation')).length, 1)
    assert.equal((await f.sql("SELECT held FROM lag_line WHERE article='mat'"))[0].held, winner.ref === 'M' ? 5 : 6)
    const order = await f.run(command(winner, 'confirm'))
    f.time(slot.start)
    const before = await f.read(order.ref)
    for (const c of [command(order, 'issue', {all: true}), issue(order)]) {
      assert.equal((await f.desk.run(c)).ok, false)
      assert.deepEqual(await f.read(order.ref), before)
    }
  })

  test(engine + ' · falsches Einzelstück bei korrekter Zeilenzahl erkennen', async t => {
    const f = await setup(t, engine)
    await f.book('M', false)
    // Synthetic fault: even a valid foreign key must not substitute for the booked fan.
    await f.sql("UPDATE lag_line SET part='wind-1', article='wind' WHERE ref='M' AND article='fan'")
    f.time(slot.pack)
    const order = await f.read('M')
    assert.deepEqual(order.lines.map(l => l.id), ['M', 'bag', 'wind'])
    const result = await f.desk.run(command(order, 'pack', one(order.lines[0])))
    assert.equal(result.code, 'CONFLICT')
    assert.deepEqual(await f.read('M'), order)
  })

  test(engine + ' · gemeinsame Charge 5 + 6 vollständig packen, überfällig sperren und einmal ausgeben', async t => {
    const f = await setup(t, engine, 11)
    const m = await f.book('M'), p = await f.book('P')
    assert.deepEqual([mat(m).part, mat(m).held, mat(p).part, mat(p).held], ['mat-1', 5, 'mat-1', 6])
    const packed = [await f.pack(m), await f.pack(p)]
    f.time(slot.ready + 1)
    const scenario = {from: slot.ready + 1, to: slot.ready + 1000}
    assert.equal((await f.desk.stock({action: 'read', scenario})).summary.mat.free, 0)
    // The read above never mutates the dispatch clock or booking.
    f.time(slot.start)
    const [a, b] = await Promise.all([f.desk.run(issue(packed[0])), f.other.run(issue(packed[1]))])
    assert(a.ok && b.ok, a.message ?? b.message)
    assert.deepEqual([mat(a.order).issued, mat(b.order).issued], [5, 6])
    const repeat = await f.other.run(issue(packed[0]))
    assert.deepEqual(repeat.order, a.order)
    const material = (await f.desk.stock({action: 'read'})).material.find(l => l.id === 'mat')
    assert.deepEqual(material.history.filter(h => h.action === 'issue').map(h => h.qty).sort(), [5, 6])
  })

  test(engine + ' · gleichzeitige Teilkorrekturen behalten frühere Mengen und Rückgabezeit', async t => {
    const f = await setup(t, engine)
    let o = await f.issued()
    const pos = one(mat(o))
    o = await f.run(command(o, 'return', {...pos, qty: 2}))
    f.time(slot.end + 1000)
    o = await f.run(command(o, 'return', {...pos, qty: 3}))
    const c = correction(o, 'return')
    const pair = await Promise.all([f.desk.run(c), f.other.run({...c, key: 'concurrent'})])
    assert.equal(pair.filter(r => r.ok).length, 1)
    assert.equal(pair.find(r => !r.ok).code, 'VERSION')
    o = await f.read(o.ref)
    assert.deepEqual([mat(o).returned, mat(o).returnedAt], [2, slot.end])
    o = await f.run(command(o, 'return', {...pos, qty: 3}))
    o = await f.run(command(o, 'check', {...pos, qty: 4, ...clean}))
    o = await f.run(command(o, 'release', {...pos, qty: 1}))
    o = await f.run(command(o, 'release', {...pos, qty: 2}))
    const release = correction(o, 'release')
    const both = await Promise.all([f.desk.run(release), f.other.run(release)])
    assert(both.every(r => r.ok))
    const after = await f.read(o.ref)
    assert.equal(after.version, o.version + 1)
    const l = mat(after)
    assert.deepEqual([l.issued, l.returned, l.checked, l.cleared], [6, 5, 4, 1])
    const row = (await f.desk.stock({action: 'read'})).material.find(x => x.id === 'mat')
    assert.deepEqual(row.history.filter(h => h.action === 'correct').map(h => [h.step, h.qty]),
      [['return', 3], ['release', 2]])
  })

  test(engine + ' · spätere Beanstandung korrigieren, frühere Teilfreigabe behalten', async t => {
    const f = await setup(t, engine)
    let o = await f.issued()
    const pos = one(mat(o))
    o = await f.run(command(o, 'return', {...pos, qty: 5}))
    o = await f.run(command(o, 'check', {...pos, qty: 4, ...clean}))
    o = await f.run(command(o, 'release', {...pos, qty: 1}))
    o = await f.run(command(o, 'check', {...pos, qty: 1, ...wet}))
    assert.equal(mat(o).failed, true)
    assert.equal((await f.desk.run(command(o, 'release', {...pos, qty: 1}))).code, 'CONFLICT')
    assert.deepEqual(await f.read(o.ref), o)
    o = await f.run(correction(o, 'check'))
    assert.deepEqual([mat(o).failed, mat(o).checked, mat(o).cleared], [false, 4, 1])
  })

  test(engine + ' · korrigierte Beanstandung nicht noch einmal als letzte Prüfung werten', async t => {
    const f = await setup(t, engine)
    let o = await f.issued()
    const pos = one(mat(o))
    o = await f.run(command(o, 'return', {...pos, qty: 5}))
    for (let i = 0; i < 2; i++) o = await f.run(command(o, 'check', {...pos, qty: 2, ...clean}))
    o = await f.run(command(o, 'check', {...pos, qty: 1, ...wet}))
    o = await f.run(correction(o, 'check'))
    assert.deepEqual([mat(o).failed, mat(o).checked], [false, 4])
    await f.run(correction(o, 'check'))
    assert.equal(mat(await f.read(o.ref)).checked, 2)
  })
  test(engine + ' · Korrektur bei geteilter Charge und verschachtelten Teilmengen', async t => {
    const f = await setup(t, engine, 11)
    const p = await f.book('P')
    const m = await f.book('M')
    const packed = await f.pack(p)
    const other = await f.pack(m)
    f.time(slot.start)
    let o = await f.run(issue(packed))
    f.time(slot.end)
    const pos = one(mat(o))
    o = await f.run(command(o, 'return', {...pos, qty: 5}))
    o = await f.run(command(o, 'check', {...pos, qty: 2, ...clean}))
    o = await f.run(command(o, 'release', {...pos, qty: 1}))
    o = await f.run(command(o, 'check', {...pos, qty: 2, ...clean}))
    assert.equal(mat(o).lastStep, 'check')
    assert.equal((await f.desk.run(correction(o, 'release'))).code, 'CONFLICT')
    o = await f.run(correction(o, 'check'))
    assert.deepEqual([mat(o).checked, mat(o).cleared, mat(o).lastStep], [2, 1, 'release'])
    o = await f.run(correction(o, 'release'))
    assert.deepEqual([mat(o).checked, mat(o).cleared], [2, 0])
    assert.equal(mat(await f.read(other.ref)).held, 5)
    assert.equal(mat(await f.read(other.ref)).issued, 0)
  })

}

import {plan} from '../kalender/plan.mjs'
import {sample} from './online.mjs'
import {writeFileSync} from 'node:fs'

for(const engine of engines)for(const issued of [false,true]){
  test(engine+' · I01 Mini-Zirkus · '+(issued?'Ausgabe bis Freigabe':'gepackt ohne Ausgabe'), async t=>{
    const f=await setup(t,engine)
    const ready=Date.parse('2027-06-11T00:00:00+02:00')
    const day='2027-06-11'
    const initial=await f.run({...reserve('M',false),slot:{...slot,ready}})
    let o=await f.pack(await f.run(command(initial,'confirm')))
    const next=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+7*86400000:v]))
    const payload=await sample('M',next,[])
    const query=async c=>{
      const r=await f.desk.run(c)
      assert.ok(r.ok,r.code+' '+r.message)
      return r
    }
    async function compare(stage,at,blocked){
      f.time(at)
      const view=await query({action:'calendar',from:ready,to:ready+86400000})
      const week=await query({action:'calendar',from:ready-4*86400000,to:ready+3*86400000})
      const html=plan({...week,day})
      const row=html.split('<th scope="row">Mini-Zirkus</th>')[1].split('</tr>')[0]
      const cell=row.split('<td ')[5].split('</td>')[0]
      const available=await query({action:'availability',slug:'mini-zirkus'})
      const stock=await f.desk.stock({action:'read',scenario:{from:ready,to:ready+86400000}})
      const attempt=await f.desk.run({action:'online',payload,preview:true})
      const actual={free:stock.summary.M.free,day:available.days.includes(day),
        count:view.orders.filter(x=>x.ref===o.ref).length,tile:(cell.match(/data-open="M"/g)??[]).length,
        agenda:html.split('class="panel day-list"')[1].split('</section>')[0].includes('data-open="M"'),
        request:attempt.ok}
      console.log(engine,stage,JSON.stringify(actual),attempt.code??'OK')
      if(process.env.HB_I01_CAPTURE&&engine==='sqlite')
        writeFileSync(join(process.env.HB_I01_CAPTURE,stage+'.html'),html)
      assert.equal(week.orders.filter(x=>x.ref===o.ref).length,1)
      if(blocked){
        assert.equal(attempt.code,'CONFLICT')
        assert.match(cell,/Gesperrt/)
        if(!issued)assert.match(cell,/Gepackt · Ausgabe offen/)
      }
      // The public lead time excludes today. Compare the same future date
      // as the second website request, including a different calendar week.
      const future=await query({action:'calendar',from:next.pack,to:next.ready})
      const futureHtml=plan({...future,day:payload.selection.date})
      assert.equal(available.days.includes(payload.selection.date),blocked)
      assert.equal(future.orders.filter(x=>x.ref===o.ref).length,Number(blocked))
      assert.equal(futureHtml.split('<table')[1].split('</table>')[0]
        .includes('data-new="M" data-date="'+payload.selection.date+'"'),!blocked)
      assert.deepEqual(actual,{free:blocked?0:1,day:blocked,count:Number(blocked),
        tile:Number(blocked),agenda:blocked,request:!blocked})
    }
    if(!issued){
      await compare('before',ready-1,false)
      await compare('packed',ready,true)
      await compare('later',ready+1,true)
      assert.equal((await f.desk.run(issue(o))).ok,false)
      return
    }
    f.time(slot.start)
    o=await f.run(issue(o))
    await compare('issued',ready,true)
    o=await f.run(command(o,'return',one(o.lines.find(l=>l.id==='M'))))
    await compare('partial',ready+1,true)
    const rest=o.lines.filter(l=>!l.returned).map(l=>l.positionId)
    o=await f.run(command(o,'return',{positionIds:rest}))
    const positionIds=o.lines.map(l=>l.positionId)
    o=await f.run(command(o,'check',{positionIds,...clean}))
    await compare('checked',ready+2,true)
    await f.run(command(o,'release',{positionIds}))
    await compare('released',ready+3,false)
  })
}

for(const engine of engines)test(engine+' · I01 Pflichtgebläse und optionale Matten getrennt',async t=>{
  const f=await setup(t,engine)
  let o=await f.pack(await f.book('P'))
  f.time(slot.start)
  o=await f.run(issue(o))
  const ready=slot.ready, date='2027-06-11'
  const next=Object.fromEntries(Object.entries(slot).map(([k,v])=>[k,typeof v==='number'?v+7*86400000:v]))
  async function available(model,expected){
    const payload=await sample(model,next,[])
    const r=await f.desk.run({action:'availability',slug:payload.selection.slug})
    assert.equal(r.days.includes(date),!expected)
    const preview=await f.desk.run({action:'online',payload,preview:true})
    assert.equal(preview.ok,expected,model+' '+preview.message)
    const range=await f.desk.run({action:'calendar',from:ready,to:ready+86400000})
    const html=plan({...range,day:date})
    assert.equal(html.split('<table')[1].split('</table>')[0].includes('data-new="'+model+'" data-date="'+date+'"'),expected)
  }
  await available('P',true)
  f.time(ready)
  const release=async lines=>{
    const positionIds=lines.map(l=>l.positionId)
    o=await f.run(command(o,'return',{positionIds}))
    o=await f.run(command(o,'check',{positionIds,...clean}))
    o=await f.run(command(o,'release',{positionIds}))
  }
  await release(o.lines.filter(l=>!['fan','mat'].includes(l.id)))
  await available('P',false)
  await available('C',false)
  await available('M',true)
  await release(o.lines.filter(l=>l.id==='fan'))
  await available('P',true)
  await available('C',true)
  const extra=await sample('P',next,['safety-set-1'])
  assert.equal((await f.desk.run({action:'online',payload:extra,preview:true})).code,'CONFLICT')
  await release([mat(o)])
  assert.equal((await f.desk.run({action:'online',payload:extra,preview:true})).ok,true)
})

for(const engine of engines)test(engine+' · Q01 reguläre Hauptgebläsebindung am 10.06.',async t=>{
  const f=await setup(t,engine)
  const date='2027-06-10'
  const from=Date.parse(date+'T00:00:00+02:00'),to=from+86400000
  const clown=await sample('C',slot,[])
  async function compare(stage,bound){
    const view=await f.desk.run({action:'calendar',from:from-86400000,to:to+86400000})
    assert.ok(view.ok,view.message)
    const table=plan({...view,day:date}).split('<table')[1].split('</table>')[0]
    const stock=await f.desk.stock({action:'read',scenario:{from,to}})
    assert.equal(stock.summary.fan.free,bound?1:2)
    assert.equal(stock.material.find(p=>p.part==='fan-1').ref,bound?'P':null)
    assert.equal(stock.material.find(p=>p.part==='fan-2').ref,null)
    for(const model of ['M','C']){
      const payload=model==='C'?clown:await sample(model,slot,[])
      const {days}=await f.desk.run({action:'availability',slug:payload.selection.slug})
      const blocked=bound&&model==='C'
      const plus=d=>table.includes('data-new="'+model+'" data-date="'+d+'"')
      for(const other of ['2027-06-09','2027-06-11']){
        assert.equal(days.includes(other),false)
        assert.ok(plus(other))
      }
      const result=await f.desk.run({action:'online',payload,preview:!blocked})
      const facts={listed:days.includes(date),plus:plus(date),request:result.code??'OK'}
      console.log(engine,stage,model,facts)
      if(blocked){
        assert.equal((await f.desk.run({action:'list'})).orders.length,1)
        assert.match(result.message,/fan|Gebläse/)
      }
      assert.deepEqual(facts,{listed:blocked,plus:!blocked,request:blocked?'CONFLICT':'OK'})
      if(blocked)assert.match(table,/Gebläse gebunden/)
    }
  }
  await compare('frei',false)
  const o=await f.book('P',false)
  assert.equal(o.fan,'fan-1')
  await compare('gebucht',true)
  await f.run(command(o,'cancel',{reason:'DEV Freigabe'}))
  await compare('freigegeben',false)
  const result=await f.desk.run({action:'online',payload:clown})
  assert.ok(result.ok,result.message)
})

for(const engine of engines)test(engine+' · Q01 eigenes Hauptgebläse bleibt buchbar',async t=>{
  const f=await setup(t,engine,6,true)
  const party=await f.book('P',false)
  assert.equal(party.fan,'fan-1')
  const payload=await sample('C',slot,[])
  const {days}=await f.desk.run({action:'availability',slug:payload.selection.slug})
  assert.ok(!days.includes(payload.selection.date))
  const view=await f.desk.run({action:'calendar',from:slot.pack,to:slot.ready})
  assert.match(plan({...view,day:payload.selection.date}),/data-new="C" data-date="2027-06-10"/)
  const result=await f.desk.run({action:'online',payload})
  assert.ok(result.ok,result.message)
  assert.equal(result.order.fan,'fan-3')
})
