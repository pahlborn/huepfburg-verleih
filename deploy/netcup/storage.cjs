const { randomUUID } = require('node:crypto')

function bookingStore(db) {
  return {
    async head(key) {
      const [rows] = await db.execute('SELECT etag FROM booking_objects WHERE object_key = ?', [key])
      return rows[0] || null
    },
    async get(key) {
      const [rows] = await db.execute('SELECT body, etag FROM booking_objects WHERE object_key = ?', [key])
      if (!rows.length) return null
      return { etag: rows[0].etag, json: () => JSON.parse(rows[0].body.toString('utf8')) }
    },
    async put(key, body, { onlyIf } = {}) {
      const etag = randomUUID()
      const insert = 'INSERT INTO booking_objects (object_key, body, etag) VALUES (?, ?, ?)'
      if (onlyIf?.get('If-None-Match') === '*') {
        try {
          await db.execute(insert, [key, body, etag])
        } catch (error) {
          if (error.code === 'ER_DUP_ENTRY') return null
          throw error
        }
      } else if (onlyIf?.has('If-Match')) {
        const previous = onlyIf.get('If-Match').replace(/^"|"$/g, '')
        const [result] = await db.execute(
          'UPDATE booking_objects SET body = ?, etag = ? WHERE object_key = ? AND etag = ?',
          [body, etag, key, previous]
        )
        if (!result.affectedRows) return null
      } else if (onlyIf) {
        throw Error('Unbekannte Schreibbedingung')
      } else {
        await db.execute(insert + ' ON DUPLICATE KEY UPDATE body = ?, etag = ?', [key, body, etag, body, etag])
      }
      return { etag }
    }
  }
}

module.exports = { bookingStore }
