import 'server-only'
import { revalidatePath } from 'next/cache'
import type { createClient } from '@/utils/supabase/server'
import { daysBetween, isoDateInTZ } from '@/lib/dates'
import { parseSessionForm } from '@/lib/session-rules'
import type { ActionResult } from '@/lib/event-rules'

// Guarda una sesion "Termine": la sesion, las repeticiones de pista o las series de gimnasio,
// y la molestia. Devuelve un resultado (no redirige): el telefono ya mostro la sesion como
// registrada y aca se confirma.
//
// Las consultas que no dependen una de otra salen juntas (antes iban una detras de otra).

type Supa = Awaited<ReturnType<typeof createClient>>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (error: string): ActionResult => ({ ok: false, error })

export async function saveSessionToDb(supabase: Supa, fd: FormData): Promise<ActionResult> {
  const eventId = String(fd.get('event_id') ?? '')
  if (!UUID.test(eventId)) return fail('No se encontró el evento.')

  // El evento y "¿ya hay una sesion registrada?" no dependen uno del otro: salen juntos.
  // RLS: solo encuentra eventos propios.
  const [eventRes, existingRes] = await Promise.all([
    supabase.from('calendar_events').select('id, kind, starts_at').eq('id', eventId).maybeSingle(),
    supabase.from('session_logs').select('id').eq('event_id', eventId).limit(1),
  ])

  const event = eventRes.data
  if (!event) return fail('No se encontró el evento.')

  // Se valida TODO antes de guardar nada (con las mismas reglas que uso el telefono)
  const parsed = parseSessionForm(fd, event.kind)
  if (!parsed.ok) return fail(parsed.error)
  const d = parsed.data

  // Evitar registrar dos veces la misma sesion
  if (existingRes.data && existingRes.data.length > 0) {
    return fail('Esa sesión ya estaba registrada.')
  }

  const eventDate = isoDateInTZ(event.starts_at)

  // Ejercicios nuevos escritos a mano: se reutiliza el existente si ya hay uno con el mismo
  // nombre, y si no, se crea como ejercicio propio.
  const resolvedExerciseIds: string[] = []

  if (d.gymExercises.length > 0) {
    const nameToId = new Map<string, string>()
    let userId: string | undefined

    if (d.gymExercises.some((e) => !e.exerciseId)) {
      const [visibleRes, claimsRes] = await Promise.all([
        supabase.from('exercises').select('id, name'),
        supabase.auth.getClaims(),
      ])
      for (const ex of visibleRes.data ?? []) {
        nameToId.set(String(ex.name).toLowerCase(), String(ex.id))
      }
      userId = claimsRes.data?.claims?.sub
      if (!userId) return fail('Tu sesión venció. Volvé a ingresar.')
    }

    for (const ex of d.gymExercises) {
      if (ex.exerciseId) {
        resolvedExerciseIds.push(ex.exerciseId)
        continue
      }

      const name = ex.newName as string
      const key = name.toLowerCase()
      let id = nameToId.get(key)

      if (!id) {
        const { data: created, error: createError } = await supabase
          .from('exercises')
          .insert({ user_id: userId, name, category: 'otro' })
          .select('id')
          .single()

        if (createError || !created) return fail(`No se pudo crear el ejercicio «${name}».`)
        id = String(created.id)
        nameToId.set(key, id)
      }

      resolvedExerciseIds.push(id)
    }
  }

  const sessionKind =
    event.kind === 'track' ? 'track' : event.kind === 'gym' ? 'gym' : 'other'

  const { data: session, error: sessionError } = await supabase
    .from('session_logs')
    .insert({
      event_id: eventId,
      kind: sessionKind,
      started_at: event.starts_at,
      duration_min: d.duration,
      rpe: d.rpe,
      feeling: d.feeling,
      notes: d.notes,
      gym_day: d.gymDay,
    })
    .select('id')
    .single()

  if (sessionError || !session) return fail('No se pudo guardar la sesión.')
  const sessionId = String(session.id)

  // Repeticiones, series y molestia dependen de la sesion, pero no entre si: salen juntas.
  const saveEfforts = async (): Promise<boolean> => {
    if (d.efforts.length === 0) return true
    const { error } = await supabase.from('track_efforts').insert(
      d.efforts.map((e) => ({
        ...e,
        session_id: sessionId,
        start_type: d.startType,
        surface: d.surface,
      }))
    )
    return !error
  }

  const saveSets = async (): Promise<boolean> => {
    if (d.gymExercises.length === 0) return true
    const rows = d.gymExercises.flatMap((ex, exIndex) =>
      ex.sets.map((s, setIndex) => ({
        session_id: sessionId,
        exercise_id: resolvedExerciseIds[exIndex],
        exercise_order: exIndex + 1,
        set_number: setIndex + 1,
        reps: s.reps,
        load_kg: s.load_kg,
      }))
    )
    const { error } = await supabase.from('gym_sets').insert(rows)
    return !error
  }

  // Molestia: si ya hay una activa en esa zona, es la misma: se actualiza su estado actual
  // en lugar de crear un duplicado.
  const savePain = async (): Promise<{ ok: boolean; updated: boolean; daysActive: number }> => {
    if (!d.pain) return { ok: true, updated: false, daysActive: 0 }

    const { data: activeInZone } = await supabase
      .from('pain_reports')
      .select('id, reported_on')
      .eq('zone_code', d.pain.zone)
      .is('resolved_on', null)
      .order('reported_on', { ascending: true })
      .limit(1)

    const existingPain = activeInZone?.[0]

    if (existingPain) {
      const { error } = await supabase
        .from('pain_reports')
        .update({ pain_type: d.pain.type, intensity: d.pain.intensity })
        .eq('id', existingPain.id)

      return {
        ok: !error,
        updated: true,
        daysActive: Math.max(0, daysBetween(existingPain.reported_on, eventDate)),
      }
    }

    const { error } = await supabase.from('pain_reports').insert({
      session_id: sessionId,
      zone_code: d.pain.zone,
      pain_type: d.pain.type,
      intensity: d.pain.intensity,
      reported_on: eventDate,
    })
    return { ok: !error, updated: false, daysActive: 0 }
  }

  const [effortsOk, setsOk, pain] = await Promise.all([saveEfforts(), saveSets(), savePain()])

  revalidatePath('/calendario')
  revalidatePath('/')
  revalidatePath('/progreso')
  revalidatePath('/molestias')

  // La sesion ya esta guardada; si algo secundario fallo, se avisa que falto
  const missing: string[] = []
  if (!effortsOk) missing.push('las repeticiones')
  if (!setsOk) missing.push('las series')
  if (!pain.ok) missing.push('la molestia')
  if (missing.length > 0) {
    return fail(`La sesión se guardó, pero no se pudo guardar: ${missing.join(', ')}.`)
  }

  let message = 'Sesión registrada'
  if (d.gymDay) message += ` (${d.gymDay})`
  if (d.efforts.length > 0) {
    message += ` con ${d.efforts.length} ${d.efforts.length === 1 ? 'repetición' : 'repeticiones'}`
  }
  if (d.gymExercises.length > 0) {
    message += ` con ${d.gymExercises.length} ${d.gymExercises.length === 1 ? 'ejercicio' : 'ejercicios'}`
  }
  message += '.'
  if (pain.updated) {
    message += ' Esa molestia ya estaba activa: se actualizó en vez de crear otra.'
  }

  // Aviso: dolor agudo, intensidad alta, o una molestia que ya lleva una semana o mas
  const painWarning =
    !!d.pain &&
    (d.pain.type === 'agudo' || d.pain.intensity >= 6 || pain.daysActive >= 7)
  if (painWarning) {
    message +=
      ' Si la molestia es aguda o persiste, conviene que la evalúe un profesional antes de seguir con velocidad.'
  }

  return { ok: true, message }
}
