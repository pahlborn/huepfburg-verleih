import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const code = readFileSync(new URL('../worker/reminder-calendar.js',import.meta.url),'utf8')
function simulated(fetch) {
  const module = {}
  runInNewContext(code,{module,crypto,TextEncoder,AbortSignal,fetch,require: name=>{
    assert.equal(name,'google-calendar')
    return {accessToken: async()=> 'simulated',resolveCalendarId:()=> 'blocked@example.invalid'}
  }})
  return module.exports.remind
}
const env = {REVIEW:{operatorCalendar:'op@example.invalid',trustedCalendar:'trust@example.invalid'},
  GOOGLE_CALENDAR_SERVICE_ACCOUNT:'{}',bookingCalendarId:'booking@example.invalid'}
const order = {reference:'TEST-ABC',v:{email:'personal@example.invalid'},s:{date:'2027-01-03'}}
const note = {id:'review-0-entry',to:'operator',calendar:true,at:Date.now(),subject:'Neue Anfrage',text:'Prüfen'}

test('A21 A24 private transparent calendar, recovered response, no second event', async()=>{
  let original
  const remind = simulated(async(url,init)=>{
    assert.match(url,/\/op%40example.invalid\/events/)
    if (init.method==='POST') {
      const row = JSON.parse(init.body)
      assert.equal(row.attendees,undefined)
      assert.equal(row.transparency,'transparent')
      assert.equal(row.visibility,'private')
      assert.doesNotMatch(init.body,/personal@example/)
      assert.match(row.id,/^[a-v0-9]{5,}$/)
      if (original) {
        assert.equal(row.id,original.id)
        return new Response(null,{status:409})
      }
      original = row
      throw Error('lost')
    }
    assert.ok(url.endsWith('/'+original.id))
    return Response.json(original)
  })
  await assert.rejects(remind(env,order,note),/lost/)
  assert.equal(await remind(env,order,note),true)
  original.status='cancelled'
  await assert.rejects(remind(env,order,note))
})

test('A36 internal target separation and independent failure', async()=>{
  let calls=0
  const remind = simulated(async(url,init)=>{
    calls++
    assert.match(url,/\/trust%40example.invalid\/events/)
    if (calls===1) return new Response(null,{status:503})
    return Response.json(JSON.parse(init.body))
  })
  await assert.rejects(remind(env,order,{...note,to:'customer'}))
  await assert.rejects(remind({...env,bookingCalendarId:env.REVIEW.operatorCalendar},order,note))
  await assert.rejects(remind({...env,REVIEW:{...env.REVIEW,operatorCalendar:'blocked@example.invalid'}},order,note))
  assert.equal(calls,0)
  const trusted = {...note,to:'trusted',kind:'preparation'}
  await assert.rejects(remind(env,order,trusted))
  assert.equal(await remind(env,order,trusted),true)
  assert.equal(calls,2)
})
