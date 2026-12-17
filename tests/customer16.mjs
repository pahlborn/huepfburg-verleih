// #55/#56 · node tests/customer16.mjs <unpacked package> after build:booking.
// Optional HB_DESK_URL=http://127.0.0.1:PORT uses the partner server, freshly
// seeded with 12 mats at examples.received. Only the booking POST is bridged.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {reviewFixture,origin} from './fixture.mjs'
import {openDesk} from '../dev/disposition/desk.mjs'
import {received,seed,slot} from '../dev/disposition/examples.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
function service(t) {
  if(process.env.HB_DESK_URL){
    const url=new URL('/api/dispo',process.env.HB_DESK_URL)
    assert.equal(url.hostname,'127.0.0.1')
    assert.equal(url.protocol,'http:')
    const local=globalThis.fetch // before fixture replaces outbound transports
    return async command=>{
      const response=await local(url,{method:'POST',redirect:'error',
        headers:{'Content-Type':'application/json',Origin:url.origin},body:JSON.stringify(command)})
      return response.json()
    }
  }
  const dir=mkdtempSync(join(tmpdir(),'hb16-browser-'))
  const path=join(dir,'dev.db')
  seed(path,{mats:12})
  const desk=openDesk(path,{now:()=>received})
  t.after(()=>{desk.close();rmSync(dir,{recursive:true})})
  return desk.run
}

test('D01 R02 · Kundenformular bis zur gebundenen Kalenderposition',async t=>{
  const run=service(t)
  const f=await reviewFixture(t)
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
  t.after(()=>browser.close())
  const page=await browser.newPage({timezoneId:'Europe/Berlin',serviceWorkers:'block'})
  page.setDefaultTimeout(10000)
  await page.clock.setFixedTime(new Date(received))
  const failures=[],submissions=[]
  page.on('pageerror',err=>failures.push(err.message))
  await page.route('**/*',async route=>{
    const req=route.request()
    const url=new URL(req.url())
    if(url.origin!==origin){
      failures.push('unexpected external request')
      return route.abort()
    }
    if(req.method()==='POST' && url.pathname==='/api/bestellen'){
      const payload=req.postDataJSON()
      submissions.push(payload)
      const result=await run({action:'online',payload,slot})
      return route.fulfill({status:result.ok?200:409,json:result.receipt??result})
    }
    const response=await f.request(new Request(req.url(),{method:req.method(),headers:req.headers()}))
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
      body:Buffer.from(await response.arrayBuffer())})
  })
  t.mock.method(Date,'now',()=>received)
  await page.goto(origin+'/huepfburgen/mini-zirkus/?datum=2027-06-10#buchung')
  for(const name of ['firstName','lastName','deliveryStreet','deliveryCity','addressPostal','email','phone'])
    await page.locator('#field-'+name).fill(f.order.values[name])
  await page.locator('select[name=timeSlot]').selectOption('vormittag')
  await page.locator('select[name=surface]').selectOption('rasen')
  for(const name of ['termsAccepted','privacyAccepted']) await page.locator('#field-'+name).check()
  await page.locator('input[name=payment]').first().check()
  const submit=page.locator('aside[aria-labelledby=warenkorb] button[type=submit]')
  await submit.click()
  const answer=page.waitForResponse(origin+'/api/bestellen')
  await submit.click()
  const response=await answer
  const receipt=await response.json()
  assert.equal(response.status(),200,receipt.message)
  assert.match(receipt.reference,/^TEST-/)
  assert.ok((await page.locator('#bestaetigt').locator('..').innerText()).includes(receipt.reference))
  assert.equal(submissions.length,1)
  assert.deepEqual(submissions[0].selection.extras,['safety-set-1'])
  assert.deepEqual(f.orders(),[])
  const calendar=await run({action:'calendar',from:slot.pack,to:slot.ready})
  assert.ok(calendar.ok,calendar.message)
  const [o]=calendar.orders
  assert.equal(calendar.orders.length,1)
  assert.equal(o.ref,receipt.reference)
  assert.equal(o.source,'online')
  assert.equal(o.status,'held')
  assert.deepEqual(o.slot,{...slot,collection:false})
  assert.equal(o.clock.receivedAt,received)
  assert.equal(o.dueAt,Date.parse('2027-05-04T10:00:00+02:00'))
  assert.deepEqual(Object.fromEntries(o.lines.map(l=>[l.id,l.held])),
    {M:1,mat:5,bag:1,fan:1,vest:2,wind:1})
  assert.equal(o.mat.free,7)
  assert.deepEqual(failures,[])
  t.diagnostic('DEV · '+o.ref+' · Mini-Zirkus · 5/12 Matten vorgemerkt')
})
