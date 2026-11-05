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

// Guarda por detras lo que cargas en un formulario (una sesion, un check-in).
//
// Al tocar "Guardar", la app te lleva a la pantalla siguiente en el acto, y este componente
// (que vive en toda la app, no en una pantalla) manda el pedido al servidor. Por eso el
// guardado sigue aunque cambies de pantalla. Muestra un aviso arriba: guardando, listo, o el
// error. Si falla por falta de conexion, conserva lo que cargaste y ofrece reintentar.
//
// Para sumar otro tipo de guardado: agregar su tipo en SaveKind, su ruta en ENDPOINTS y sus
// textos abajo.

export type SaveKind = 'session' | 'checkin'

type SaveStatus = 'saving' | 'saved' | 'error'

export type BackgroundSave = {
  id: string
  kind: SaveKind
  eventId?: string // solo las sesiones
  rpe?: number // solo las sesiones
  status: SaveStatus
  message?: string
  canRetry?: boolean
  formData: FormData
}

type EnqueueInput =
  | { kind: 'session'; eventId: string; rpe: number; formData: FormData }
  | { kind: 'checkin'; formData: FormData }

type Context = {
  saves: BackgroundSave[]
  enqueue: (input: EnqueueInput) => void
}

const ENDPOINTS: Record<SaveKind, string> = {
  session: '/api/sesion',
  checkin: '/api/checkin',
}

const TEXTS: Record<SaveKind, { saving: string; offline: string; expired: string }> = {
  session: {
    saving: 'Guardando tu sesión…',
    offline:
      'No se pudo conectar para guardar la sesión. Lo que cargaste se conserva: reintentá cuando tengas conexión.',
    expired: 'Tu sesión venció. Volvé a ingresar y cargá la sesión de nuevo.',
  },
  checkin: {
    saving: 'Guardando tu check-in…',
    offline:
      'No se pudo conectar para guardar el check-in. Lo que cargaste se conserva: reintentá cuando tengas conexión.',
    expired: 'Tu sesión venció. Volvé a ingresar y hacé el check-in de nuevo.',
  },
}

const SAVED_VISIBLE_MS = 4500

const BackgroundSaveContext = createContext<Context>({ saves: [], enqueue: () => {} })

export function useBackgroundSaves(): Context {
  return useContext(BackgroundSaveContext)
}

export function BackgroundSaveProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [saves, setSaves] = useState<BackgroundSave[]>([])

  const patch = useCallback((id: string, changes: Partial<BackgroundSave>) => {
    setSaves((list) => list.map((s) => (s.id === id ? { ...s, ...changes } : s)))
  }, [])

  const remove = useCallback((id: string) => {
    setSaves((list) => list.filter((s) => s.id !== id))
  }, [])

  const send = useCallback(
    async (id: string, kind: SaveKind, formData: FormData) => {
      patch(id, { status: 'saving', message: undefined, canRetry: false })

      try {
        const res = await fetch(ENDPOINTS[kind], {
          method: 'POST',
          body: formData,
          keepalive: true, // el pedido sigue aunque cambies de pantalla
        })

        // Si la sesion de la cuenta vencio, el servidor responde con la pantalla de ingreso
        // en vez de datos
        const isJson = res.headers.get('content-type')?.includes('application/json')
        if (res.redirected || !isJson) {
          patch(id, { status: 'error', message: TEXTS[kind].expired, canRetry: false })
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
        patch(id, { status: 'error', message: TEXTS[kind].offline, canRetry: true })
      }
    },
    [patch, remove, router]
  )

  const enqueue = useCallback(
    (input: EnqueueInput) => {
      const id = crypto.randomUUID()
      const save: BackgroundSave =
        input.kind === 'session'
          ? {
              id,
              kind: 'session',
              eventId: input.eventId,
              rpe: input.rpe,
              status: 'saving',
              formData: input.formData,
            }
          : { id, kind: 'checkin', status: 'saving', formData: input.formData }

      setSaves((list) => [...list, save])
      void send(id, input.kind, input.formData)
    },
    [send]
  )

  return (
    <BackgroundSaveContext.Provider value={{ saves, enqueue }}>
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
                <p className="font-medium">{TEXTS[s.kind].saving}</p>
              )}
              {s.status === 'saved' && <p className="font-medium">✓ {s.message}</p>}
              {s.status === 'error' && (
                <div className="space-y-2">
                  <p className="font-medium">{s.message}</p>
                  <div className="flex gap-4">
                    {s.canRetry && (
                      <button
                        type="button"
                        onClick={() => void send(s.id, s.kind, s.formData)}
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
    </BackgroundSaveContext.Provider>
  )
}
