'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { todayISO } from '@/lib/dates'
import { isCombined } from '@/lib/disciplines'
import { parseCompetitionCreate, parseCompetitionResult } from '@/lib/competition-rules'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function back(kind: 'error' | 'message', text: string): never {
  redirect(`/competencias?${kind}=${encodeURIComponent(text)}`)
}

function refresh() {
  revalidatePath('/competencias')
  revalidatePath('/calendario')
  revalidatePath('/')
  revalidatePath('/progreso')
}

export async function createCompetition(formData: FormData) {
  const supabase = await createClient()

  // Las reglas (que prueba es valida, como se lee una marca) viven en lib/competition-rules.ts
  const parsed = parseCompetitionCreate(formData)
  if (!parsed.ok) back('error', parsed.error)
  const d = parsed.data

  // user_id se completa solo con el usuario logueado (default auth.uid())
  const { error } = await supabase.from('competitions').insert({
    event_date: d.date,
    name: d.name,
    discipline: d.discipline,
    discipline_label: d.label,
    importance: d.importance,
    goal_value: d.goal,
    notes: d.notes,
  })

  if (error) back('error', 'No se pudo guardar la competencia.')

  refresh()
  back('message', 'Competencia guardada.')
}

export async function saveResult(formData: FormData) {
  const supabase = await createClient()

  const id = String(formData.get('id') ?? '')
  if (!UUID.test(id)) back('error', 'Competencia no encontrada.')

  // RLS: solo encuentra competencias propias
  const { data: comp } = await supabase
    .from('competitions')
    .select('id, event_date, discipline')
    .eq('id', id)
    .maybeSingle()

  if (!comp) back('error', 'Competencia no encontrada.')
  if (comp!.event_date > todayISO()) {
    back('error', 'Todavía no se corrió: el resultado se carga desde el día de la competencia.')
  }

  // Se valida TODO antes de guardar nada
  const parsed = parseCompetitionResult(formData, comp!.discipline)
  if (!parsed.ok) back('error', parsed.error)
  const { total, wind, events } = parsed.data

  const { error } = await supabase
    .from('competitions')
    .update({ result_value: total, wind_ms: wind })
    .eq('id', id)

  if (error) back('error', 'No se pudo guardar el resultado.')

  // Combinadas: el resultado de cada prueba
  if (isCombined(comp!.discipline)) {
    if (events.length > 0) {
      // upsert: si ya habia cargadas pruebas, se actualizan en vez de duplicarse
      const { error: eventsError } = await supabase
        .from('competition_events')
        .upsert(
          events.map((e) => ({ competition_id: id, ...e })),
          { onConflict: 'competition_id,event_order' }
        )
      if (eventsError) {
        refresh()
        back('error', 'Se guardó el total, pero no se pudo guardar el resultado de cada prueba.')
      }
    }

    // Las pruebas que se dejaron vacias al corregir se borran
    let cleanup = supabase.from('competition_events').delete().eq('competition_id', id)
    if (events.length > 0) {
      cleanup = cleanup.not('event_order', 'in', `(${events.map((e) => e.event_order).join(',')})`)
    }
    await cleanup
  }

  refresh()
  back('message', 'Resultado guardado.')
}

export async function deleteCompetition(formData: FormData) {
  const supabase = await createClient()

  const id = String(formData.get('id') ?? '')
  if (!UUID.test(id)) back('error', 'Competencia no encontrada.')

  // Las pruebas de una combinada se borran solas junto con la competencia
  const { error } = await supabase.from('competitions').delete().eq('id', id)
  if (error) back('error', 'No se pudo eliminar la competencia.')

  refresh()
  back('message', 'Competencia eliminada.')
}
