// HB-DEV-020 · Local effects only. A route key distinguishes two independent
// namespaces even for simultaneous requests. It never claims time or stock.
const {hash}=require('safety')

// JSON object order is transport detail. Array order and values stay significant.
function digest(s,v,cents,wish) {
  return hash(JSON.stringify([s,v,cents,'inquiry',wish],(_,value)=>
    value && typeof value==='object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])) : value))
}

async function matches(record,expected) {
  if(record.digest===expected) return true
  // R01 used the original insertion order. Verify that digest before comparing.
  const {s,v,price,wish}=record
  const old=await hash(JSON.stringify([s,v,price.totalCents,'inquiry',wish]))
  return record.digest===old && await digest(s,v,price.totalCents,wish)===expected
}

const message='Ihre unverbindliche Anfrage ist eingegangen. Es erfolgt keine Zahlung. Der Termin bleibt für andere frei buchbar. Wir prüfen, ob der Aufbau möglich ist.'
function mail(subject,text) {
  const html=text.split('\n').map(line=>'<p>'+line.replaceAll('&','&amp;')
    .replaceAll('<','&lt;').replaceAll('>','&gt;')+'</p>').join('')
  return {subject,text,html}
}
const insert=(bucket,key,value)=>bucket.put(key,JSON.stringify(value),{onlyIf:new Headers({'If-None-Match':'*'})})

async function route(bucket,owner,kind) {
  const key='test/routes/'+owner
  if(await insert(bucket,key,{kind})) return true
  const stored=await bucket.get(key)
  return stored && (await stored.json()).kind===kind
}

async function existing(bucket,owner) {
  const stored=await bucket.get('test/inquiries/'+owner)
  return stored && stored.json()
}

async function receive(bucket,owner,record) {
  const key='test/inquiries/'+owner
  if(!await insert(bucket,key,record)) {
    const current=await existing(bucket,owner)
    if(!await matches(current,record.digest)) return null
    record=current
  }
  return receipt(bucket,record)
}

async function receipt(bucket,record) {
  // Recover missing notices after interruption. Never repeat a delivery or
  // overwrite a later decision, and never invoke the booking mail transport.
  const {reference,castle,s,callRequested,callPhone}=record
  const notice=message+(callRequested?' Bitte rufen Sie uns'+(callPhone?' unter '+callPhone:'')+' an.':'')
  const summary=[reference,castle,s.date+' bis '+s.endDate].join(' · ')
  await insert(bucket,'dev/mail/'+reference+'/customer',mail(
    'Ihre unverbindliche Anfrage · '+reference,notice+'\n'+summary))
  await insert(bucket,'dev/mail/'+reference+'/operator',mail(
    'Aufstellort prüfen · '+reference,
    summary+'\nUnverbindliche Anfrage ohne Terminbindung oder Zahlung. Bitte prüfen Sie die Angaben in der Disposition.'))
  return {reference,test:true,inquiry:true,message:notice,callRequested,...callPhone && {callPhone}}
}

module.exports={digest,matches,route,existing,receive,receipt}
