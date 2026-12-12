'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

const released = {
  failed: 'Die Zahlung ist fehlgeschlagen.',
  canceled: 'Sie haben die Zahlung abgebrochen.',
  expired: 'Die Zahlungsfrist ist abgelaufen.',
}

export default function PaymentResult() {
  const [title, setTitle] = useState('Zahlung wird geprüft')
  const [reference, setReference] = useState('')
  const [checkout, setCheckout] = useState('')
  const [unclear, setUnclear] = useState(false)
  const [retry, setRetry] = useState(false)
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('vorgang')
    if (!token) { setTitle('Vorgangsnummer fehlt'); return }
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function check() {
      try {
        const res = await fetch('/api/mollie/status?vorgang=' + encodeURIComponent(token!),{cache:'no-store',signal:controller.signal})
        if (res.status === 404) {
          setCheckout('')
          setTitle('Vorgang nicht gefunden')
          setUnclear(true)
          return
        }
        if (!res.ok) throw Error()
        const result = await res.json()
        if (controller.signal.aborted) return
        setReference(result.reference)
        setCheckout('')
        setUnclear(false)
        if (result.status === 'gebucht' && result.payment === 'paid') {
          setTitle('Vielen Dank! Ihre Hüpfburg ist verbindlich gebucht und bezahlt.')
          return
        }
        if (result.status === 'aufgehoben' && Object.hasOwn(released, result.payment)) {
          setTitle(released[result.payment as keyof typeof released] + ' Der Termin wurde freigegeben.')
          setRetry(true)
          return
        }
        if (result.status === 'reserviert' && result.payment === 'open' && result.checkout?.startsWith('https://')) {
          setTitle('Die Zahlung ist noch offen.')
          setCheckout(result.checkout)
        } else {
          setTitle(result.payment === 'authorized' ? 'Zahlung autorisiert, noch nicht bestätigt' : 'Zahlung wird geprüft')
          setUnclear(true)
        }
      } catch {
        if (controller.signal.aborted) return
        setCheckout('')
        setTitle('Der Zahlungsstatus ist gerade nicht abrufbar.')
        setUnclear(true)
      }
      timer = setTimeout(check, 5000)
    }
    void check()
    return () => { controller.abort(); clearTimeout(timer) }
  },[])
  return <section className="mx-auto max-w-2xl space-y-4 px-6 py-16 break-words" aria-live="polite">
    <h1 className="font-heading text-3xl">{title}</h1>
    {reference && <p>Vorgangsnummer {reference}</p>}
    {unclear && <p>Wir prüfen den Zahlungsstatus. Bitte zahlen Sie nicht erneut. Bei Fragen kontaktieren Sie uns unter <a className="underline" href="mailto:info@huepfburg-haimhausen.de">info@huepfburg-haimhausen.de</a> und nennen Sie Ihre Vorgangsnummer.</p>}
    {checkout && <p><a className="underline" referrerPolicy="no-referrer" href={checkout}>Offene Zahlung fortsetzen</a></p>}
    {retry && <p><a className="underline" href="/huepfburgen/">Verfügbarkeit für eine neue Buchung prüfen</a></p>}
    <Link href="/" className="underline">Zur Startseite</Link>
  </section>
}
