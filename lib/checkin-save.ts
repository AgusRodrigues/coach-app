import 'server-only'
import { revalidatePath } from 'next/cache'
import type { createClient } from '@/utils/supabase/server'
import { todayISO } from '@/lib/dates'
import { parseCheckinForm } from '@/lib/checkin-rules'
import type { ActionResult } from '@/lib/event-rules'

// Guarda el check-in de hoy. Hay uno por dia: si ya existe, se actualiza.
// Devuelve un resultado (no redirige): el telefono ya mostro el check-in como hecho.

type Supa = Awaited<ReturnType<typeof createClient>>

const fail = (error: string): ActionResult => ({ ok: false, error })

export async function saveCheckinToDb(supabase: Supa, fd: FormData): Promise<ActionResult> {
  // Se valida todo antes de guardar (con las mismas reglas que uso el telefono)
  const parsed = parseCheckinForm(fd)
  if (!parsed.ok) return fail(parsed.error)
  const d = parsed.data

  // El usuario sale de la sesion verificada, nunca de un dato del formulario
  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub
  if (!userId) return fail('Tu sesión venció. Volvé a ingresar.')

  const { error } = await supabase.from('daily_checkins').upsert(
    {
      user_id: userId,
      checkin_date: todayISO(),
      sleep_hours: d.sleepHours,
      sleep_quality: d.quality,
      energy: d.energy,
      soreness: d.soreness,
      notes: d.notes,
    },
    { onConflict: 'user_id,checkin_date' }
  )

  if (error) return fail('No se pudo guardar el check-in.')

  revalidatePath('/')
  revalidatePath('/checkin')
  revalidatePath('/progreso')

  return { ok: true, message: 'Check-in guardado.' }
}
