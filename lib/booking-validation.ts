import { siteConfig } from '@/lib/site-config'

export interface BookingFormValues {
  otherDelivery: boolean
  venueStreet: string
  venuePostal: string
  venueCity: string
  business: boolean
  company: string
  addressPostal: string
  firstName: string
  lastName: string
  otherRecipient: boolean
  billingEmail: string
  billingPhone: string
  recipient: string
  separateBilling: boolean
  deliveryStreet: string
  deliveryCity: string
  email: string
  phone: string
  street: string
  postalCode: string
  city: string
  timeSlot: string
  surface: string
  anchoringUnclear?: boolean
  notes: string
  termsAccepted: boolean
  privacyAccepted: boolean
}

export type BookingFormErrors = Partial<Record<keyof BookingFormValues, string>>

export const emptyBookingForm: BookingFormValues = {
  otherDelivery: false, venueStreet: '', venuePostal: '', venueCity: '',
  business: false, company: '', addressPostal: '',
  firstName: '', lastName: '', recipient: '', billingEmail: '', billingPhone: '', otherRecipient: false, separateBilling: false, deliveryStreet: '', deliveryCity: '',
  email: '',
  phone: '',
  street: '',
  postalCode: '',
  city: '',
  timeSlot: '',
  surface: '',
  notes: '',
  termsAccepted: false,
  privacyAccepted: false,
}

/** Reihenfolge, in der Fehler im Formular angezeigt und fokussiert werden. */
export const bookingFieldOrder: (keyof BookingFormValues)[] = [
  'company', 'firstName', 'lastName', 'deliveryStreet', 'addressPostal', 'deliveryCity', 'email', 'phone', 'recipient', 'street', 'postalCode', 'city', 'billingEmail', 'billingPhone', 'venueStreet', 'venuePostal', 'venueCity', 'timeSlot', 'surface', 'notes',
  'termsAccepted',
  'privacyAccepted',
]

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Wird im Browser (sofortiges Feedback) und auf dem Server (verbindlich) verwendet. */
export function validateBookingForm(values: BookingFormValues, fulfilment?: string): BookingFormErrors {
  const errors: BookingFormErrors = {}
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

  if (!text(values.firstName)) errors.firstName = 'Bitte geben Sie Ihren Vornamen an.'
  if (!text(values.lastName)) errors.lastName = 'Bitte geben Sie Ihren Nachnamen an.'
  if (values.business && !text(values.company)) errors.company = 'Bitte geben Sie den Firmen- oder Vereinsnamen an.'
  if (!/^\d{5}$/.test(values.addressPostal)) errors.addressPostal = 'Bitte geben Sie die fünfstellige PLZ an.'
    if (!text(values.deliveryStreet)) errors.deliveryStreet = 'Bitte geben Sie Straße und Hausnummer an.'
    if (!text(values.deliveryCity)) errors.deliveryCity = 'Bitte geben Sie den Ort an.'
  if (fulfilment === 'delivery' && values.otherDelivery) {
    if (!text(values.venueStreet)) errors.venueStreet = 'Bitte geben Sie die Lieferanschrift an.'
    if (!/^\d{5}$/.test(values.venuePostal)) errors.venuePostal = 'Bitte geben Sie die PLZ des Lieferorts an.'
    if (!text(values.venueCity)) errors.venueCity = 'Bitte geben Sie den Lieferort an.'
  }
  if ((values.separateBilling || values.otherRecipient) && !text(values.recipient)) errors.recipient = 'Bitte geben Sie den Namen für die Rechnung an.'
  if (!emailPattern.test(text(values.email))) errors.email = 'Bitte geben Sie eine gültige E-Mail-Adresse an.'
  if (text(values.phone).replace(/\D/g, '').length < 6) errors.phone = 'Bitte geben Sie eine Telefonnummer an.'
  if (values.separateBilling) {
    if (text(values.billingEmail) && !emailPattern.test(text(values.billingEmail))) errors.billingEmail = 'Bitte geben Sie eine gültige E-Mail-Adresse an.'
    if (text(values.billingPhone) && text(values.billingPhone).replace(/\D/g, '').length < 6) errors.billingPhone = 'Bitte geben Sie eine gültige Telefonnummer an.'
    if (text(values.street).length < 3) errors.street = 'Bitte geben Sie Straße und Hausnummer an.'
    if (!/^\d{5}$/.test(text(values.postalCode))) errors.postalCode = 'Bitte geben Sie eine 5-stellige Postleitzahl an.'
    if (text(values.city).length < 2) errors.city = 'Bitte geben Sie den Ort an.'
  }
  if (!siteConfig.timeSlots.some((slot) => slot.value === values.timeSlot)) {
    errors.timeSlot = 'Bitte wählen Sie eine Wunschzeit.'
  }
  if (!siteConfig.surfaces.some((surface) => surface.value === values.surface)) {
    errors.surface = 'Bitte geben Sie den Untergrund am Aufstellort an.'
  }
  if (text(values.notes).length > 1000) errors.notes = 'Bitte fassen Sie sich kürzer (maximal 1000 Zeichen).'
  if (!values.termsAccepted) errors.termsAccepted = 'Bitte bestätigen Sie, dass Sie die Mietbedingungen gelesen haben.'
  if (!values.privacyAccepted) errors.privacyAccepted = 'Bitte bestätigen Sie die Datenschutzerklärung.'

  return errors
}

// Both form and server classify the actual selection. No price or availability
// guarantee follows from this decision. Invalid inputs still need validation.
export function requiresInquiry(
  values: Pick<BookingFormValues, 'surface' | 'anchoringUnclear'>,
  extras: readonly string[],
): boolean {
  return values.surface !== 'rasen' ||
    (values.anchoringUnclear !== undefined && values.anchoringUnclear !== false) ||
    !(extras.length === 0 || (extras.length === 1 && extras[0] === 'safety-set-1'))
}
