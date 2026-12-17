// The HTML shell never contains order data or credentials. All decisions are checked by the API.
function reviewPage(admin) {
  const title = admin ? 'Anfragen prüfen' : 'Ihre Buchung'
  const nonce = crypto.randomUUID()
  const policy = [
    "default-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
    "connect-src 'self'", "style-src 'nonce-" + nonce + "'", "script-src 'nonce-" + nonce + "'"
  ]
  return new Response(`<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Hüpfburg-Verleih Ahlborn</title>
<style nonce="${nonce}">
*{box-sizing:border-box}
body{margin:0;background:#f0f8ff;color:#152949;font:1rem/1.5 system-ui,sans-serif}
main{width:min(100%,46rem);margin:auto;padding:2rem 1rem;overflow-wrap:anywhere}
header{color:#14599f;font-weight:700}
h1,h2{line-height:1.15;margin:.45em 0}
h1{font-size:clamp(2rem,7vw,2.7rem);letter-spacing:-.04em}
h2{font-size:1.45rem}
article,form{padding:clamp(1rem,4vw,2rem);background:white;border:1px solid #d6e5f1;border-radius:1.25rem;margin:1.25rem 0}
p{margin:.65rem 0}
dl{display:grid;grid-template-columns:1fr 1fr;border-block:1px solid #d6e5f1;padding:.9rem 0;gap:.45rem 1rem}
dd{margin:0;text-align:right;font-weight:600}
a{color:#155798}
button,input,.cta{font:inherit;min-height:46px;padding:.65rem 1rem;border-radius:.75rem;max-width:100%;margin:.5rem .5rem 0 0}
input{display:block;width:100%;border:1px solid #566e86}
input[type=checkbox]{display:inline-block;width:1.3rem;min-height:1.3rem;vertical-align:middle;margin:0 .5rem 0 0}
button,.cta{display:inline-block;font-weight:bold;cursor:pointer;background:#155798;color:white;border:0;text-decoration:none}
button:disabled{opacity:.55;cursor:wait}
.primary,.cta{background:#ffcf42;color:#152949}
.reject{color:#9e2525;background:#fff0ee}
.warning,[role=alert]{color:#982826;font-weight:600}
small{display:block;margin:.5rem 0;color:#455d78}
label{display:block;margin-top:1rem}
</style></head>
<body><main><header>Hüpfburg-Verleih Ahlborn · TEST</header><h1>${title}</h1>
${admin ? `<form><label>Persönlicher Zugriffsschlüssel<input type="password" required autocomplete="off"></label>
<button class="primary">Anmelden</button></form>` : ''}
<p role="alert"></p><section aria-live="polite"></section>
<noscript>Bitte aktivieren Sie JavaScript, um den aktuellen Stand abzurufen.</noscript>
</main><script nonce="${nonce}">(${run.toString()})(${Boolean(admin)})</script></body></html>`, {
    headers: {
      'Content-Type':'text/html; charset=utf-8', 'Content-Security-Policy':policy.join('; '),
      'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer', 'X-Robots-Tag':'noindex',
      'X-Content-Type-Options':'nosniff'
    }
  })
}

function run(admin) {
  const section = document.querySelector('section')
  const alert = document.querySelector('[role=alert]')
  const form = document.querySelector('form')
  const token = admin ? '' : location.hash.slice(1)
  history.replaceState(null, '', location.pathname)
  let secret = '', busy = false
  const euro = cents => (cents/100).toLocaleString('de-DE',{style:'currency', currency:'EUR'})
  const date = iso => iso.split('-').reverse().join('.')
  const berlin = ms => new Date(ms).toLocaleString('de-DE',{timeZone:'Europe/Berlin',
    dateStyle:'medium',timeStyle:'long'})
  function add(root, tag, text='', className='') {
    const node = document.createElement(tag)
    node.textContent = text
    node.className = className
    root.append(node)
    return node
  }
  function button(root, text, callback, style) {
    add(root, 'button', text, style).onclick = callback
  }
  function summary(item) {
    const card = add(section,'article')
    add(card,'small',item.reference)
    add(card,'h2',item.castle)
    const details = add(card,'dl')
    function row(name, value) {
      add(details,'dt',name)
      add(details,'dd',value)
    }
    row('Mietzeit',date(item.date)+(item.date===item.endDate?'':' – '+date(item.endDate)))
    row('Übergabe',item.fulfilment==='pickup'?'Selbstabholung':'Lieferung mit Aufbau und Abbau')
    row('Zubehör',item.extras?.join(', ') || 'Keins')
    for (const line of item.price.lines) row(line.label,euro(line.cents))
    row('Gesamtpreis',euro(item.price.totalCents))
    row('Kaution bei Übergabe',euro(item.price.depositCents))
    return card
  }
  function showCustomer(item) {
    if (item.phase === 'replaced') {
      add(section,'p','Dieser Link wurde ersetzt. Bitte nutzen Sie die neueste Einladung.')
      return
    }
    if (item.phase === 'expired') {
      add(section,'p','Diese Einladung ist abgelaufen. Bitte prüfen Sie die Verfügbarkeit erneut.')
      add(section,'a','Neu buchen','cta').href = '/huepfburgen/'
      return
    }
    const card = summary(item)
    if (item.phase === 'booked') {
      add(card,'p','Ihre Hüpfburg ist verbindlich gebucht und bezahlt.')
    } else if (item.phase === 'approved' && item.expiresAt) {
      add(card,'p','Zahlungsstart bis '+berlin(item.expiresAt)+' (Berlin).')
      add(card,'p','Die Kaution zahlen Sie separat bei der Übergabe. Nach der Zahlung erhalten Sie Ihre Bestätigung.')
      const terms = add(card,'a','Mietbedingungen')
      terms.href = '/mietbedingungen/'
      terms.target = '_blank'
      terms.rel = 'noopener'
      add(card,'div')
      button(card,'Zahlungspflichtig buchen',()=>send('start'),'primary')
    } else if (item.phase === 'paying' && item.checkout && new URL(item.checkout).protocol==='https:') {
      add(card,'p','Die Zahlung ist noch offen.')
      add(card,'a','Zahlung fortsetzen','cta').href = item.checkout
    } else {
      add(card,'p','Ihre Zahlung wird geprüft. Bitte zahlen Sie nicht erneut.')
    }
    button(card,'Status aktualisieren',()=>send('status'))
  }

  // Reject missing and ambiguous wall times at the Berlin DST transition.
  function wallTime(value) {
    const fmt = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'})
    const matches = [1,2].map(hours=>Date.parse(value+'Z')-hours*3600000)
      .filter(ms=>Number.isFinite(ms) && fmt.format(ms)===value.replace('T',' '))
    return matches.length===1 ? matches[0] : null
  }
  function showAdmin(items) {
    form.hidden = true
    button(section,'Aktualisieren',()=>send('list'))
    button(section,'Abmelden',()=>location.reload())
    if (!items.length) add(section,'p','Keine offenen Anfragen.')
    const phases = {legacy:'Altvorgang',pending:'Prüfung offen', approved:'Freigegeben', paying:'Zahlung läuft',
      rejected:'Abgelehnt', expired:'Abgelaufen', booked:'Gebucht'}
    const actions = {
      approve:['Freigeben','Zahlungseinladung senden und Termin weiter halten?','primary'],
      reject:['Ablehnen','Absage senden und die Vormerkung aufheben?','reject'],
      replace:['Link ersetzen','Bisherigen Link sperren und neue Einladung senden?'],
      claim:['Übernehmen','Prüfung persönlich übernehmen?'],
      replan:['Frist ändern','Neue Prüffrist übernehmen?']
    }
    for (const item of items) {
      const card = summary(item)
      add(card,'p',phases[item.phase]+' · '+(item.assigned || 'Noch nicht zugewiesen'))
      if (item.phase==='pending') add(card,'p','Prüffrist bis '+berlin(item.dueAt)+' (Berlin)')
      if (item.expiresAt) add(card,'p','Linkfrist bis '+berlin(item.expiresAt)+' (Berlin)')
      add(card,'p',item.conflict===false?'Kein Konflikt erkannt':item.conflict?'Konflikt erkannt':'Konflikte ungeklärt',
        item.conflict===false?'':'warning')
      for (const issue of item.issues || []) add(card,'p',issue,'warning')
      const check=item.safety
      let proof
      if (check) {
        add(card,'p','Untergrund: '+({rasen:'Rasen',hartflaeche:'Hartfläche',sonstiges:'Sonstiges'}[check.surface] || check.surface)+' · Wunschzeit: '+check.timeSlot)
        if (check.required) {
          add(card,'p','Anmerkungen zur Anfrage: '+(check.notes || 'Keine Angaben'))
          if (check.confirmed) add(card,'p','Eigenlösung geprüft und bestätigt durch '+check.actor+' am '+berlin(check.at))
          else if (item.actions.includes('approve')) {
            const label=add(card,'label')
            proof=add(label,'input')
            proof.type='checkbox'
            label.append('Ich habe die Eigenlösung für diese Auswahl geprüft und bestätige ihre Eignung.')
          }
        }
      }
      for (const action of item.actions) {
        if (!Object.hasOwn(actions,action)) continue
        const [label, warning, style] = actions[action]
        let input
        if (action==='replan') {
          input = add(add(card,'label','Neue Prüffrist (Berlin)'),'input')
          input.type = 'datetime-local'
        }
        button(card,label,()=>{
          const data = {reference:item.reference}
          if (action==='approve' && proof) {
            if (!proof.checked) {
              alert.textContent='Bitte prüfen und bestätigen Sie zuerst die Eigenlösung.'
              proof.focus()
              return
            }
            Object.assign(data,{safetyConfirmed:true,selection:check.selection,revision:item.revision})
          }
          if (action==='replace') data.revision=item.revision
          if (input) {
            data.dueAt = wallTime(input.value)
            if (!data.dueAt) {
              alert.textContent = 'Bitte eine eindeutige Berliner Ortszeit eingeben.'
              return
            }
          }
          if (confirm(item.reference+' · '+warning)) send(action,data)
        },style)
      }
    }
  }
  async function send(action, extra={}) {
    if (busy) return
    busy = true
    alert.textContent = ''
    section.replaceChildren()
    if (admin) form.querySelector('button').disabled = true
    try {
      const headers = {'Content-Type':'application/json'}
      if (admin) {
        headers['X-Review-Key'] = secret
        const csrf = document.querySelector('meta[name="hb-csrf"]')
        if (csrf) headers['X-HB-CSRF'] = csrf.content
      }
      const response = await fetch(admin?'/api/review':'/api/invite',{
        method:'POST', redirect:'error', headers,
        body:JSON.stringify(admin?{action,...extra}:{action,token})
      })
      const data = await response.json()
      if (!response.ok) {
        alert.textContent = data.message || 'Anfrage fehlgeschlagen.'
      } else if (admin) {
        showAdmin(data.items)
        return
      } else if (action==='start' && data.checkout && new URL(data.checkout).protocol==='https:') {
        location.assign(data.checkout)
        return
      } else {
        showCustomer(data)
        return
      }
    } catch {
      alert.textContent = 'Der aktuelle Stand ist unklar. Bitte aktualisieren Sie den Status.'
    } finally {
      busy = false
      if (admin) form.querySelector('button').disabled = false
    }
    section.replaceChildren()
    if (admin) {
      secret = ''
      form.hidden = false
    } else button(section,'Status aktualisieren',()=>send('status'))
  }
  if (admin) {
    form.onsubmit = event=>{
      event.preventDefault()
      secret = form.querySelector('input').value
      form.reset()
      send('list')
    }
  } else if (token) send('status')
  else alert.textContent = 'Bitte öffnen Sie den vollständigen Link aus Ihrer Einladung.'
  if (!admin) addEventListener('hashchange',()=>location.reload())
  addEventListener('pageshow',event=>{ if (event.persisted) location.reload() })
}

module.exports = {reviewPage}
