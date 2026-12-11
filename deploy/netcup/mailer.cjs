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
    try {
      const claim = await store.put(key, JSON.stringify(pending), {
        onlyIf: new Headers({ 'If-None-Match': '*' })
      })
      if (!claim) return (await (await store.get(key)).json()) === accepted ? accepted : pending
      await smtp.sendMail({
        from: { name: 'Hüpfburg-Verleih Peter Ahlborn', address: env.SMTP_USER },
        to: { address: message.to }, subject: message.subject, text: message.text,
        messageId: '<' + id + '@' + env.SMTP_USER.split('@')[1] + '>'
      })
      await store.put(key, JSON.stringify(accepted))
      return accepted
    } catch (error) {
      console.error('Buchungsmail ausstehend:', id, error.code || 'SMTP')
      return pending
    }
  }
}

module.exports = { createBookingMailer }
