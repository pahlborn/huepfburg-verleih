'use client'

import { useEffect, useState } from 'react'
import { siteConfig } from '@/lib/site-config'

export function ContactForm() {
  // Native submission is unavailable until React handles it. Omit field
  // names in the initial HTML as well, so even a native submission cannot
  // serialize any of the contact data before hydration.
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])

  return <form id="anfrage" className="grid scroll-mt-24 gap-4 rounded-3xl bg-secondary/60 p-6" onSubmit={event => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const body = String(fields.get('message')) + '\n\n' + fields.get('name') + '\n' + fields.get('email')
    window.location.href = 'mailto:' + siteConfig.contact.email + '?subject=' + encodeURIComponent(String(fields.get('subject'))) + '&body=' + encodeURIComponent(body)
  }}>
    <h2 className="text-2xl font-semibold">Kontaktformular</h2>
    <p>Für längere Mietzeiträume, entferntere Lieferorte und weitere Fragen schreiben Sie uns gern.</p>
    <label className="grid gap-1">Ihr Name<input name={ready ? 'name' : undefined} autoComplete="name" required className="rounded-lg border bg-white p-2" /></label>
    <label className="grid gap-1">Ihre E-Mail-Adresse<input name={ready ? 'email' : undefined} type="email" autoComplete="email" required className="rounded-lg border bg-white p-2" /></label>
    <label className="grid gap-1">Betreff<select name={ready ? 'subject' : undefined} className="rounded-lg border bg-white p-2"><option>Frage zur Hüpfburg</option><option>Längere Mietdauer</option><option>Lieferung auf Anfrage</option></select></label>
    <label className="grid gap-1">Ihre Nachricht<textarea name={ready ? 'message' : undefined} rows={4} required className="rounded-lg border bg-white p-2" /></label>
    <p className="text-sm">Das Formular öffnet eine vorbereitete Nachricht in Ihrem E-Mail-Programm. Dort können Sie sie prüfen und absenden.</p>
    <p className="text-sm">Falls das Formular nicht verfügbar ist, schreiben Sie direkt an <a className="wrap-anywhere underline" href={'mailto:' + siteConfig.contact.email}>{siteConfig.contact.email}</a>.</p>
    <button type="submit" disabled={!ready} className="rounded-full bg-primary p-3 font-semibold text-primary-foreground disabled:opacity-50">E-Mail vorbereiten</button>
  </form>
}
