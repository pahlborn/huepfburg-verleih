// Netcup serves the static site through Passenger. Its preview can be protected
// by Basic Auth, so also reconcile open payments while the application is awake.
import { readFile } from 'node:fs/promises'
import website from './booking-site.mjs'

let timer
let checking = false
async function reviewPending(env) {
  if(checking) return
  checking=true
  try {
    const response=await website.fetch(new Request(new URL('/api/review-tick',env.PUBLIC_ORIGIN),{method:'POST'}),
      {...env,reviewTick:true})
    if(!response.ok) console.error('Prüffristen ausstehend')
  } finally { checking=false }
}
let reviewTimer
let running = false
async function retryPending(env) {
  if (running) return
  running = true
  try {
    const ids = await (await env.BUCKET.get('test/payment-queue'))?.json() || []
    for (const id of ids) {
      try {
        await website.fetch(new Request(new URL('/api/mollie/webhook',env.PUBLIC_ORIGIN), {
          method:'POST', body:new URLSearchParams({id})
        }),env)
      } catch { console.error('Mollie-Testabgleich wird wiederholt') }
    }
  } finally { running = false }
}

export default {
  dispatch:website.dispatch,
  async fetch(request, env) {
    if (env.BOOKING_LIVE !== 'yes') {
      if(env.REVIEW_CONFIG) {
        try {
          const config=JSON.parse(env.REVIEW_CONFIG)
          if(!Array.isArray(config?.people) || !config.people.length || !config.clock ||
            !Number.isFinite(config.linkHours) || config.linkHours<=0) throw Error()
          env.REVIEW=config
        } catch {
          delete env.REVIEW
          env.reviewInvalid=true
        }
        if(env.REVIEW && !env.reviewTick && !reviewTimer) {
          const run=()=>reviewPending(env).catch(()=>console.error('Prüffristen ausstehend'))
          reviewTimer=setInterval(run,30000)
          reviewTimer.unref()
          setImmediate(run)
        }
      }
      try {
        const key = (await readFile(new URL('./mollie-test.key',import.meta.url),'utf8')).trim()
        if (/^test_[a-zA-Z0-9]+$/.test(key)) {
          env.MOLLIE_TEST_KEY = key
          if (!timer) {
            timer = setInterval(() => retryPending(env).catch(() => console.error('Testabgleich ausstehend')),30000)
            timer.unref()
          }
        } else delete env.MOLLIE_TEST_KEY
      } catch { delete env.MOLLIE_TEST_KEY }
    }
    return website.fetch(request,env)
  }
}
