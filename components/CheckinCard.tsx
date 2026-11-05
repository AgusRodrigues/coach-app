'use client'

import Link from 'next/link'
import { useBackgroundSaves } from '@/components/BackgroundSaveProvider'

// Tarjeta del check-in en el inicio. Si falta, es un llamado a hacerlo; si ya esta, queda
// discreta. Un check-in que se esta guardando por detras ya cuenta como hecho: asi el inicio
// lo muestra al instante, sin esperar al servidor (si el guardado falla, vuelve a faltar).
export default function CheckinCard({ hasCheckin }: { hasCheckin: boolean }) {
  const { saves } = useBackgroundSaves()
  const savingNow = saves.some((s) => s.kind === 'checkin' && s.status !== 'error')

  if (hasCheckin || savingNow) {
    return (
      <Link
        href="/checkin"
        className="flex items-center justify-between rounded-2xl bg-neutral-900 p-4 text-sm"
      >
        <span className="font-medium text-emerald-300">✓ Check-in de hoy hecho</span>
        <span className="text-neutral-400">Editar</span>
      </Link>
    )
  }

  return (
    <Link
      href="/checkin"
      className="flex items-center justify-between gap-3 rounded-2xl border border-brand bg-brand-soft p-4"
    >
      <div>
        <p className="font-semibold">Check-in de la mañana</p>
        <p className="text-sm text-neutral-400">Sueño, energía y dolor muscular. Son 10 segundos.</p>
      </div>
      <span className="shrink-0 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand">
        Hacer
      </span>
    </Link>
  )
}
