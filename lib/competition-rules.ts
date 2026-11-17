// Validacion de los formularios de competencias, en funciones puras (sin base de datos).
// Las usa el servidor; estan separadas para poder probarlas con casos concretos.

import { isValidISO } from '@/lib/dates'
import {
  combinedEvents,
  isCombined,
  isCustom,
  isKnownDiscipline,
  markTypeOf,
  parseEventPoints,
  parseMark,
  parsePoints,
  usesWind,
  type MarkType,
} from '@/lib/disciplines'

const IMPORTANCES = ['A', 'B', 'C']

const GOAL_ERRORS: Record<MarkType, string> = {
  time: 'El tiempo objetivo no es válido (ej: 10.85, 1:52.40 o 2:15:30).',
  distance: 'La marca objetivo no es válida (ej: 7.85, en metros).',
  points: 'Los puntos objetivo no son válidos (ej: 8000).',
}

const MARK_ERRORS: Record<MarkType, string> = {
  time: 'El tiempo no es válido (ej: 10.85, 1:52.40 o 2:15:30).',
  distance: 'La marca no es válida (ej: 7.85, en metros).',
  points: 'Los puntos no son válidos (ej: 8000).',
}

// Numero decimal ("1,5" o "1.5"); vacio -> null; invalido -> NaN
function decimalOrNull(value: FormDataEntryValue | null): number | null {
  const s = String(value ?? '').trim().replace(',', '.')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : NaN
}

// Viento en m/s: vacio -> ok (null); fuera de rango o invalido -> undefined (error)
function readWind(value: FormDataEntryValue | null): number | null | undefined {
  const w = decimalOrNull(value)
  if (w === null) return null
  if (Number.isNaN(w) || w < -10 || w > 10) return undefined
  return Math.round(w * 10) / 10
}

// ---------------------------------------------------------------------
// Crear una competencia
// ---------------------------------------------------------------------

export type CompetitionInput = {
  name: string
  date: string
  discipline: string
  label: string | null // nombre propio, solo en "otra prueba"
  importance: string
  goal: number | null // en la unidad de la disciplina (centesimas, centimetros o puntos)
  notes: string | null
}

export type ParsedCompetition =
  | { ok: true; data: CompetitionInput }
  | { ok: false; error: string }

const badCreate = (error: string): ParsedCompetition => ({ ok: false, error })

export function parseCompetitionCreate(fd: FormData): ParsedCompetition {
  const name = String(fd.get('name') ?? '').trim().slice(0, 80)
  const date = String(fd.get('date') ?? '')
  const discipline = String(fd.get('discipline') ?? '')
  const labelRaw = String(fd.get('discipline_label') ?? '').trim().slice(0, 60)
  const importance = String(fd.get('importance') ?? '')
  const goalRaw = String(fd.get('goal') ?? '').trim()
  const notes = String(fd.get('notes') ?? '').trim() || null

  if (!name) return badCreate('Poné el nombre de la competencia.')
  if (!isValidISO(date)) return badCreate('La fecha no es válida.')
  if (!isKnownDiscipline(discipline)) return badCreate('Elegí la prueba.')
  if (!IMPORTANCES.includes(importance)) return badCreate('Elegí la importancia.')

  let label: string | null = null
  if (isCustom(discipline)) {
    if (!labelRaw) return badCreate('Escribí el nombre de la prueba.')
    label = labelRaw
  }

  const type = markTypeOf(discipline)
  let goal: number | null = null
  if (goalRaw) {
    goal = parseMark(type, goalRaw)
    if (goal === null) return badCreate(GOAL_ERRORS[type])
  }

  return { ok: true, data: { name, date, discipline, label, importance, goal, notes } }
}

// ---------------------------------------------------------------------
// Cargar el resultado
// ---------------------------------------------------------------------

export type ResultEventRow = {
  event_order: number
  discipline: string
  result_value: number | null
  wind_ms: number | null
  points: number | null
}

export type CompetitionResult = {
  total: number | null // tiempo, distancia o puntos totales
  wind: number | null // viento de la prueba (no aplica a las combinadas)
  events: ResultEventRow[] // solo combinadas
}

export type ParsedResult = { ok: true; data: CompetitionResult } | { ok: false; error: string }

const badResult = (error: string): ParsedResult => ({ ok: false, error })

export function parseCompetitionResult(fd: FormData, discipline: string): ParsedResult {
  const type = markTypeOf(discipline)

  // ---- Una sola marca: tiempo o distancia ----
  if (!isCombined(discipline)) {
    const mark = parseMark(type, String(fd.get('result') ?? ''))
    if (mark === null) return badResult(MARK_ERRORS[type])

    let wind: number | null = null
    if (usesWind(discipline)) {
      const w = readWind(fd.get('wind'))
      if (w === undefined) return badResult('El viento tiene que estar entre -10 y 10 m/s.')
      wind = w
    }
    return { ok: true, data: { total: mark, wind, events: [] } }
  }

  // ---- Combinada: el resultado de cada prueba y los puntos ----
  const events = combinedEvents(discipline)
  const rows: ResultEventRow[] = []

  for (let i = 0; i < events.length; i++) {
    const ev = events[i]
    const markText = String(fd.get(`ev_mark_${i}`) ?? '').trim()
    const pointsText = String(fd.get(`ev_points_${i}`) ?? '').trim()

    // Una prueba sin marca ni puntos se ignora
    if (!markText && !pointsText) continue

    let mark: number | null = null
    if (markText) {
      mark = parseMark(ev.type, markText)
      if (mark === null) return badResult(`${ev.label}: ${MARK_ERRORS[ev.type]}`)
    }

    let points: number | null = null
    if (pointsText) {
      points = parseEventPoints(pointsText)
      if (points === null) return badResult(`${ev.label}: los puntos tienen que ser de 0 a 2000.`)
    }

    let wind: number | null = null
    if (ev.wind) {
      const w = readWind(fd.get(`ev_wind_${i}`))
      if (w === undefined) {
        return badResult(`${ev.label}: el viento tiene que estar entre -10 y 10 m/s.`)
      }
      wind = w
    }

    rows.push({ event_order: i + 1, discipline: ev.code, result_value: mark, wind_ms: wind, points })
  }

  // Puntos totales: los que escribio la persona; si no, la suma, cuando estan los de todas las pruebas
  const totalText = String(fd.get('result') ?? '').trim()
  let total: number | null = null

  if (totalText) {
    total = parsePoints(totalText)
    if (total === null) return badResult('Los puntos totales no son válidos (ej: 8000).')
  } else if (rows.length === events.length && rows.every((r) => r.points !== null)) {
    const sum = rows.reduce((acc, r) => acc + (r.points as number), 0)
    total = sum > 0 ? sum : null
  }

  if (total === null && rows.length === 0) {
    return badResult('Cargá los puntos totales o el resultado de alguna prueba.')
  }

  return { ok: true, data: { total, wind: null, events: rows } }
}
