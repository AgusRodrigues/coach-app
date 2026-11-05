'use client'

import { useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { parseSessionForm } from '@/lib/session-rules'
import { useBackgroundSaves } from '@/components/BackgroundSaveProvider'

// Envuelve el formulario "Termine". Al guardar:
//   1. valida en el telefono, con las MISMAS reglas que el servidor: si algo esta mal, lo marca
//      aca, con el formulario todavia lleno;
//   2. si esta bien, manda el guardado por detras y te lleva al calendario en el acto.
export default function SessionForm({
  eventId,
  kind,
  weekHref,
  children,
}: {
  eventId: string
  kind: string
  weekHref: string
  children: ReactNode
}) {
  const router = useRouter()
  const { enqueue } = useBackgroundSaves()
  const [error, setError] = useState<string | null>(null)
  const sent = useRef(false)

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sent.current) return // evita guardar dos veces con un doble toque

    const formData = new FormData(e.currentTarget)
    const parsed = parseSessionForm(formData, kind)

    if (!parsed.ok) {
      setError(parsed.error)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    sent.current = true
    enqueue({ kind: 'session', eventId, rpe: parsed.data.rpe, formData })
    router.push(weekHref)
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {error && (
        <p role="alert" className="rounded-xl bg-red-950 p-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {children}
    </form>
  )
}
