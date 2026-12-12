const nodemailer = require('nodemailer')

function createBookingMailer(env, store) {
  const smtp = nodemailer.createTransport({
    host: env.SMTP_HOST, port: 465, secure: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 25000
  })
  return async function sendBookingMail(id, message) {
    const key = 'smtp/' + id
    const accepted = 'zum Versand angenommen'
    const pending = 'Versand ausstehend'
    const retry = 'Vor Übergabe abgewiesen'
    let claim
    let sending = false
    try {
      claim = await store.put(key, JSON.stringify(pending), {
        onlyIf: new Headers({ 'If-None-Match': '*' })
      })
      if (!claim) {
        const previous = await store.get(key)
        const state = await previous.json()
        if (state !== retry) return state === accepted ? accepted : pending
        claim = await store.put(key, JSON.stringify(pending), {
          onlyIf: new Headers({ 'If-Match': '"' + previous.etag + '"' })
        })
        if (!claim) return pending
      }
      sending = true
      await smtp.sendMail({
        from: { name: 'Hüpfburg-Verleih Peter Ahlborn', address: env.SMTP_USER },
        to: { address: message.to }, subject: message.subject, text: message.text,
        messageId: '<' + id + '@' + env.SMTP_USER.split('@')[1] + '>'
      })
      sending = false
      await store.put(key, JSON.stringify(accepted))
      return accepted
    } catch (error) {
      // A missing final DATA reply may hide a successful delivery. Leave the
      // claim intact until the operator reconciles the stable Message-ID.
      if (sending && (error.code === 'EDNS' ||
          (error.responseCode >= 400 && error.responseCode < 500))) {
        await store.put(key, JSON.stringify(retry), {
          onlyIf: new Headers({ 'If-Match': '"' + claim.etag + '"' })
        })
      }
      console.error('Buchungsmail ausstehend:', id, error.code || 'SMTP')
      return pending
    }
  }
}

module.exports = { createBookingMailer }
