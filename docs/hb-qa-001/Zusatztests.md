# Reproduktion · DEV ohne externe Dienste

# DEV · Zusatzfälle zum Eingang und zur Konkurrenz um eine Burg
Vor Ausführung definiert, GitHub main 1681c3dbf9da74abb600484f5d428ce7a721e05e, tests/booking.mjs L1–152 als unveränderte Fixture. Nur synthetische Dummy-Anfragen an das gebaute Paket, SQLite im Speicher, Kalender, SMTP und Mollie lokal simuliert. Für jeden Einzeltest frische Fixture, Mini-Zirkus zur Selbstabholung in 30 Tagen, 169 EUR, kein Zubehör.
- PK-02-P · Anfrage ohne Sofortzahlung. HTTP 200, genau eine Reservierung mit identischer Referenz in Speicher und Kalender, keine Buchungs- oder Zahlungsbestätigung, zwei getrennte Eingangsmitteilungen an Kunde und Vermieter, kein Mollie-Aufruf zur Zahlungsanlage.
- PK-02-N · Abgeschlossene Antwort verwerfen und denselben Schlüssel mit identischen Daten erneut einreichen. Antwort erneut erfolgreich mit derselben Referenz, eine Reservierung, genau zwei Versandversuche insgesamt, kein Checkout.
- PK-03-N · Nur die Vermietermail wird vom simulierten SMTP mit 451 abgewiesen. Kundenmail genau einmal angenommen, Termin bleibt reserviert, Fehler für diesen Empfänger persistent. Wiederholung desselben POST simuliert manuellen Wiederanstoß. Nur die zurückgewiesene Nachricht mit stabiler ID darf erneut gesendet werden, danach beide angenommen. Gesondert beobachten, ob ohne manuellen Wiederanstoß eine Eskalation vorgesehen ist.
- PK-04-N · Anfrage und Direktbuchung mit verschiedenen Schlüsseln für denselben Tag per Promise.all, Reihenfolge jeweils vertauscht. Ein Erfolg, anderer Aufruf 409 oder 503 mit Konflikt, Verliererwiederholung 409. Genau ein reservierter Auftrag und Kalendereintrag, nur der Sieger löst zugehörige Mails bzw. einen Checkout aus.
- PK-04-N · Zusätzliche Robustheitsprobe mit denselben Parallelaufrufen. Beim sofortigen erneuten Versuch des Verlierers meldet der simulierte Kalender fälschlich noch keinen Eintrag. Gleiche Erfolgskriterien. Beide Richtungen separat ausweisen. Keine Aussage über Häufigkeit oder Auftreten bei Google.
Stand 2026-12-13 13:00:18 CET

Plan D · Unverändertes Paket 1681c3d, frische synthetische Fixture je Fall. Vor Ausführung festgeschrieben.
PK-04-N.D01–08 · Erst Auftrag 1 vollständig speichern, dann zweite Referenz für identische Burg und identischen Zeitraum. Alle vier geordneten Paare aus Anfrage und Direktweg, jeweils mit aktuellem und künstlich leerem Kalenderlesestand. Erste Antwort 200, zweite 409, eine Reservierung und ein Ereignis. Zweiter Vorgang hat keine neue Mail oder Zahlung.
PK-04-P.D09 · Zwei unabhängige Anfragen an aufeinanderfolgenden Tagen 30 und 31, beide 200 und zwei Ereignisse. Technische Abgrenzung, keine fachliche Logistikfreigabe.
PK-01-N.D10 · Ausfall der Kalenderliste mit 503, keine Zahlung oder Reservierung.
PK-05-N.D11 · 1 Cent unter vereinbartem Preis. Abweisung vor Seiteneffekten.
PK-03-P.D12 · Eine Anfrage ergibt genau zwei Eingangsmails mit gleicher Referenz.
PK-31-N.D13 · Fehlende Testkalender-ID. Abweisung vor Zahlung, Versand und Kalenderanlage.

## Wiederholung
Im Checkout 1681c3d das Paket nach der Projektanleitung bauen und Paketabhängigkeiten installieren. Aus dem Projektstamm in einem eigenen temporären Verzeichnis jeweils die ersten 152 Zeilen aus tests/booking.mjs und **genau einen** der beiden folgenden JavaScript-Blöcke nacheinander als einzelne mjs-Datei speichern. Mit Node 24.24.0 und 26.15.0 und dem absoluten Paketverzeichnis als erstem Parameter ausführen. Die Fixture ersetzt SMTP, Google, Mollie und Datenspeicher. Keine Konfiguration oder Geheimnisse aus TEST verwenden. Nicht blind auf andere Fixture-Versionen übertragen.

Block A variiert mit der Reihenfolge. Tatsächlichen Sieger prüfen. D setzt den ersten Vorgang vor dem zweiten Aufruf fest und erwartet jeweils HTTP 409. Bei offenem Fehler #20 schlägt der Test bewusst fehl. Die Prüfungen sind keine Anweisung zur Ausführung gegen einen Server.

## A · Parallelität, Eingang und Wiederanstoß


```js
// Append to lines 1–152 of tests/booking.mjs from 1681c3d, run node <combined.mjs> <packageDir>.
const inquiry = f => ({...f.order, paymentMethod:undefined})
const checkReceipt = (f, receipt) => {
  assert.match(receipt.reference,/^TEST-/)
  assert.equal(receipt.mail,'zum Versand angenommen')
  assert.equal(receipt.checkout,undefined)
  assert.equal(f.orders().length,1)
  assert.equal(f.orders()[0].status,'reserviert')
  assert.equal(f.orders()[0].reference,receipt.reference)
  assert.equal(f.events.length,1)
  assert.equal(f.events[0].extendedProperties.private.reservation,receipt.reference)
  assert.match(f.events[0].summary,/RESERVIERT/)
  assert.equal(f.posts.length,0)
  assert.equal(f.payments.length,0)
  assert.deepEqual(f.mails.map(m=>m.to.address).sort(),[f.env.ORDER_RECIPIENT,f.order.values.email].sort())
  assert.equal(new Set(f.mails.map(m=>m.messageId)).size,2)
  assert.ok(f.mails.every(m=>m.subject.includes(receipt.reference) && m.text.includes(receipt.reference)))
  assert.match(f.mails.find(m=>m.to.address===f.order.values.email).subject,/Reservierung ist eingegangen/)
  assert.match(f.mails.find(m=>m.to.address===f.env.ORDER_RECIPIENT).subject,/zur Prüfung/)
}
test('PK-02-P · Eingang Anfrage',async t=>{
  const f=await fixture(t), result=await f.book(inquiry(f))
  assert.equal(result.status,200)
  checkReceipt(f,await result.json())
  assert.equal(f.attempts.length,2)
})
test('PK-02-N · Wiederholung nach Antwortverlust',async t=>{
  const f=await fixture(t), body=inquiry(f)
  await f.book(body)
  const ref=f.orders()[0].reference
  const result=await f.book(body)
  assert.equal(result.status,200)
  const receipt=await result.json()
  assert.equal(receipt.reference,ref)
  checkReceipt(f,receipt)
  assert.equal(f.attempts.length,2)
})
test('PK-03-N · SMTP 451 für Vermieter und manueller Wiederanstoß',async t=>{
  const f=await fixture(t), body=inquiry(f)
  f.faults.smtp={to:f.env.ORDER_RECIPIENT,error:{code:'EMESSAGE',command:'DATA',responseCode:451}}
  const result=await f.book(body), receipt=await result.json()
  assert.equal(result.status,200)
  assert.equal(receipt.mail,'zum Versand angenommen')
  assert.equal(f.events.length,1)
  assert.equal(f.orders()[0].status,'reserviert')
  assert.deepEqual(f.mails.map(m=>m.to.address),[f.order.values.email])
  const state=async()=> (await f.env.BUCKET.get('smtp/'+receipt.reference+'-vermieter')).json()
  assert.equal(await state(),'Vor Übergabe abgewiesen')
  t.diagnostic('Nach 451: Kunde informiert, Vermieterstatus = '+await state()+', Zahlungsqueue vorhanden = '+Boolean(await f.env.BUCKET.get('test/payment-queue')))
  const retry=await f.book(body)
  assert.equal(retry.status,200)
  checkReceipt(f,await retry.json())
  assert.equal(await state(),'zum Versand angenommen')
  assert.equal(f.attempts.length,3)
  const ids=f.attempts.filter(m=>m.to.address===f.env.ORDER_RECIPIENT).map(m=>m.messageId)
  assert.equal(ids.length,2)
  assert.equal(ids[0],ids[1])
})
for (const stale of [false,true]) for(const directFirst of [true,false]){
  test('PK-04-N · '+(directFirst?'Direkt zuerst':'Anfrage zuerst')+' · '+(stale?'veraltete Kalenderlesung':'reguläre Kalenderlesung'),async t=>{
    const f=await fixture(t), other={...inquiry(f),key:randomUUID(),values:{...f.order.values,email:'second@example.invalid'}}
    const bodies=directFirst?[f.order,other]:[other,f.order]
    const results=await Promise.all(bodies.map(f.book))
    assert.equal(results.filter(r=>r.status===200).length,1)
    const loser=results.findIndex(r=>r.status!==200)
    assert.ok([409,503].includes(results[loser].status))
    assert.equal((await results[loser].json()).code,'availability')
    const directWon=bodies[1-loser]===f.order
    assert.equal(f.events.length,1)
    if(stale){
      const localDouble=globalThis.fetch
      t.mock.method(globalThis,'fetch',async (target,init={})=>{
        const url=new URL(target)
        if(url.hostname==='www.googleapis.com' && url.pathname.endsWith('/events') && (!init.method || init.method==='GET')){
          return Response.json({accessRole:'writer',items:[]})
        }
        return localDouble(target,init)
      })
    }
    const retry=await f.book(bodies[loser])
    t.diagnostic(JSON.stringify({directWon,stale,parallel:results.map(r=>r.status),retry:retry.status,reservations:f.orders().filter(o=>o.status==='reserviert').length,events:f.events.length,checkouts:f.posts.length,mails:f.mails.length}))
    assert.equal(retry.status,409)
    assert.equal((await retry.json()).code,'availability')
    assert.equal(f.events.length,1)
    assert.equal(f.orders().filter(o=>o.status==='reserviert').length,1)
    assert.equal(f.posts.length,directWon?1:0)
    assert.equal(f.mails.length,directWon?0:2)
  })
}
```

## D · feste Reihenfolge

```js
// Nur in der lokalen Fixture aus tests/booking.mjs (Stand 1681c3d).
let n=0
for(const stale of [false,true])for(const a of ['Anfrage','Direkt'])for(const b of ['Anfrage','Direkt']){
 test('PK-04-N.D0'+(++n)+' '+a+' → '+b+' leer='+stale,async t=>{
  const f=await fixture(t)
  const make=path=>({...f.order,key:randomUUID(),paymentMethod:path==='Direkt'?'direct':undefined})
  assert.equal((await f.book(make(a))).status,200)
  if(stale){
   const prev=globalThis.fetch
   t.mock.method(globalThis,'fetch',(target,i={})=>new URL(target).pathname.endsWith('/events')&&(i.method||'GET')==='GET'?Response.json({accessRole:'writer',items:[]}):prev(target,i))
  }
  const r=await f.book(make(b))
  const actual=[r.status,f.orders().filter(o=>o.status==='reserviert').length,f.events.length,f.posts.length,f.mails.length]
  t.diagnostic('HTTP, Reservierungen, Kalender, Zahlungsstarts, Mails = '+actual.join(', '))
  assert.deepEqual(actual,[409,1,1,a==='Direkt'?1:0,a==='Anfrage'?2:0])
 })
}
test('PK-04-P.D09 getrennte Tage',async t=>{
 const f=await fixture(t)
 for (const i of [30,31])assert.equal((await f.book({...f.order,key:randomUUID(),paymentMethod:undefined,selection:{...f.order.selection,date:day(i),endDate:day(i)}})).status,200)
 assert.equal(f.events.length,2)
})
test('PK-01-N.D10 Kalenderfehler',async t=>{
 const f=await fixture(t), prev=globalThis.fetch
 t.mock.method(globalThis,'fetch',(u,i)=>new URL(u).pathname.endsWith('/events')?new Response(null,{status:503}):prev(u,i))
 assert.equal((await f.call('/api/termine?burg=mini-zirkus')).status,503)
 assert.equal(f.posts.length+f.events.length,0)
})
test('PK-05-N.D11 falscher Preis',async t=>{
 const f=await fixture(t)
 assert.equal((await f.book({...f.order,totalCents:16899})).status,400)
 assert.equal(f.posts.length+f.events.length+f.mails.length,0)
})
test('PK-03-P.D12 zwei Eingangsmitteilungen',async t=>{
 const f=await fixture(t)
 const r=await (await f.book({...f.order,paymentMethod:undefined})).json()
 assert.equal(f.mails.length,2)
 assert.ok(f.mails.every(m=>m.subject.includes(r.reference)))
})
test('PK-31-N.D13 keine Testkalender-ID',async t=>{
 const f=await fixture(t)
 delete f.env.GOOGLE_TEST_CALENDAR_ID
 assert.equal((await f.book(f.order)).status,503)
 assert.equal(f.posts.length+f.events.length+f.mails.length,0)
})
```

## Modell

Im Verzeichnis dieser Datei mit Python 3.10 oder höher `python3 referenzmodell.py` ausführen. Die Eingaben und festen Erwartungen stehen im ersten Abschnitt der Datei. Das Programm liefert je ID Eingabe, Soll, Ist und Ergebnis.
