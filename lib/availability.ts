import type { ISODate } from '@/lib/dates'

export type TimeOffers = Record<'pickup'|'back'|'delivery'|'collection', string[]>

export async function getCalendar(slug: string): Promise<{offers?:TimeOffers, days: ISODate[], winter: ISODate[], mode: 'live' | 'test', directAvailable?: boolean}> {
  const response = await fetch('/api/termine?burg=' + encodeURIComponent(slug), {cache: 'no-store'})
  if (!response.ok) throw new Error('Der Buchungskalender ist gerade nicht erreichbar.')
  return response.json()
}
export async function getBookedDates(slug: string) {
  return (await getCalendar(slug)).days
}
