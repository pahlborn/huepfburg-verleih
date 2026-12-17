import assert from 'node:assert/strict'

// Delivery deliberately ends in the local outbox. Check both rendered formats.
export async function assertInquiry(f, receipt) {
  assert.equal(receipt.inquiry,true)
  const {reference}=receipt
  assert.ok(reference)
  const get=async role=>(await f.env.BUCKET.get('dev/mail/'+reference+'/'+role)).json()
  const customer=await get('customer')
  const operator=await get('operator')
  for(const body of [customer.text, customer.html]){
    assert.ok(body.includes(reference))
    assert.match(body,/unverbindliche Anfrage/i)
    assert.match(body,/keine Zahlung/i)
    assert.match(body,/Termin bleibt für andere (?:frei )?buchbar/)
    assert.equal(body.includes('Bitte rufen Sie uns'),receipt.callRequested)
    if(receipt.callPhone) assert.ok(body.includes(receipt.callPhone))
    assert.doesNotMatch(body,/Zahlungslink|Gesamtpreis/)
  }
  assert.ok(operator.text.includes(reference))
  assert.equal(f.orders().length+f.events.length+f.posts.length+f.mails.length,0)
  return {customer,operator}
}
