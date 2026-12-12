export const privateOfferNote = '* Bei privaten Feiern sparen Sie ab dem zweiten Miettag 30 % auf Hüpfburg und Safety-Set. Für Vereine und Firmen gilt täglich der reguläre Preis.'

export function MultiDayOffer() {
  return (
    <div>
      <span className="inline-block rounded-full bg-blue-100 px-3 py-1 text-sm font-bold text-blue-950">Mehrtagesrabatt*</span>
      <small className="mt-1 block text-muted-foreground">{privateOfferNote}</small>
    </div>
  )
}
