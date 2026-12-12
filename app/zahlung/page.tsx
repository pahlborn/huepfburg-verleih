'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function PaymentResult() {
  const [title, setTitle] = useState('Zahlung wird geprüft')
  const [reference, setReference] = useState('')
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('vorgang')
    if (!token) { setTitle('Buchungsnummer fehlt'); return }
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function check() {
      try {
        const res = await fetch('/api/mollie/status?vorgang=' + encodeURIComponent(token!),{cache:'no-store',signal:controller.signal})
        if (!res.ok) throw Error()
        const result = await res.json()
        setReference(result.reference)
        if (result.status === 'gebucht') { setTitle('Vielen Dank! Ihre Hüpfburg ist verbindlich gebucht und bezahlt.'); return }
        if (result.status === 'aufgehoben') { setTitle('Die Zahlung wurde nicht abgeschlossen. Der Termin wurde freigegeben.'); return }
        setTitle('Die Zahlungsbestätigung von Mollie steht noch aus.')
      } catch {
        if (controller.signal.aborted) return
        setTitle('Der Zahlungsstatus ist gerade nicht abrufbar. Wir prüfen erneut.')
      }
      timer = setTimeout(check, 5000)
    }
    void check()
    return () => { controller.abort(); clearTimeout(timer) }
  },[])
  return <section className="mx-auto max-w-2xl space-y-4 px-6 py-16" aria-live="polite">
    <h1 className="font-heading text-3xl">{title}</h1>
    {reference && <p>Buchungsnummer {reference}</p>}
    <Link href="/" className="underline">Zur Startseite</Link>
  </section>
}
