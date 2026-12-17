// #55 · regression evidence for #36 TEL-01. Run with the extracted customer
// package as argv[2]. The two discrepancies are observations, not approvals.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {reviewFixture,origin} from './fixture.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const received=Date.parse('2027-06-08T10:00:00+02:00')
for(const [surface,timeSlot,call] of [
  ['sonstiges','vormittag',true],
  ['rasen','absprache',true],
  ['rasen','vormittag',false],
  ['hartflaeche','vormittag',true],
]) test('TEL-01 · Ist-Beleg '+surface+' / '+timeSlot,async t=>{
  const own=surface==='hartflaeche'
  const f=await reviewFixture(t)
  f.env.REVIEW.clock={preparationHours:2,handoverHour:10,durationHours:24}
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
  t.after(()=>browser.close())
  const page=await browser.newPage({timezoneId:'Europe/Berlin',serviceWorkers:'block'})
  page.setDefaultTimeout(6500)
  await page.clock.setFixedTime(new Date(received))
  const failures=[]
  page.on('pageerror',err=>failures.push(err.message))
  await page.route('**/*',async route=>{
    const req=route.request()
    if(new URL(req.url()).origin!==origin){
      failures.push('unexpected external request')
      return route.abort()
    }
    const response=await f.request(new Request(req.url(),{
      method:req.method(),headers:req.headers(),body:req.postDataBuffer()
    }))
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
      body:Buffer.from(await response.arrayBuffer())})
  })
  let now=received
  t.mock.method(Date,'now',()=>now)
  await page.goto(origin+'/huepfburgen/mini-zirkus/?datum=2027-06-10#buchung')
  for(const name of ['firstName','lastName','deliveryStreet','deliveryCity','addressPostal','email','phone'])
    await page.locator('#field-'+name).fill(f.order.values[name])
  await page.locator('select[name=timeSlot]').selectOption(timeSlot)
  await page.locator('select[name=surface]').selectOption(surface)
  await page.locator('textarea[name=notes]').fill('DEV · Aufstellung und Verankerung besprechen')
  for(const name of ['termsAccepted','privacyAccepted']) await page.locator('#field-'+name).check()
  const payment=page.locator('input[name=payment]')
  if(own) {
    await payment.last().check()
    await page.locator('[value="safety-set-2"]').uncheck()
    assert.ok(await payment.last().isDisabled())
  }
  await payment.first().check()
  const submit=page.locator('aside[aria-labelledby=warenkorb] button[type=submit]')
  await submit.click()
  const answer=page.waitForResponse(origin+'/api/bestellen')
  await submit.click()
  const response=await answer
  assert.equal(response.status(),200)
  const receipt=await response.json()
  const panel=page.locator('#bestaetigt').locator('..')
  const body=await panel.innerText()
  assert.ok(body.includes(receipt.reference))
  const [o]=f.orders()
  assert.equal(o.reference,receipt.reference)
  assert.equal(o.s.date,'2027-06-10')
  assert.deepEqual(o.s.extras,surface==='rasen'?['safety-set-1']:[])
  assert.equal(o.v.surface,surface)
  assert.equal(o.v.timeSlot,timeSlot)
  assert.equal(o.review.clock.receivedAt,received)
  assert.equal(o.review.clock.short,call)
  assert.equal(receipt.callRequested,call)
  const sent=()=>f.mails.filter(m=>m.to.address===o.v.email)
  assert.equal(sent().filter(m=>m.text.includes('Bitte rufen Sie uns')).length,Number(call))
  const shown=body.includes('Bitte rufen Sie uns')
  if(call && !shown) t.diagnostic('TEL-01 · Vorbefund: Anrufbitte in Mail und Antwort, fehlt im Browser.')
  assert.equal(shown,own)
  now+=86400000
  assert.equal(o.review.clock.dueAt,now)
  await f.tick()
  await f.tick()
  assert.equal(sent().filter(m=>m.text.includes('Sie müssen nichts weiter tun')).length,1)
  if(call) t.diagnostic('TEL-01 · Vorbefund: Verzögerungsmail nach 24 h widerspricht offener Anrufbitte.')
  assert.equal(f.orders()[0].review.phase,'pending')
  assert.deepEqual(f.events.map(e=>e.extendedProperties.private.reservation),[receipt.reference])
  assert.equal(f.posts.length,0)
  assert.deepEqual(failures,[])
})
