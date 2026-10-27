'use client'

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/navigation'
import type { ActionResult } from '@/lib/event-rules'

// Guarda las sesiones "Termine" por detras.
//
// Al tocar "Guardar sesion", la app te lleva al calendario en el acto y este componente (que
// vive en toda la app, no en una pantalla) manda el pedido al servidor. Por eso el guardado
// sigue aunque cambies de pantalla. Muestra un aviso arriba: guardando, listo, o el error.
// Si falla por falta de conexion, conserva lo que cargaste y ofrece reintentar.

type SaveStatus = 'saving' | 'saved' | 'error'

export type SessionSave = {
  id: string
  eventId: string
  rpe: number
  status: SaveStatus
  message?: string
  canRetry?: boolean
  formData: FormData
}

type Context = {
  saves: SessionSave[]
  enqueue: (input: { eventId: string; rpe: number; formData: FormData }) => void
}

const SessionSaveContext = createContext<Context>({ saves: [], enqueue: () => {} })

export function useSessionSaves(): Context {
  return useContext(SessionSaveContext)
}

const SAVED_VISIBLE_MS = 4500

export function SessionSaveProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [saves, setSaves] = useState<SessionSave[]>([])

  const patch = useCallback((id: string, changes: Partial<SessionSave>) => {
    setSaves((list) => list.map((s) => (s.id === id ? { ...s, ...changes } : s)))
  }, [])

  const remove = useCallback((id: string) => {
    setSaves((list) => list.filter((s) => s.id !== id))
  }, [])

  const send = useCallback(
    async (id: string, formData: FormData) => {
      patch(id, { status: 'saving', message: undefined, canRetry: false })

      try {
        const res = await fetch('/api/sesion', {
          method: 'POST',
          body: formData,
          keepalive: true, // el pedido sigue aunque cambies de pantalla
        })

        // Si la sesion de la cuenta vencio, el servidor responde con la pantalla de ingreso
        // en vez de datos
        const isJson = res.headers.get('content-type')?.includes('application/json')
        if (res.redirected || !isJson) {
          patch(id, {
            status: 'error',
            message: 'Tu sesión venció. Volvé a ingresar y cargá la sesión de nuevo.',
            canRetry: false,
          })
          return
        }

        const result = (await res.json()) as ActionResult

        // Pase lo que pase, se actualiza la pantalla con lo que realmente quedo guardado
        router.refresh()

        if (result.ok) {
          patch(id, { status: 'saved', message: result.message })
          setTimeout(() => remove(id), SAVED_VISIBLE_MS)
        } else {
          patch(id, { status: 'error', message: result.error, canRetry: false })
        }
      } catch {
        // Sin conexion: lo cargado se conserva y se puede reintentar
        patch(id, {
          status: 'error',
          message:
            'No se pudo conectar para guardar la sesión. Lo que cargaste se conserva: reintentá cuando tengas conexión.',
          canRetry: true,
        })
      }
    },
    [patch, remove, router]
  )

  const enqueue = useCallback(
    (input: { eventId: string; rpe: number; formData: FormData }) => {
      const id = crypto.randomUUID()
      setSaves((list) => [
        ...list,
        {
          id,
          eventId: input.eventId,
          rpe: input.rpe,
          status: 'saving',
          formData: input.formData,
        },
      ])
      void send(id, input.formData)
    },
    [send]
  )

  return (
    <SessionSaveContext.Provider value={{ saves, enqueue }}>
      {children}

      {saves.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col gap-2 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
          {saves.map((s) => (
            <div
              key={s.id}
              role={s.status === 'error' ? 'alert' : 'status'}
              className={`enter pointer-events-auto mx-auto w-full max-w-md rounded-2xl p-3 text-sm shadow-lg shadow-black/25 ${
                s.status === 'error'
                  ? 'bg-red-950 text-red-300 ring-1 ring-red-400'
                  : s.status === 'saved'
                    ? 'bg-emerald-950 text-emerald-300 ring-1 ring-emerald-700'
                    : 'bg-neutral-900 text-neutral-100 ring-1 ring-brand'
              }`}
            >
              {s.status === 'saving' && (
                <p className="font-medium">Guardando tu sesión…</p>
              )}
              {s.status === 'saved' && <p className="font-medium">✓ {s.message}</p>}
              {s.status === 'error' && (
                <div className="space-y-2">
                  <p className="font-medium">{s.message}</p>
                  <div className="flex gap-4">
                    {s.canRetry && (
                      <button
                        type="button"
                        onClick={() => void send(s.id, s.formData)}
                        className="font-semibold underline"
                      >
                        Reintentar
                      </button>
                    )}
                    <button type="button" onClick={() => remove(s.id)} className="underline">
                      {s.canRetry ? 'Descartar' : 'Cerrar'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </SessionSaveContext.Provider>
  )
}
