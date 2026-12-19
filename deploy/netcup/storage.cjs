const { randomUUID } = require('node:crypto')

function bookingStore(db) {
  return {
    // One-time bootstrap per castle. VARBINARY key range, exclusive upper
    // bound immediately after "orders/". Only read within the selected mode.
    async legacyOrders(test) {
      const prefix = test ? 'test/orders' : 'live/orders'
      const [rows] = await db.execute(
        'SELECT body FROM booking_objects WHERE object_key >= ? AND object_key < ?',
        [prefix + '/', prefix + '0']
      )
      return rows.map(row => JSON.parse(row.body.toString('utf8')))
    },
    async testOrders() {
      const [rows] = await db.execute(
        'SELECT object_key, body FROM booking_objects WHERE object_key >= ? AND object_key < ?',
        ['test/orders/', 'test/orders0']
      )
      return rows.map(row=>({owner:row.object_key.toString().slice('test/orders/'.length),
        order:JSON.parse(row.body.toString('utf8'))}))
    },
    async reviews(includeLegacy=false) {
      return (await this.testOrders()).filter(({order})=>order.test && (order.review?.version===1 ||
          (includeLegacy && !order.review && order.status==='reserviert' && order.v?.surface==='hartflaeche' &&
            Array.isArray(order.s?.extras) && !order.s.extras.includes('safety-set-2'))))
    },
    async head(key) {
      const [rows] = await db.execute('SELECT etag FROM booking_objects WHERE object_key = ?', [key])
      return rows[0] || null
    },
    async get(key) {
      const [rows] = await db.execute('SELECT body, etag FROM booking_objects WHERE object_key = ?', [key])
      if (!rows.length) return null
      const text = () => rows[0].body.toString('utf8')
      return { etag: rows[0].etag, text, json: () => JSON.parse(text()) }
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
