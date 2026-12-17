// Pure plan stored with the order. Call tickClock only for still-open reviews,
// persist its mutated snapshot AND the returned outbox items in one CAS.
// Each item id is stable within one order. No timers or payment deadlines.
const H = 3600000
const zone = 'Europe/Berlin'
const berlinHour = new Intl.DateTimeFormat('de-DE',{timeZone:zone,hourCycle:'h23',hour:'2-digit'})
const display = new Intl.DateTimeFormat('de-DE',{timeZone:zone,dateStyle:'medium',timeStyle:'short'})

// Map modern Berlin wall time (encoded as UTC) to an instant. As with
// Temporal "compatible", prefer the earlier fold and skip spring gaps forward.
function offset(t) {
  return (parseInt(berlinHour.format(t),10) - new Date(t).getUTCHours() + 24) % 24 * H
}
function instant(wall) {
  const early = wall - 2*H
  if (offset(early) === 2*H) return early
  return wall - H
}

function createClock(order, config, now) {
  const {durationHours, reminders = [24,6,1], preparationHours, handoverHour, phone} = config
  const {s,v} = order
  const slot = new Map([['vormittag',8],['mittag',12],['nachmittag',15]])
  // A concrete, validated customer request takes precedence over the coarse
  // window. It changes neither the review duration nor the agreement status.
  if (config.wishStart !== undefined && (typeof config.wishStart !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(config.wishStart))) throw Error('Wunschzeit ungültig.')
  const [hour,minute] = config.wishStart === undefined
    ? [slot.get(v.timeSlot) ?? handoverHour,0] : config.wishStart.split(':').map(Number)
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 ||
      !Number.isFinite(preparationHours) || preparationHours < 0 ||
      !Array.isArray(reminders) || reminders.some(h => !Number.isFinite(h) || h <= 0) ||
      (durationHours !== undefined && (!Number.isFinite(durationHours) || durationHours <= 0))) {
    throw Error('Prüffrist, Übergabezeit oder Vorbereitung fehlt oder ist ungültig.')
  }
  const wall = Date.parse(s.date + 'T00:00:00Z') + (hour - (v.timeSlot==='vortag' ? 24 : 0))*H + minute*60000
  const prepareAt = instant(wall) - preparationHours*H
  const dueAt = durationHours === undefined ? instant(now + offset(now) + 72*H) : now + durationHours*H
  if (!Number.isSafeInteger(prepareAt) || !Number.isSafeInteger(dueAt) || dueAt <= now)
    throw Error('Prüftermin ungültig.')
  const question = v.surface === 'sonstiges' || v.timeSlot === 'absprache' || v.timeSlot === 'vortag' ||
    (v.surface === 'hartflaeche' && !s.extras.includes('safety-set-2'))
  return {
    dueAt, prepareAt, phone, receivedAt:now, personal:false,
    short:question && now > instant(wall - 72*H),
    reminders:[...new Set(reminders)].sort((a,b)=>b-a),
    revision:0, extensions:0, from:now, sent:[], entered:false,
  }
}

// Caller invalidates obsolete queued notices under the same lease.
function replanClock(clock, dueAt, now) {
  if (clock.personal || now >= clock.prepareAt || !Number.isSafeInteger(dueAt) || dueAt <= now)
    throw Error('Prüftermin nicht mehr änderbar.')
  clock.revision++
  clock.from = now
  clock.dueAt = dueAt
  clock.sent = []
}

function tickClock(c, now) {
  const events = []
  function add(kind,to,at,subject,text) {
    events.push({id:'review-'+c.revision+'-'+kind+'-'+to+'-'+at, kind,to,at,subject,text,
      calendar:to==='operator' || (to==='trusted' && kind==='preparation')})
  }
  const call = 'Bitte rufen Sie uns' + (c.phone ? ' unter '+c.phone : '') +
    ' an. Wir klären mit Ihnen, ob Ihr Wunschtermin möglich ist.'
  if (c.personal) return events
  if (now >= c.prepareAt) {
    c.personal = true
    add('preparation','customer',c.prepareAt,'Ihre Anfrage ist noch offen',call)
    for (const to of ['operator','trusted'])
      add('preparation',to,c.prepareAt,'Persönliche Klärung erforderlich','Die Vorbereitung müsste beginnen. Die Anfrage bleibt offen.')
    return events
  }
  const deadline = ()=>'Bitte prüfen Sie die Anfrage bis '+display.format(c.dueAt)+' Uhr (Europe/Berlin).'
  if (!c.entered) {
    c.entered = true
    // Mail already provided by the original operator receipt.
    add('entry','operator',c.receivedAt,'Neue Anfrage',deadline())
    if (c.short) add('short','customer',c.receivedAt,'Rückfrage zu Ihrer Anfrage',call)
  }
  while (now >= c.dueAt) {
    const at = c.dueAt
    replanClock(c,at+24*H,at)
    c.extensions++
    add('extension','operator',at,'Prüffrist verlängert',deadline())
    add('delay','customer',at,'Wir prüfen Ihre Anfrage weiterhin',
      c.short
        ? 'Wir prüfen Ihre Anfrage noch. ' + call + ' Falls wir die Rückfrage bereits geklärt haben, müssen Sie nicht erneut anrufen.'
        : 'Vielen Dank für Ihre Geduld. Wir melden uns, sobald wir Ihnen verbindlich antworten können. Sie müssen nichts weiter tun.')
    if (c.extensions === 2)
      add('trusted','trusted',at,'Anfrage weiterhin offen','Bitte nehmen Sie mit der zuständigen Person Kontakt auf.')
  }
  // Suppress stages before receipt and the 24h duplicate at each extension.
  // If a run was delayed, bundle past stages into the latest applicable one.
  let latest
  for (const h of c.reminders) {
    const at = c.dueAt - h*H
    if (at > c.from && at <= now && !c.sent.includes(h)) {
      c.sent.push(h)
      latest = at
    }
  }
  if (latest !== undefined) add('reminder','operator',latest,'Offene Anfrage',deadline())
  return events
}

// Feasibility always requires a personal decision. Use the same Berlin
// calendar boundary but never initialize a review, timer or reminder.
function inquiryCall(s,v,wish,config,now) {
  const hour=new Map([['vormittag',8],['mittag',12],['nachmittag',15]]).get(v.timeSlot)
    ?? config?.handoverHour ?? 10
  const time=wish.start ?? String(hour).padStart(2,'0')+':00'
  const wall=Date.parse(s.date+'T'+time+':00Z')-(v.timeSlot==='vortag'?24:0)*H
  const callRequested=now>instant(wall-72*H)
  return {callRequested,...callRequested && config?.phone && {callPhone:config.phone}}
}

module.exports = {createClock,tickClock,replanClock,inquiryCall}
