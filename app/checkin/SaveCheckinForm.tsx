'use client'

import { useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { parseCheckinForm } from '@/lib/checkin-rules'
import { useBackgroundSaves } from '@/components/BackgroundSaveProvider'

// Envuelve el formulario del check-in. Al guardar:
//   1. valida en el telefono, con las MISMAS reglas que el servidor: si algo esta mal, lo marca
//      aca, con el formulario todavia lleno;
//   2. si esta bien, manda el guardado por detras y te lleva al inicio en el acto, donde el
//      check-in ya figura como hecho.
export default function SaveCheckinForm({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { enqueue } = useBackgroundSaves()
  const [error, setError] = useState<string | null>(null)
  const sent = useRef(false)

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sent.current) return // evita guardar dos veces con un doble toque

    const formData = new FormData(e.currentTarget)
    const parsed = parseCheckinForm(formData)

    if (!parsed.ok) {
      setError(parsed.error)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    sent.current = true
    enqueue({ kind: 'checkin', formData })
    router.push('/')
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
