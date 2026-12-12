'use client'

import { useEffect, useRef, type ReactNode } from 'react'

export function SpecsDisclosure({ children }: { children: ReactNode }) {
  const panel = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function showSpecs() {
      if (location.hash === '#technische-daten' && panel.current) {
        panel.current.open = true
        panel.current.scrollIntoView({ block: 'start' })
      }
    }
    showSpecs()
    window.addEventListener('hashchange', showSpecs)
    return () => window.removeEventListener('hashchange', showSpecs)
  }, [])
  return <details ref={panel} id="technische-daten" className="scroll-mt-24 rounded-2xl border bg-card px-4 py-3">
    <summary className="cursor-pointer font-semibold">Maße und techn. Details</summary>
    <div className="pt-4">{children}</div>
  </details>
}
