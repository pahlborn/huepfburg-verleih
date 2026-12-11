import Link from 'next/link'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import type { FaqItem } from '@/lib/faq'

interface FaqListProps {
  items: FaqItem[]
}

export function FaqList({ items }: FaqListProps) {
  return (
    <Accordion className="rounded-3xl border bg-card px-5 sm:px-6">
      {items.map((item) => (
        <AccordionItem key={item.id} value={item.id}>
          <AccordionTrigger className="text-left font-heading text-lg font-medium">{item.question}</AccordionTrigger>
          <AccordionContent className="text-base leading-relaxed text-muted-foreground">
            <p>{item.answer}</p>
            {item.links?.map(({ href, label }) => (
              <Link key={href} href={href} className="mt-2 block w-fit font-medium text-foreground underline underline-offset-4">{label}</Link>
            ))}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
