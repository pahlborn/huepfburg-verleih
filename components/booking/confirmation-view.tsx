import { LinkButton } from '@/components/common/link-button'

export function ConfirmationView() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-4xl font-semibold">Buchungsvorschau</h1>
      <p className="my-6">In der Vorschau werden keine Buchungen entgegengenommen.</p>
      <LinkButton href="/huepfburgen">Zu den Hüpfburgen</LinkButton>
    </section>
  )
}
