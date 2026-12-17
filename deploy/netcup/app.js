const http = require('node:http')
const { createBookingMailer } = require('./mailer.cjs')
const { createPool } = require('mysql2/promise')

async function start() {
  const { default: website } = await import('./website.mjs')
  const { connect } = await import('./adapter.mjs')
  const { createRoutes } = await import('./routes.mjs')
  const origin = new URL(process.env.PUBLIC_ORIGIN).origin
  if (origin !== process.env.PUBLIC_ORIGIN || !origin.startsWith('https://') || process.env.BOOKING_LIVE)
    throw Error('HTTPS-Testkonfiguration erforderlich')
  for (const key of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
    if (!process.env[key]) throw Error(key + ' fehlt')
  }
  const db = createPool({
    host: process.env.DB_HOST, database: process.env.DB_NAME,
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, connectionLimit: 5,
    ssl: { rejectUnauthorized: true, verifyIdentity: true }
  })
  let adapter
  try { adapter = await connect(db,process.env) }
  catch (error) { await db.end(); throw error }
  const env = { ...process.env, BUCKET: adapter.bucket, ...adapter.hooks }
  async function close() {
    try { await adapter.close() } finally { await db.end() }
  }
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
    } finally { await close() }
    return
  }
  const handle = createRoutes(env,adapter,website)
  const server = http.createServer(async (req, res) => {
    try {
      res.setHeader('Cache-Control','no-store')
      if (req.headers.host !== new URL(origin).host || !req.url.startsWith('/') || req.url.startsWith('//')) {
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
      const response = await handle(request)
      const body = Buffer.from(await response.arrayBuffer())
      res.writeHead(response.status, Object.fromEntries(response.headers)).end(body)
    } catch (error) {
      console.error('HTTP-Anfrage fehlgeschlagen:', error.name)
      res.writeHead(503, { 'Cache-Control': 'no-store' }).end()
    }
  })
  server.listen(Number(process.env.PORT || 3000))
  const stop = () => server.close(() => close().catch(() => { process.exitCode = 1 }))
  process.once('SIGTERM',stop)
  process.once('SIGINT',stop)
}

start().catch(error => { console.error('Start fehlgeschlagen. Paket, Adapter und Konfiguration prüfen.'); process.exitCode = 1 })
