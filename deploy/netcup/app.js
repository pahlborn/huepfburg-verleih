const http = require('node:http')
const { createBookingMailer } = require('./mailer.cjs')
const { createPool } = require('mysql2/promise')
const { bookingStore } = require('./storage.cjs')

async function start() {
  const { default: website } = await import('./website.mjs')
  const origin = new URL(process.env.PUBLIC_ORIGIN).origin
  for (const key of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
    if (!process.env[key]) throw Error(key + ' fehlt')
  }
  const db = createPool({
    host: process.env.DB_HOST, database: process.env.DB_NAME,
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, connectionLimit: 5,
    ssl: { rejectUnauthorized: true, verifyIdentity: true }
  })
  const env = { ...process.env, BUCKET: bookingStore(db) }
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD) {
    env.sendBookingMail = createBookingMailer(env, env.BUCKET)
  }
  // Optional external scheduler for idle Passenger instances. Never enabled by HTTP input.
  if (process.argv?.[2] === '--review-once') {
    try {
      if (!env.REVIEW_CONFIG || env.BOOKING_LIVE === 'yes') throw Error('Prüflauf nicht eingerichtet')
      const result = await website.fetch(new Request(origin+'/api/review-tick',{method:'POST'}),
        {...env, reviewTick:true})
      if (!result.ok) throw Error('Prüflauf unvollständig')
    } finally { await db.end() }
    return
  }
  const server = http.createServer(async (req, res) => {
    try {
      if (!req.url.startsWith('/') || req.url.startsWith('//')) {
        res.writeHead(400).end()
        return
      }
      const url = new URL(origin + req.url)
      if (url.origin !== origin) {
        res.writeHead(400).end()
        return
      }
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 64000) {
          res.writeHead(413).end()
          return
        }
        chunks.push(chunk)
      }
      const request = new Request(url, {
        method: req.method, headers: req.headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks)
      })
      const response = await website.fetch(request, env)
      const body = Buffer.from(await response.arrayBuffer())
      res.writeHead(response.status, Object.fromEntries(response.headers)).end(body)
    } catch (error) {
      console.error('HTTP-Anfrage fehlgeschlagen:', error.name)
      res.writeHead(503, { 'Cache-Control': 'no-store' }).end()
    }
  })
  server.listen(Number(process.env.PORT || 3000))
}

start().catch(error => { console.error(error.message); process.exitCode = 1 })
