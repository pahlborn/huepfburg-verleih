'use client'

import Link from 'next/link'
import type { BookingFormErrors, BookingFormValues } from '@/lib/booking-validation'

interface BookingFormProps {
  values: BookingFormValues
  errors: BookingFormErrors
  update: <K extends keyof BookingFormValues>(key: K, value: BookingFormValues[K]) => void
}

export function BookingForm({ values, errors, update }: BookingFormProps) {
  const hasErrors = Object.values(errors).some(Boolean)

  return (
    <div className="flex flex-col gap-8">
      <fieldset className="flex min-w-0 flex-col gap-5">
        <legend className="sr-only">Ihre Angaben</legend>


        <div className="flex flex-col gap-4">
          {(
            [
              {
                key: 'termsAccepted',
                label: (
                  <>
                    Ich habe die{' '}
                    <Link href="/mietbedingungen" target="_blank" className="font-semibold underline underline-offset-4">
                      Mietbedingungen
                    </Link>{' '}
                    gelesen und akzeptiere sie.
                  </>
                ),
              },
              {
                key: 'privacyAccepted',
                label: (
                  <>
                    Ich habe die{' '}
                    <Link href="/datenschutz" target="_blank" className="font-semibold underline underline-offset-4">
                      Datenschutzerklärung
                    </Link>{' '}
                    zur Kenntnis genommen.
                  </>
                ),
              },
            ] as const
          ).map(({ key, label }) => {
            const error = errors[key]
            return (
              <div key={key}>
                <div className="flex items-start gap-3">
                  <input
                    id={`field-${key}`}
                    type="checkbox"
                    checked={values[key]}
                    onChange={(e) => update(key, e.target.checked)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `field-${key}-error` : undefined}
                    className="mt-0.5 size-5 shrink-0 accent-primary"
                  />
                  <label htmlFor={`field-${key}`} className="leading-snug">
                    {label}
                  </label>
                </div>
                {error ? (
                  <p id={`field-${key}-error`} className="mt-1.5 pl-8 text-sm font-semibold text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            )
          })}
        </div>
      </fieldset>

      <nav aria-label="Vertragsinformationen" className="flex flex-wrap gap-4 text-sm underline">
        <Link target="_blank" href="/mietbedingungen#zahlungsbedingungen">Zahlungsbedingungen</Link>
        <Link target="_blank" href="/mietbedingungen#widerruf">Widerrufsrecht</Link>
        <Link target="_blank" href="/preise-und-liefergebiet">Liefergebiet</Link>
        <Link target="_blank" href="/impressum">Impressum</Link>
      </nav>
      {hasErrors ? (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 font-semibold text-destructive">
          Bitte prüfen Sie die markierten Felder.
        </p>
      ) : null}
    </div>
  )
}
