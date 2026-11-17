// Validacion del formulario "Termine", en funciones puras (sin base de datos).
//
// La usan DOS lugares:
//   - el telefono, ANTES de salir de la pantalla: asi un error se marca con el formulario
//     todavia lleno, y no se pierde lo que cargaste;
//   - el servidor, que vuelve a validar todo (nunca se confia en lo que llega).
// Como es la misma funcion, no pueden quedar con reglas distintas.

import { parseTimeToCs } from '@/lib/time'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PAIN_TYPES = ['tiron', 'agudo', 'carga_muscular', 'articular', 'otro']
const START_TYPES = ['tacos', 'parado', 'lanzado']
const MAX_EFFORTS = 40
const MAX_GYM_EXERCISES = 30
const MAX_GYM_SETS = 20

// Entero dentro de un rango; si no es valido, devuelve null
function intIn(value: FormDataEntryValue | null, min: number, max: number): number | null {
  const s = String(value ?? '').trim()
  if (!/^\d+$/.test(s)) return null
  const n = parseInt(s, 10)
  return n >= min && n <= max ? n : null
}

// Numero decimal ("1,5" o "1.5"); vacio -> null; invalido -> NaN
function decimalOrNull(value: FormDataEntryValue | null): number | null {
  const s = String(value ?? '').trim().replace(',', '.')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : NaN
}

export type Effort = {
  rep_number: number
  distance_m: number
  time_cs: number
  rest_s: number | null
  wind_ms: number | null
}

export type GymExerciseInput = {
  exerciseId: string | null
  newName: string | null
  sets: { reps: number; load_kg: number }[]
}

export type PainInput = { zone: string; type: string; intensity: number }

export type SessionData = {
  rpe: number
  feeling: number
  duration: number
  notes: string | null
  efforts: Effort[]
  startType: string | null
  surface: string | null
  gymDay: string | null
  gymExercises: GymExerciseInput[]
  pain: PainInput | null
}

export type ParsedSession = { ok: true; data: SessionData } | { ok: false; error: string }

type GymParsed = { day: string | null; exercises: GymExerciseInput[] } | { error: string }

// Valida el JSON que manda el editor de gimnasio. No se confia en nada.
function parseGymPayload(raw: string): GymParsed {
  if (!raw.trim()) return { day: null, exercises: [] }

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { error: 'Los datos del gimnasio no son válidos.' }
  }
  if (typeof data !== 'object' || data === null) {
    return { error: 'Los datos del gimnasio no son válidos.' }
  }

  const obj = data as Record<string, unknown>
  const day = typeof obj.day === 'string' ? obj.day.trim().slice(0, 40) : ''

  if (!Array.isArray(obj.exercises) || obj.exercises.length > MAX_GYM_EXERCISES) {
    return { error: `Se pueden cargar hasta ${MAX_GYM_EXERCISES} ejercicios por sesión.` }
  }

  const exercises: GymExerciseInput[] = []

  for (let i = 0; i < obj.exercises.length; i++) {
    const ex = obj.exercises[i] as Record<string, unknown> | null
    if (typeof ex !== 'object' || ex === null) {
      return { error: `Ejercicio ${i + 1}: datos inválidos.` }
    }

    const exerciseId =
      typeof ex.exercise_id === 'string' && UUID.test(ex.exercise_id) ? ex.exercise_id : null
    const newName = typeof ex.new_name === 'string' ? ex.new_name.trim().slice(0, 60) : ''

    if (!exerciseId && !newName) {
      return { error: `Ejercicio ${i + 1}: falta el nombre.` }
    }

    if (!Array.isArray(ex.sets) || ex.sets.length < 1 || ex.sets.length > MAX_GYM_SETS) {
      return { error: `Ejercicio ${i + 1}: cargá entre 1 y ${MAX_GYM_SETS} series.` }
    }

    const sets: { reps: number; load_kg: number }[] = []
    for (let j = 0; j < ex.sets.length; j++) {
      const s = ex.sets[j] as Record<string, unknown> | null
      const repsStr = typeof s?.reps === 'string' ? s.reps.trim() : ''
      const loadStr = typeof s?.load === 'string' ? s.load.trim().replace(',', '.') : ''

      if (!/^\d{1,3}$/.test(repsStr) || +repsStr < 1 || +repsStr > 200) {
        return {
          error: `Ejercicio ${i + 1}, serie ${j + 1}: las repeticiones deben ser de 1 a 200.`,
        }
      }

      // Kilos vacios = peso corporal = 0
      const load = loadStr === '' ? 0 : Number(loadStr)
      if (!Number.isFinite(load) || load < 0 || load > 1000) {
        return { error: `Ejercicio ${i + 1}, serie ${j + 1}: los kilos deben ser de 0 a 1000.` }
      }

      sets.push({ reps: parseInt(repsStr, 10), load_kg: Math.round(load * 100) / 100 })
    }

    exercises.push({ exerciseId, newName: exerciseId ? null : newName, sets })
  }

  return { day: day || null, exercises }
}

const bad = (error: string): ParsedSession => ({ ok: false, error })

// `eventKind` es el tipo del evento ('track', 'gym', ...): define que partes se leen.
export function parseSessionForm(fd: FormData, eventKind: string): ParsedSession {
  const rpe = intIn(fd.get('rpe'), 1, 10)
  const feeling = intIn(fd.get('feeling'), 1, 5)
  const duration = intIn(fd.get('duration_min'), 1, 600)
  const notes = String(fd.get('notes') ?? '').trim() || null

  if (rpe === null) return bad('Elegí el esfuerzo de la sesión (1 a 10).')
  if (feeling === null) return bad('Elegí cómo te sentiste.')
  if (duration === null) return bad('La duración tiene que ser de 1 a 600 minutos.')

  // ---- Repeticiones de pista ----
  const efforts: Effort[] = []
  let startType: string | null = null
  let surface: string | null = null

  if (eventKind === 'track') {
    const distances = fd.getAll('e_distance').map(String)
    const times = fd.getAll('e_time').map(String)
    const rests = fd.getAll('e_rest')
    const winds = fd.getAll('e_wind')

    const rawStart = String(fd.get('start_type') ?? '')
    startType = START_TYPES.includes(rawStart) ? rawStart : null
    surface = String(fd.get('surface') ?? '').trim() || null

    for (let i = 0; i < times.length && i < MAX_EFFORTS; i++) {
      // Una fila sin tiempo se ignora
      if (!times[i].trim()) continue

      const distance = intIn(distances[i] ?? '', 10, 10000)
      const timeCs = parseTimeToCs(times[i])
      const restMin = decimalOrNull(rests[i] ?? null)
      const wind = decimalOrNull(winds[i] ?? null)

      if (distance === null) {
        return bad(`Fila ${i + 1}: la distancia tiene que estar entre 10 y 10000 m.`)
      }
      if (timeCs === null) {
        return bad(`Fila ${i + 1}: el tiempo no es válido (ej: 10.85 o 1:02.30).`)
      }
      if (restMin !== null && (Number.isNaN(restMin) || restMin < 0 || restMin > 120)) {
        return bad(`Fila ${i + 1}: el descanso no es válido.`)
      }
      if (wind !== null && (Number.isNaN(wind) || wind < -10 || wind > 10)) {
        return bad(`Fila ${i + 1}: el viento tiene que estar entre -10 y 10 m/s.`)
      }

      efforts.push({
        rep_number: efforts.length + 1,
        distance_m: distance,
        time_cs: timeCs,
        rest_s: restMin === null ? null : Math.round(restMin * 60),
        wind_ms: wind === null ? null : Math.round(wind * 10) / 10,
      })
    }
  }

  // ---- Gimnasio ----
  let gymDay: string | null = null
  let gymExercises: GymExerciseInput[] = []

  if (eventKind === 'gym') {
    const parsed = parseGymPayload(String(fd.get('gym_payload') ?? ''))
    if ('error' in parsed) return bad(parsed.error)
    gymDay = parsed.day
    gymExercises = parsed.exercises
  }

  // ---- Molestia (opcional): solo si se eligio una zona ----
  let pain: PainInput | null = null
  const zone = String(fd.get('pain_zone') ?? '')

  if (zone) {
    const type = String(fd.get('pain_type') ?? '')
    const intensity = intIn(fd.get('pain_intensity'), 0, 10)

    if (!PAIN_TYPES.includes(type) || intensity === null) {
      return bad('Revisá el tipo y la intensidad de la molestia.')
    }
    pain = { zone, type, intensity }
  }

  return {
    ok: true,
    data: {
      rpe,
      feeling,
      duration,
      notes,
      efforts,
      startType,
      surface,
      gymDay,
      gymExercises,
      pain,
    },
  }
}
