// Einmal im Editor ausführen, um den Versand zu autorisieren.
function versandFreigeben() {
  MailApp.getRemainingDailyQuota();
}

function doPost(event) {
  function reply(ok) {
    return ContentService.createTextOutput(JSON.stringify({ok: ok}))
      .setMimeType(ContentService.MimeType.JSON);
  }
  const properties = PropertiesService.getScriptProperties();
  try {
    const packet = JSON.parse(event.postData.contents);
    const key = properties.getProperty('BOOKING_MAIL_SECRET');
    if (!key || typeof packet.payload !== 'string' || packet.payload.length > 24000) return reply(false);
    const signature = Utilities.base64Encode(Utilities.computeHmacSha256Signature(packet.payload, key, Utilities.Charset.UTF_8));
    if (signature !== packet.signature) return reply(false);
    const mail = JSON.parse(packet.payload);
    if (!Number.isFinite(mail.time) || Math.abs(Date.now() - mail.time) > 300000) return reply(false);
    if (!/^(TEST|HB)-[A-F0-9-]{36}-(eingang|vermieter)$/.test(mail.id)) return reply(false);
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(mail.to)) return reply(false);
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const sent = 'sent/' + mail.id;
      if (properties.getProperty(sent)) return reply(true);
      MailApp.sendEmail({to: mail.to, subject: mail.subject, body: mail.text,
        name: 'Hüpfburg-Verleih Ahlborn', ...(mail.replyTo ? {replyTo: mail.replyTo} : {})});
      properties.setProperty(sent, String(Date.now()));
      // Die Website speichert erfolgreiche Zustellungen dauerhaft. Hier nur Wiederholungen abfangen.
      const lastCleanup = Number(properties.getProperty('cleanup') || 0);
      if (Date.now() - lastCleanup > 86400000) {
        const entries = properties.getProperties();
        for (const id of Object.keys(entries)) {
          if (id.startsWith('sent/') && Date.now() - Number(entries[id]) > 7 * 86400000) properties.deleteProperty(id);
        }
        properties.setProperty('cleanup', String(Date.now()));
      }
      return reply(true);
    } finally { lock.releaseLock(); }
  } catch (_) { return reply(false); }
}
