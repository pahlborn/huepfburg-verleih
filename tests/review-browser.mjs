// node tests/review-browser.mjs <unpacked bundle>
// Requires playwright and Chromium. Intercept every request before the network.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {randomUUID} from 'node:crypto'
import {reviewFixture, origin, day} from './fixture.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
for (const own of [false,true]) for (const width of [360,1366]) {
  test((own?'A04-03 · ':'')+'TC-005/006/007/009 · packaged UI '+width+'px', async t=>{
    const f=await reviewFixture(t)
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
    t.after(()=>browser.close())
    const context=await browser.newContext({viewport:{width,height:800},serviceWorkers:'block'})
    const failures=[]
    context.on('page',page=>{
      page.setDefaultTimeout(10000)
      page.on('pageerror',error=>failures.push(error.message))
      page.on('dialog',dialog=>dialog.accept())
    })
    await context.route('**/*',async route=>{
      const req=route.request()
      const url=new URL(req.url())
      if(url.origin!==origin) {
        failures.push('unexpected external request')
        return route.abort()
      }
      if(url.pathname==='/checkout') return route.fulfill({body:'Synthetic checkout'})
      const response=await f.request(new Request(req.url(),{
        method:req.method(),headers:req.headers(),body:req.postDataBuffer()
      }))
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
        body:Buffer.from(await response.arrayBuffer())})
    })
    async function reserve(n) {
      const selection={...f.order.selection,date:day(n),endDate:day(n)}
      const response=await f.book({...f.order,key:randomUUID(),selection})
      assert.equal(response.status,200)
      const {reference}=await response.json()
      assert.ok(reference)
      return reference
    }
    if (own) f.order.values.surface='hartflaeche'
    if (own) f.order.values.notes='Eigene Absicherung <b>prüfen</b>'
    const accepted=await reserve(30)
    const rejected=await reserve(37)
    const admin=await context.newPage()
    await admin.goto(origin+'/api/pruefen')
    const key=admin.locator('input[type=password]')
    await key.fill(f.adminKey)
    await key.press('Enter')
    const card=reference=>admin.locator('article').filter({hasText:reference})
    await card(accepted).waitFor()
    assert.equal(await admin.locator('article').count(),2)
    assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await card(rejected).getByRole('button',{name:'Ablehnen'}).click()
    await card(accepted).waitFor()
    assert.equal(f.orders().find(o=>o.reference===rejected).review.phase,'rejected')
    assert.deepEqual((await f.dates()).days,[f.order.selection.date])
    assert.equal(f.token(),undefined)
    assert.equal(f.posts.length,0)
    await card(accepted).getByRole('button',{name:'Freigeben'}).click()
    if (own) {
      // A04-03 · no implicit approval, escaped notes, persisted decision.
      await admin.getByText('Bitte prüfen und bestätigen Sie zuerst die Eigenlösung.').waitFor()
      assert.equal(f.token(),undefined)
      await card(accepted).getByText(/Eigene Absicherung <b>prüfen/).waitFor()
      await card(accepted).getByRole('checkbox').check()
      await card(accepted).getByRole('button',{name:'Freigeben'}).click()
      await card(accepted).getByText(/Eigenlösung geprüft und bestätigt durch admin/).waitFor()
    }
    await card(accepted).getByText('Link ersetzen').waitFor()
    assert.ok(f.token())
    const invitation=origin+'/api/einladung#'+f.token()
    const first=await context.newPage()
    const second=await context.newPage()
    const start=page=>page.getByRole('button',{name:'Zahlungspflichtig buchen'})
    for(const page of [first,second]) {
      await page.goto(invitation)
      await start(page).waitFor()
      assert.ok((await page.locator('article').innerText()).includes(accepted))
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.equal(page.url(),origin+'/api/einladung')
    }
    assert.equal(f.posts.length,0)
    await start(first).click()
    await first.waitForURL(origin+'/checkout')
    await second.getByText('Status aktualisieren').click()
    await second.getByText('Zahlung fortsetzen').click()
    await second.waitForURL(origin+'/checkout')
    assert.equal(f.payments.length,1)
    assert.equal(f.payments[0].metadata.reference,accepted)
    const before=f.mails.length
    f.payments[0].status='paid'
    for(const page of [first,second]) {
      await page.goto(f.payments[0].redirectUrl)
      await page.getByText(/verbindlich gebucht und bezahlt/).waitFor()
      assert.equal(await start(page).count(),0)
    }
    assert.equal(f.posts.length,1)
    assert.equal(f.events.length,1)
    assert.match(f.events[0].summary,/GEBUCHT/)
    assert.equal(f.orders().find(o=>o.reference===accepted).status,'gebucht')
    assert.deepEqual(f.mails.slice(before).map(m=>m.to.address).sort(),
      [f.env.ORDER_RECIPIENT,f.order.values.email].sort())
    assert.deepEqual(failures,[])
  })
}
