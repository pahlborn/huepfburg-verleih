// Netcup serves the static site through Passenger. Its preview can be protected
// by Basic Auth, so also reconcile open payments while the application is awake.
import { readFile } from 'node:fs/promises'
import website from './booking-site.mjs'

let timer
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
  async fetch(request, env) {
    if (env.BOOKING_LIVE !== 'yes') {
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
