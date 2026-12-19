'use client'

import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { TimeWishes, type Wishes } from './time-wishes'
import { getCalendar, type TimeOffers } from '@/lib/availability'
import { RentalDates } from './rental-dates'
import { BookingForm } from '@/components/booking/booking-form'
import { FormField } from '@/components/booking/form-field'
import { OptionCard } from '@/components/booking/option-card'
import { CastleMedia } from '@/components/castles/castle-media'
import { PriceSummary } from '@/components/booking/price-summary'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  bookingFieldOrder,
  emptyBookingForm,
  requiresInquiry,
  validateBookingForm,
  type BookingFormErrors,
  type BookingFormValues,
} from '@/lib/booking-validation'
import Link from 'next/link'
import { privateOfferNote } from '@/components/castles/multi-day-offer'
import { MapPin } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { BookingSelection } from '@/lib/booking-selection'
import { getRangeSelectability } from '@/lib/booking-rules'
import type { Castle } from '@/lib/castles'
import { formatRange, type ISODate } from '@/lib/dates'
import { availableExtras, sanitizeExtras } from '@/lib/extras'
import { formatCents } from '@/lib/format'
import {
  calculatePrice,
  isValidPostalCode,
  lookupDeliveryZone,

  type Fulfilment,
} from '@/lib/pricing'
import { siteConfig } from '@/lib/site-config'

const selectClass = 'w-full [&_select]:bg-white [&_select]:h-11 [&_select]:text-base'
const textareaClass =
  'min-h-24 w-full rounded-lg border border-input bg-white px-3 py-2 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20'

interface BookingPanelProps {
  anchoringUnclear?: boolean
  offers?: TimeOffers
  directAvailable?: boolean
  mode: 'test' | 'live'
  castle: Castle
  winter: ISODate[]
  bookedDates: ISODate[]
  today: ISODate
  initialDate?: ISODate
  initialEndDate?: ISODate
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4" aria-labelledby={`step-${number}`}>
      <h3 id={`step-${number}`} className="flex items-center gap-3 font-heading text-xl font-semibold">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-base text-primary-foreground" aria-hidden="true">
          {number}
        </span>
        {title}
      </h3>
      {children}
    </section>
  )
}

const inquiryNotice = 'Es erfolgt keine Zahlung. Wir reservieren weder Hüpfburg noch Zubehör. Der Termin bleibt für andere frei buchbar.'

// Run when React has mounted the target. A pending smooth scroll can swallow
// the next tap on the review screen or leave a message behind the sticky header.
function focusResult(element: HTMLElement | null) {
  if (!element) return
  element.focus({ preventScroll: true })
  element.scrollIntoView({ block: 'start', behavior: 'instant' })
}

function showInquiry(values: BookingFormValues, extras: string[]) {
  // An empty required field alone is not a request from the customer.
  return Boolean(values.surface || values.anchoringUnclear) && requiresInquiry(values, extras)
}

export function BookingPanel({ anchoringUnclear, offers, directAvailable, winter, mode, castle, bookedDates, today, initialDate, initialEndDate }: BookingPanelProps) {
  const [preferredPayment, setPaymentMethod] = useState<'reserve'|'direct'>('reserve')
  const [values, setValues] = useState<BookingFormValues>(() => anchoringUnclear
    ? { ...emptyBookingForm, anchoringUnclear: true }
    : emptyBookingForm)
  const [errors, setErrors] = useState<BookingFormErrors>({})
  const [reviewed, setReviewed] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const [unresolved, setUnresolved] = useState(false)
  const [keyConflict, setKeyConflict] = useState(false)
  const locked = busy || unresolved || keyConflict
  const clearDialog = useRef<HTMLDialogElement>(null)
  const [notice, setNotice] = useState<string | { calendar: string }>('')
  const [receipt, setReceipt] = useState<{reference:string;mail?:string;inquiry?:boolean;callRequested?:boolean;callPhone?:string} | null>(null)
  const attempt = useRef({key:'', payload:''})

  const [calendar, setCalendar] = useState({ days: bookedDates, winter })
  const booked = useMemo(() => new Set(calendar.days), [calendar.days])
  const initialOk =
    initialDate
  const [date, setDate] = useState<ISODate | undefined>(initialOk ? initialDate : undefined)
  const [endDate, setEndDate] = useState<ISODate | undefined>(initialOk ? (initialEndDate ?? initialDate) : undefined)
  const [fulfilment, setFulfilment] = useState<Fulfilment>('pickup')
  const postalCode = fulfilment === 'delivery' && values.otherDelivery ? values.venuePostal : values.addressPostal
  const [chosenExtras, setChosenExtras] = useState<string[]>([])
  const extrasForFulfilment = availableExtras(fulfilment)
  const activeExtras = sanitizeExtras(chosenExtras, fulfilment)

  const inquiry = showInquiry(values, activeExtras)
  const paymentMethod = inquiry ? 'inquiry' : preferredPayment
  const rangeStatus = date ? getRangeSelectability(date, endDate || date, booked, today) : undefined
  const rangeOK = rangeStatus === 'ok'
  const price = useMemo(
    () => (date && rangeOK ? calculatePrice({ castle, date, endDate, fulfilment, postalCode, business: values.business, extras: activeExtras }) : null),
    // activeExtras ist aus chosenExtras und fulfilment abgeleitet
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [castle, date, endDate, fulfilment, postalCode, chosenExtras, rangeOK, values.business],
  )

  function changeSetup(next: BookingFormValues, extras: string[]) {
    if (locked) return
    const changed = showInquiry(next, sanitizeExtras(extras, fulfilment)) !== inquiry
    // Reading the terms on an inquiry cannot count as accepting a rental.
    setValues(changed ? { ...next, termsAccepted: false } : next)
    if (changed || next.surface !== values.surface) setPaymentMethod('reserve')
    if (next.surface !== values.surface) setErrors(current => ({ ...current, surface: undefined }))
    setReviewed('')
    setNotice('')
    setChosenExtras(extras)
    if (next.anchoringUnclear !== values.anchoringUnclear) {
      window.history.replaceState({ ...window.history.state, anchoringUnclear: next.anchoringUnclear }, '')
    }
  }

  function selectSurface(surface: string) {
    const remaining = chosenExtras.filter(id => !id.startsWith('safety-set-'))
    if (surface === 'rasen') remaining.push('safety-set-1')
    changeSetup({ ...values, surface }, remaining)
  }

  function toggleExtra(id: string, on: boolean) {
    const remaining = chosenExtras.filter(entry => entry !== id && !(on && id.startsWith('safety-set-') && entry.startsWith('safety-set-')))
    const next = id === 'safety-set-2' && on ? { ...values, anchoringUnclear: true } : values
    changeSetup(next, on ? [...remaining, id] : remaining)
  }

  const selection: BookingSelection | null =
    date && price?.status === 'ok'
      ? {
          slug: castle.slug,
          date,
          endDate: endDate ?? date,
          fulfilment,
          postalCode: fulfilment === 'delivery' ? postalCode.trim() : undefined,
          extras: activeExtras,
        }
      : null

  function update<K extends keyof BookingFormValues>(key: K, value: BookingFormValues[K]) {
    setReviewed('')
    setNotice('')
    setValues((current) => ({ ...current, [key]: value }))
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const [wish,setWish] = useState<Wishes>({})
  const timing = offers && {offers, value:wish, delivery:fulfilment==='delivery', previous:values.timeSlot==='vortag', date, end:endDate||date}
  const payload = JSON.stringify({selection,values,paymentMethod,...(offers && Object.keys(wish).length ? {wish}:{}),totalCents:price?.status === 'ok' ? price.totalCents : null})
  const confirmed = reviewed === payload

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (keyConflict || !selection || submitting.current || price?.status !== 'ok' || price.totalCents === null) return

    const foundErrors = validateBookingForm(values, fulfilment)
    setErrors(foundErrors)
    setNotice('')

    const firstInvalid = bookingFieldOrder.find((key) => foundErrors[key])
    if (firstInvalid) {
      document.getElementById(`field-${firstInvalid}`)?.focus()
      return
    }

    // After an interrupted request, only the unchanged attempt may be retried.
    if (unresolved && attempt.current.payload !== payload) return
    if (!confirmed) {
      setReviewed(payload)
      return
    }
    if (attempt.current.payload !== payload) attempt.current = {key:crypto.randomUUID(),payload}
    submitting.current = true
    setBusy(true)
    try {
      const result = await fetch('/api/bestellen', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(payload),key:attempt.current.key})})
      const data = await result.json()
      if (result.status === 409 && data.code === 'KEY') {
        setKeyConflict(true)
        setUnresolved(false)
        return
      }
      if (!result.ok && data.code === 'RESELECT') {
        setUnresolved(false)
        setReviewed('')
        setPaymentMethod('reserve')
        setNotice(data.message || 'Bitte prüfen Sie Ihre Auswahl erneut.')
        return
      }
      if (!result.ok && data.code === 'availability') {
        setUnresolved(false)
        setReviewed('')
        try {
          setCalendar(await getCalendar(castle.slug))
        } catch {
          setNotice({ calendar: 'Der Kalender konnte nicht aktualisiert werden. Bitte laden Sie die Seite erneut.' })
          return
        }
        setNotice({ calendar: data.message || 'Bitte prüfen Sie den Zeitraum und Ihre Auswahl erneut.' })
        return
      }
      if (!result.ok) {
        if (!unresolved && [400, 403, 413].includes(result.status)) {
          setNotice(data.message)
          return
        }
        throw new Error(data.message)
      }
      if (inquiry !== (data.inquiry === true) || (inquiry && data.checkout)) {
        throw new Error('Der Eingang ist unklar. Bitte prüfen Sie denselben Vorgang erneut.')
      }
      if (paymentMethod === 'direct' || data.checkout) {
        if (paymentMethod !== 'direct' || typeof data.checkout !== 'string' || !data.checkout.trim()) {
          throw new Error('Zahlungsstatus unklar.')
        }
        const target = new URL(data.checkout, window.location.origin)
        if (target.protocol !== 'https:' && target.origin !== window.location.origin) {
          throw new Error('Zahlungsstatus unklar.')
        }
        setUnresolved(true)
        window.location.assign(target.href)
        return
      }
      if (!data.reference) throw new Error('Bestätigung fehlt.')
      setReceipt(data)
    } catch (error) {
      setUnresolved(true)
      setNotice(error instanceof Error ? error.message : 'Der Eingang konnte nicht bestätigt werden.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  const zoneLookup = fulfilment === 'delivery' && isValidPostalCode(postalCode) ? lookupDeliveryZone(postalCode) : null
  const postalCodeError =
    fulfilment === 'delivery' && postalCode.length > 0 && postalCode.length === 5 && zoneLookup?.status === 'on-request'
      ? `Entferntere Gebiete beliefern wir auf Anfrage.`
      : undefined
  const postalCodeHint =
    zoneLookup?.status === 'ok'
      ? `${zoneLookup.zone.label}: bis ${zoneLookup.zone.maxKm} km, Lieferpauschale ${formatCents(zoneLookup.zone.fee * 100)}`
      : 'Wir berechnen die Lieferpauschale nach Zone.'

  if (receipt) return (
    <section className="space-y-5 rounded-3xl bg-secondary p-6">
      <h3 id="bestaetigt" ref={focusResult} tabIndex={-1} className="scroll-mt-24 font-heading text-2xl font-semibold">
        {receipt.inquiry ? 'Vielen Dank für Ihre Anfrage' : 'Vielen Dank für Ihre Reservierung'}
      </h3>
      <p>{castle.name} · {selection && formatRange(selection.date, selection.endDate)}</p>
      <p>{receipt.inquiry ? 'Anfragenummer' : 'Reservierungsnummer'}{' '}
        <strong className="inline-block max-w-full wrap-anywhere">{receipt.reference}</strong>
      </p>
      {receipt.inquiry ? <>
        <p><strong>Ihre Anfrage ist unverbindlich.</strong> {inquiryNotice}</p>
        {!receipt.callRequested && <p>Wir prüfen, ob der Aufbau möglich ist, und melden uns bei Ihnen.</p>}
      </> : <p>Wir prüfen Ihre Angaben. Dies ist noch keine Buchungsbestätigung.</p>}
      {receipt.callRequested && (
        <p><strong>Bitte rufen Sie uns direkt{receipt.callPhone && ` unter ${receipt.callPhone}`} an.</strong>{' '}
          {receipt.inquiry ? 'Wir klären mit Ihnen, ob der Aufbau möglich ist.' : 'Wir klären mit Ihnen, ob Ihr Wunschtermin möglich ist.'}
        </p>
      )}
      <p>
        <strong>Ihre Wunschzeit für die {fulfilment === 'delivery' ? 'Lieferung' : 'Selbstabholung'}</strong>
        <br />{siteConfig.timeSlots.find(slot => slot.value === values.timeSlot)?.label}
        <br />{receipt.inquiry ? 'Der Termin und die Übergabezeiten sind noch offen.' : fulfilment === 'delivery'
          ? 'Die Zeitfenster für Lieferung und Abholung stimmen wir noch mit Ihnen ab.'
          : 'Die Uhrzeiten für Abholung und Rückgabe stimmen wir noch mit Ihnen ab.'}
      </p>
      {timing && Object.keys(wish).length > 0 && <TimeWishes {...timing} />}
      {receipt.mail && <p>Eingangsbestätigung per E-Mail: {receipt.mail}.</p>}

    </section>
  )
  return (
    <form noValidate onSubmit={handleSubmit} className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-x-12 [&_:is(input,select,textarea,button,a)]:scroll-mb-28">
      <fieldset disabled={locked} className="flex min-w-0 flex-col gap-10">
        <Step number={1} title="Zeitraum wählen">
          {typeof notice !== 'string' && (
            <p role="alert" ref={focusResult} tabIndex={-1} className="rounded-xl bg-secondary p-4">
              {notice.calendar}
            </p>
          )}
          <RentalDates today={today} from={date || ''} to={endDate || ''} calendars={[booked]} winter={new Set(calendar.winter)} castleName={castle.name} requestOnly={!!offers}
            change={(start,end) => { setNotice(''); setDate(start); setEndDate(end || undefined) }} />
          <div aria-live="polite" className="space-y-2 text-sm">
            {date && rangeOK && <p className="rounded-xl bg-secondary p-3 font-semibold">{castle.name} {offers ? 'anfragen' : 'ist frei'} · {formatRange(date, endDate || date)}</p>}
            {date && !rangeOK && <p className="text-destructive">{rangeStatus === 'booked' ? 'Die Burg ist in diesem Zeitraum bereits belegt.' : rangeStatus === 'end-before-start' ? 'Das Mietende liegt vor dem Mietbeginn.' : rangeStatus === 'too-long' ? 'Diesen Zeitraum können Sie direkt bei uns anfragen.' : 'Bitte wählen Sie einen Termin innerhalb des buchbaren Zeitraums.'}</p>}
            {!date && endDate && <p>Bitte wählen Sie auch den Mietbeginn.</p>}
            <p>Sie möchten länger mieten oder haben eine Frage? <Link href="/kontakt#anfrage" className="underline">Zum Kontaktformular</Link></p>
          </div>
        </Step>

        <Step number={2} title="Ihre Kontaktdaten">
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Art der Buchung">
            <OptionCard name="customerType" value="private" title="Privatperson" checked={!values.business} onChange={() => update('business', false)} />
            <OptionCard name="customerType" value="business" title="Firma oder Verein" checked={values.business} onChange={() => update('business', true)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {values.business && <FormField name="company" label="Vollständiger Firmen- oder Vereinsname" className="col-span-full" error={errors.company}>
              {(a11y) => <Input {...a11y} autoComplete="organization" value={values.company} className="h-12 rounded-lg bg-white" onChange={(e) => update('company', e.target.value)} />}
            </FormField>}
          <FormField name="firstName" label={values.business ? 'Vorname der vertretenden Person' : 'Vorname'} error={errors.firstName} required={true}>
            {(a11y) => <Input {...a11y} name="firstName" autoComplete="given-name" className="h-12 rounded-lg bg-white" value={values.firstName} onChange={(e) => update('firstName', e.target.value)} />}
          </FormField>
          <FormField name="lastName" label={values.business ? 'Nachname der vertretenden Person' : 'Nachname'} error={errors.lastName} required={true}>
            {(a11y) => <Input {...a11y} name="lastName" autoComplete="family-name" className="h-12 rounded-lg bg-white" value={values.lastName} onChange={(e) => update('lastName', e.target.value)} />}
          </FormField>
          <FormField className="col-span-full" name="deliveryStreet" label="Straße und Hausnummer" error={errors.deliveryStreet} required={true}>
            {(a11y) => <Input {...a11y} name="deliveryStreet" autoComplete="section-tenant street-address" className="h-12 bg-white" value={values.deliveryStreet} onChange={(e) => update('deliveryStreet', e.target.value)} />}
          </FormField>
            <FormField name="addressPostal" label="Postleitzahl" error={errors.addressPostal}>
              {(a11y) => (
                <Input
                  {...a11y}
                  name="addressPostal"
                  inputMode="numeric"
                  autoComplete="section-tenant postal-code"
                  maxLength={5}
                  placeholder="z. B. 85778"
                  className="h-11 text-base md:text-base"
                  value={values.addressPostal}
                  onChange={(event) => update('addressPostal', event.target.value.replace(/\D/g, ''))}
                />
              )}
            </FormField>
          <FormField name="deliveryCity" label="Ort" error={errors.deliveryCity} required={true}>
            {(a11y) => <Input {...a11y} name="deliveryCity" autoComplete="section-tenant address-level2" className="h-12 bg-white" value={values.deliveryCity} onChange={(e) => update('deliveryCity', e.target.value)} />}
          </FormField>
          <FormField name="email" label="E-Mail" error={errors.email}>
            {(a11y) => (
              <Input {...a11y} name="email" type="email" autoComplete="email" className="h-12 rounded-lg bg-white" value={values.email} onChange={(e) => update('email', e.target.value)} />
            )}
          </FormField>
          <FormField name="phone" label="Telefon" error={errors.phone} hint="Für Rückfragen zum Termin.">
            {(a11y) => (
              <Input {...a11y} name="phone" type="tel" autoComplete="tel" className="h-12 rounded-lg bg-white" value={values.phone} onChange={(e) => update('phone', e.target.value)} />
            )}
          </FormField>
          </div>
        <div className="grid gap-4 sm:grid-cols-6">
          <label className="col-span-full flex items-center gap-2">
            <input type="checkbox" checked={values.separateBilling} onChange={(e) => update('separateBilling', e.target.checked)} />
            Abweichender Rechnungsempfänger
          </label>
          {values.separateBilling && <>
          <FormField name="recipient" label="Name oder Firmenname" className="col-span-full" error={errors.recipient}>
            {(a11y) => <Input {...a11y} name="recipient" className="h-12 rounded-lg bg-white" value={values.recipient} onChange={(e) => update('recipient', e.target.value)} />}
          </FormField>
          <FormField name="street" label="Straße und Hausnummer" error={errors.street} className="sm:col-span-6">
            {(a11y) => (
              <Input {...a11y} name="street" autoComplete="billing street-address" className="h-12 rounded-lg bg-white" value={values.street} onChange={(e) => update('street', e.target.value)} />
            )}
          </FormField>
          <FormField name="postalCode" label="PLZ" error={errors.postalCode} className="sm:col-span-2">
            {(a11y) => (
              <Input {...a11y} name="postalCode" inputMode="numeric" autoComplete="billing postal-code" maxLength={5} className="h-12 rounded-lg bg-white" value={values.postalCode} onChange={(e) => update('postalCode', e.target.value.replace(/\D/g, ''))} />
            )}
          </FormField>
          <FormField name="city" label="Ort" error={errors.city} className="sm:col-span-4">
            {(a11y) => (
              <Input {...a11y} name="city" autoComplete="billing address-level2" className="h-12 rounded-lg bg-white" value={values.city} onChange={(e) => update('city', e.target.value)} />
            )}
          </FormField>
          <FormField name="billingEmail" label="E-Mail des Rechnungsempfängers" required={false} error={errors.billingEmail} className="sm:col-span-3">
            {(a11y) => <Input {...a11y} type="email" name="billingEmail" autoComplete="section-invoice billing email" className="h-12 rounded-lg bg-white" value={values.billingEmail} onChange={(e) => update('billingEmail', e.target.value)} />}
          </FormField>
          <FormField name="billingPhone" label="Telefon des Rechnungsempfängers" required={false} error={errors.billingPhone} className="sm:col-span-3">
            {(a11y) => <Input {...a11y} type="tel" name="billingPhone" autoComplete="section-invoice billing tel" className="h-12 rounded-lg bg-white" value={values.billingPhone} onChange={(e) => update('billingPhone', e.target.value)} />}
          </FormField>
          </>}
        </div>
        </Step>

        <Step number={3} title="Übergabe und Aufstellort">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Übergabe">
            <OptionCard
              name="fulfilment"
              value="pickup"
              checked={fulfilment === 'pickup'}
              onChange={(value) => { setWish({}); setFulfilment(value as Fulfilment) }}
              title="Selbstabholung"
              description="Ohne Lieferpauschale. Sie holen die Burg ab und bauen sie nach Anleitung auf."
            />
            <OptionCard
              name="fulfilment"
              value="delivery"
              checked={fulfilment === 'delivery'}
              onChange={(value) => { setWish({}); setFulfilment(value as Fulfilment) }}
              title="Lieferung mit Aufbau und Abbau"
              description="Wir liefern, bauen auf und wieder ab. Kostenerstattung nach Zone, Termin nach Absprache."
            />
          </div>

          {fulfilment === 'delivery' && <>
            <label className="flex items-center gap-3"><input type="checkbox" checked={values.otherDelivery} onChange={(e) => update('otherDelivery', e.target.checked)} /> An eine andere Anschrift liefern</label>
            {values.otherDelivery && (
          <div className="grid gap-4 sm:grid-cols-2">
          <h4 className="col-span-full font-semibold">Lieferanschrift</h4>
          <FormField className="col-span-full" name="venueStreet" label="Straße und Hausnummer" error={errors.venueStreet} required={true}>
            {(a11y) => <Input {...a11y} name="venueStreet" autoComplete="shipping street-address" className="h-12 bg-white" value={values.venueStreet} onChange={(e) => update('venueStreet', e.target.value)} />}
          </FormField>
            <FormField name="venuePostal" label="Postleitzahl" error={errors.venuePostal}>
              {(a11y) => (
                <Input
                  {...a11y}
                  name="venuePostal"
                  inputMode="numeric"
                  autoComplete="shipping postal-code"
                  maxLength={5}
                  placeholder="z. B. 85778"
                  className="h-11 text-base md:text-base"
                  value={values.venuePostal}
                  onChange={(event) => update('venuePostal', event.target.value.replace(/\D/g, ''))}
                />
              )}
            </FormField>
          <FormField name="venueCity" label="Ort" error={errors.venueCity} required={true}>
            {(a11y) => <Input {...a11y} name="venueCity" autoComplete="shipping address-level2" className="h-12 bg-white" value={values.venueCity} onChange={(e) => update('venueCity', e.target.value)} />}
          </FormField>
          </div>
            )}
            <p aria-live="polite" className="text-sm">{postalCodeError || postalCodeHint}</p>
          </>}
          <FormField name="timeSlot" label={fulfilment === 'delivery' ? 'Wann sollen wir liefern?' : 'Wann möchten Sie die Burg abholen?'} error={errors.timeSlot} className="max-w-md" hint="Die genaue Uhrzeit stimmen wir mit Ihnen ab.">
            {(a11y) => (
              <NativeSelect {...a11y} name="timeSlot" className={selectClass} value={values.timeSlot} onChange={(e) => update('timeSlot', e.target.value)}>
                <NativeSelectOption value="">Bitte wählen</NativeSelectOption>
                {siteConfig.timeSlots.map((slot) => (
                  <NativeSelectOption key={slot.value} value={slot.value}>
                    {slot.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </FormField>
          {timing && <TimeWishes {...timing} onChange={next=>{setWish(next);setReviewed('')}} />}
          {fulfilment === 'delivery' ? (
            <p className="text-sm text-muted-foreground">
              Hinweis zur Lieferung: Bitte halten Sie {siteConfig.rentalTerms.deliveryHelpers === 1 ? 'eine erwachsene Person' : `${siteConfig.rentalTerms.deliveryHelpers} erwachsene Personen`} bereit,
              die beim Tragen vom Fahrzeug zum Aufstellort hilft. Die Burg wiegt {castle.weightKg} kg.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Bitte kommen Sie {siteConfig.rentalTerms.minPersonsForSetup === 2 ? 'mindestens zu zweit' : `mit mindestens ${siteConfig.rentalTerms.minPersonsForSetup} Personen`} zur Abholung und bringen Sie Ihren Personalausweis mit.
              Die verpackte Hüpfburg misst {castle.packSize} und wiegt {castle.weightKg} kg. Bitte halten Sie dafür Platz im Fahrzeug frei.
              {castle.loadingNote && ' ' + castle.loadingNote} {siteConfig.pickup.previousDayNote}
            </p>
          )}
          <section aria-labelledby="aufstellort" className="-mx-4 grid min-w-0 gap-4 rounded-3xl border bg-[#fff9e9] px-3 py-4 sm:mx-0 sm:p-6">
            <h4 id="aufstellort" tabIndex={-1} className="flex scroll-mt-24 items-center gap-3 font-heading text-xl font-semibold"><MapPin aria-hidden="true" className="size-6 shrink-0" /> Aufstellort</h4>
            <FormField name="surface" label="Untergrund" error={errors.surface}>
              {(a11y) => (
                <NativeSelect {...a11y} required name="surface" className={selectClass} value={values.surface} onChange={(e) => selectSurface(e.target.value)}>
                  <NativeSelectOption value="">Bitte wählen</NativeSelectOption>
                  {siteConfig.surfaces.map((surface) => (
                    <NativeSelectOption key={surface.value} value={surface.value}>
                      {surface.label.split(' (')[0]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
            </FormField>
            <div className="grid gap-2 text-sm" role="status">
              {values.surface === 'hartflaeche' && <p>Auf Pflaster, Beton oder Asphalt müssen Verankerung und Fallschutz zum Aufstellort passen. Wir prüfen die Möglichkeiten mit Ihnen.</p>}
              {values.surface === 'rasen' && <p>Wählen Sie Rasen oder Wiese, wenn die Hüpfburg dort mit Erdnägeln verankert werden kann. {activeExtras.includes('safety-set-1') && 'Wir haben Safety-Set 1 für Sie ausgewählt. Sie können es entfernen.'}</p>}
              {values.surface && !['rasen', 'hartflaeche'].includes(values.surface) && <p>Wir klären mit Ihnen, ob die Hüpfburg dort sicher aufgebaut werden kann.</p>}
              {values.anchoringUnclear && <p id="anchoring-note"><strong>Die Verankerung ist noch offen.</strong> Ihre Anfrage ist unverbindlich.</p>}
            </div>
            {values.surface === 'rasen' && !activeExtras.includes('safety-set-2') && (
              <label className="flex min-h-11 cursor-pointer items-start gap-3">
                <input type="checkbox" name="anchoringUnclear" id="field-anchoringUnclear"
                  className="mt-0.5 size-5 shrink-0 accent-primary"
                  checked={!!values.anchoringUnclear} onChange={event => changeSetup({ ...values, anchoringUnclear: event.target.checked }, chosenExtras)} />
                Ich bin mir bei der Verankerung noch nicht sicher.
              </label>
            )}
            <FormField name="notes" label="Hinweise zum Aufstellort" required={false} error={errors.notes} hint={inquiry ? 'Falls bekannt, beschreiben Sie hier die Fläche oder Ihre eigene Lösung für Verankerung und Fallschutz.' : fulfilment === 'delivery' ? 'Zum Beispiel: Wie kommt unser Team vom Fahrzeug zur Aufbaufläche?' : 'Zum Beispiel: Was sollen wir bei der Vorbereitung für Ihren Aufbau berücksichtigen?'}>
              {(a11y) => (
                <textarea {...a11y} name="notes" rows={3} className={textareaClass} value={values.notes} onChange={(e) => update('notes', e.target.value)} />
              )}
            </FormField>
          </section>
        </Step>

        {extrasForFulfilment.length > 0 ? (
          <Step number={4} title="Welches Zubehör wünschen Sie?">
            <p role="status" className="text-sm">{inquiry
              ? 'Wir prüfen mit Ihnen, welche Ausstattung am Aufstellort möglich ist.'
              : 'Safety-Set 2 und Schallschutz können Sie unverbindlich anfragen. Wir prüfen dann Ihre gesamte Auswahl.'}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {extrasForFulfilment.map((extra) => (
                <label
                  key={extra.id}
                  className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 bg-card p-4 transition-colors hover:border-primary/50 has-[:checked]:border-primary has-[:checked]:bg-secondary"
                >
                  <input
                    type="checkbox"
                    name="extras"
                    value={extra.id}
                    checked={activeExtras.includes(extra.id)}
                    onChange={(event) => toggleExtra(extra.id, event.target.checked)}
                    className="mt-1 size-5 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-heading text-lg leading-snug font-semibold">{extra.name}</span>
                    </span>
                    <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{extra.description}</span>
                  </span>
                </label>
              ))}
            </div>
            <small className="text-sm text-muted-foreground">Im Freien regelmäßig den Wind messen. Ab Windstärke {siteConfig.rentalTerms.windLimit.beaufort} den Betrieb einstellen. Gibt die Anleitung der Burg eine niedrigere Grenze vor, gilt diese.</small>
          </Step>
        ) : null}
        <Step number={extrasForFulfilment.length > 0 ? 5 : 4} title={inquiry ? 'Hinweise zur Anfrage' : 'Vertragsbedingungen'}>
          <BookingForm inquiry={inquiry} values={values} errors={errors} update={update} />
        </Step>
      </fieldset>
      <aside aria-labelledby="warenkorb" className="self-start overflow-hidden rounded-3xl border bg-card shadow-sm lg:sticky lg:top-24">
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-b bg-secondary px-5 py-2">
          <h3 id="warenkorb" className="font-heading text-xl font-semibold">Warenkorb</h3>
          <button type="button" disabled={locked} aria-haspopup="dialog"
            className="min-h-11 rounded text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
            onClick={() => clearDialog.current?.showModal()}>
            Warenkorb leeren
          </button>
        </div>
        <dialog ref={clearDialog} aria-labelledby="clear-title" aria-describedby="clear-description"
          className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-card p-6 text-card-foreground shadow-xl backdrop:bg-black/50">
          <h4 id="clear-title" className="font-heading text-xl font-semibold">Warenkorb leeren?</h4>
          <p id="clear-description" className="my-4">Die Hüpfburg, das Zubehör und Ihre bisherigen Angaben werden entfernt.</p>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className="min-h-11 rounded-full border px-4 font-semibold focus-visible:outline-2"
              onClick={() => clearDialog.current?.close()}>Abbrechen</button>
            <button type="button" disabled={locked}
              className="min-h-11 rounded-full bg-destructive px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={() => window.location.replace('/huepfburgen/')}>Warenkorb leeren</button>
          </div>
        </dialog>
        <div className="grid gap-4 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-white">
              <CastleMedia castle={castle} contain sizes="96px" />
            </div>
            <div>
              <p className="font-heading text-lg font-semibold">{castle.name}</p>
              <p className="text-sm text-muted-foreground">{fulfilment === 'pickup' ? 'Selbstabholung' : 'Lieferung mit Aufbau und Abbau'}</p>
            </div>
          </div>
          {confirmed && <div id="review-selection" ref={focusResult} tabIndex={-1} className="grid scroll-mt-24 gap-2 border-y py-3 text-sm wrap-anywhere" role="status">
            <p><strong>{values.business ? values.company : values.firstName + ' ' + values.lastName}</strong><br />{values.deliveryStreet}, {values.addressPostal} {values.deliveryCity}<br />{values.business && <>{values.firstName} {values.lastName}<br /></>}{values.email} · {values.phone}</p>
            {values.separateBilling && <p><strong>Rechnung an</strong><br />{values.recipient}, {values.street}, {values.postalCode} {values.city}{values.billingEmail && <><br />{values.billingEmail}</>}{values.billingPhone && <><br />{values.billingPhone}</>}</p>}
            {fulfilment === 'delivery' && values.otherDelivery && <p><strong>Lieferort</strong><br />{values.venueStreet}, {values.venuePostal} {values.venueCity}</p>}
            <p>{siteConfig.timeSlots.find(slot => slot.value === values.timeSlot)?.label} · {siteConfig.surfaces.find(surface => surface.value === values.surface)?.label}</p>
            {timing && <TimeWishes {...timing} />}
            {values.notes && <p>{values.notes}</p>}
          </div>}
          <div aria-live="polite">
            <PriceSummary inquiry={inquiry} locked={locked} removeExtra={(id) => toggleExtra(id, false)} price={price} date={date} endDate={endDate} />
          </div>
          {!inquiry && price?.status === 'ok' && price.days > 1 && !values.business && <small>{privateOfferNote}</small>}
          {inquiry && (
            <div id="inquiry-notice" role="status" className="space-y-2 rounded-xl bg-[#fff9e9] p-4 text-sm">
              <p className="font-heading text-lg font-semibold">Unverbindliche Anfrage</p>
              <p>Wir prüfen, ob der Aufbau möglich ist, und melden uns bei Ihnen.</p>
              <p>{inquiryNotice}</p>
              {values.anchoringUnclear && !activeExtras.includes('safety-set-2') &&
                <button type="button" disabled={locked} className="min-h-11 text-left font-semibold underline underline-offset-4"
                  onClick={() => document.getElementById('aufstellort')?.focus()}>Verankerung in Schritt 3 klären</button>}
            </div>
          )}
          {directAvailable && values.surface && !inquiry && <fieldset disabled={locked} className="grid gap-3 rounded-xl border p-4">
            <legend className="px-1 font-heading font-semibold">Wie möchten Sie buchen?</legend>
            <label className="flex items-start gap-3"><input type="radio" name="payment" checked={paymentMethod === 'reserve'} onChange={() => setPaymentMethod('reserve')} />
              <span>Reservierung anfragen<small className="block">Wir prüfen Ihre Anfrage persönlich.</small></span></label>
            <label className="flex items-start gap-3"><input type="radio" name="payment" checked={paymentMethod === 'direct'} onChange={() => setPaymentMethod('direct')} />
              <span>Sofort online bezahlen<small className="block">{mode === 'test'
                ? 'Testzahlung mit Mollie. Es wird kein Geld eingezogen.'
                : 'Kartenzahlung mit Mollie. Mit erfolgreicher Zahlung ist Ihre Hüpfburg verbindlich gebucht.'}</small></span></label>
          </fieldset>}
          {keyConflict && (
            <p id="order-conflict" ref={focusResult} role="alert" tabIndex={-1} className="rounded-xl bg-secondary p-4">
              Zu diesem Vorgang liegen bereits andere Angaben vor. Bitte senden Sie keine neue Anfrage oder Buchung.{' '}
              <a className="font-semibold underline" href="/kontakt/" target="_blank" rel="noopener">Kontaktieren Sie uns</a>,
              damit wir den Stand klären können.
            </p>
          )}
          {typeof notice === 'string' && notice && <p role="alert" className="text-destructive">{notice}</p>}
          {unresolved && !busy && (
            <p role="status">Bitte starten Sie {inquiry ? 'keine neue Anfrage' : 'keine neue Buchung'}. Sie können denselben Vorgang erneut aufrufen oder{' '}
              <a className="underline" href="/kontakt/" target="_blank" rel="noopener">uns zur Klärung kontaktieren</a>.
            </p>
          )}
          <button type="submit" aria-describedby={inquiry ? 'inquiry-notice' : undefined} disabled={keyConflict || !selection || busy || price?.status !== 'ok' || price.totalCents == null}
            className="min-h-12 w-full rounded-full bg-primary px-4 py-3 font-heading font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {keyConflict ? 'Klärung erforderlich' : busy ? (inquiry ? 'Anfrage wird gespeichert …' : 'Buchung wird gespeichert …')
              : unresolved ? 'Denselben Vorgang erneut aufrufen'
              : inquiry ? (confirmed ? 'Unverbindlich anfragen' : 'Anfrage prüfen')
              : paymentMethod === 'direct' ? (!confirmed ? 'Buchung prüfen' : mode === 'test' ? 'Verbindlich buchen und Testzahlung starten' : 'Zahlungspflichtig bestellen')
              : offers ? (confirmed ? 'Reservierung anfragen' : 'Reservierung prüfen')
              : !confirmed ? 'Buchung prüfen'
              : mode === 'test' ? 'Testbuchung abschließen' : 'Zahlungspflichtig bestellen'}
          </button>
        </div>
      </aside>
    </form>
  )
}
