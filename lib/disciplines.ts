// Catalogo de disciplinas del atletismo y lectura/formato de marcas.
//
// Una "marca" es el resultado de una prueba y, segun la disciplina, es:
//   - un TIEMPO  (carreras, vallas, postas, ruta, marcha), guardado en centesimas de segundo;
//   - una DISTANCIA (saltos y lanzamientos), guardada en centimetros;
//   - PUNTOS (combinadas: decatlon, heptatlon, pentatlon).
//
// Agregar una prueba nueva es sumar una linea a DISCIPLINES. Todas las pantallas leen de aca.
// Es codigo puro: lo usan tanto el telefono como el servidor.

import { formatDuration, parseDurationToCs } from '@/lib/time'

export type MarkType = 'time' | 'distance' | 'points'

export type Discipline = {
  code: string
  label: string
  group: string
  type: MarkType
  hint: string // ejemplo de marca, para mostrar de ayuda en el campo
  wind?: boolean // se mide el viento
  events?: string[] // combinadas: codigos de las pruebas, en orden
  custom?: boolean // "otra prueba": el nombre lo escribe la persona
}

export const DISCIPLINE_GROUPS = [
  'Velocidad',
  'Vallas',
  'Mediofondo',
  'Fondo',
  'Postas',
  'Ruta y marcha',
  'Saltos',
  'Lanzamientos',
  'Combinadas',
  'Otras',
] as const

// Viento maximo a favor para que una marca sea homologable
export const LEGAL_WIND = 2.0

export const DISCIPLINES: Discipline[] = [
  // Velocidad
  { code: '60m', label: '60 m', group: 'Velocidad', type: 'time', hint: '6.85' },
  { code: '100m', label: '100 m', group: 'Velocidad', type: 'time', hint: '10.85', wind: true },
  { code: '200m', label: '200 m', group: 'Velocidad', type: 'time', hint: '21.90', wind: true },
  { code: '400m', label: '400 m', group: 'Velocidad', type: 'time', hint: '48.50' },
  // Vallas
  { code: '60mv', label: '60 m vallas', group: 'Vallas', type: 'time', hint: '7.95' },
  { code: '100mv', label: '100 m vallas', group: 'Vallas', type: 'time', hint: '13.20', wind: true },
  { code: '110mv', label: '110 m vallas', group: 'Vallas', type: 'time', hint: '13.90', wind: true },
  { code: '400mv', label: '400 m vallas', group: 'Vallas', type: 'time', hint: '52.40' },
  // Mediofondo
  { code: '800m', label: '800 m', group: 'Mediofondo', type: 'time', hint: '1:52.40' },
  { code: '1000m', label: '1000 m', group: 'Mediofondo', type: 'time', hint: '2:30.10' },
  { code: '1500m', label: '1500 m', group: 'Mediofondo', type: 'time', hint: '3:45.20' },
  { code: 'milla', label: 'Milla', group: 'Mediofondo', type: 'time', hint: '4:05.30' },
  { code: '3000m', label: '3000 m', group: 'Mediofondo', type: 'time', hint: '8:30.50' },
  // Fondo
  { code: '5000m', label: '5000 m', group: 'Fondo', type: 'time', hint: '14:30.20' },
  { code: '10000m', label: '10 000 m', group: 'Fondo', type: 'time', hint: '30:15.00' },
  { code: '3000mo', label: '3000 m obstáculos', group: 'Fondo', type: 'time', hint: '9:10.30' },
  // Postas
  { code: '4x100', label: 'Posta 4x100 m', group: 'Postas', type: 'time', hint: '41.50' },
  { code: '4x400', label: 'Posta 4x400 m', group: 'Postas', type: 'time', hint: '3:10.20' },
  // Ruta y marcha
  { code: 'ruta_10k', label: '10 km ruta', group: 'Ruta y marcha', type: 'time', hint: '31:20' },
  { code: 'media_maraton', label: 'Media maratón', group: 'Ruta y marcha', type: 'time', hint: '1:05:30' },
  { code: 'maraton', label: 'Maratón', group: 'Ruta y marcha', type: 'time', hint: '2:15:30' },
  { code: 'marcha_20k', label: 'Marcha 20 km', group: 'Ruta y marcha', type: 'time', hint: '1:25:00' },
  // Saltos
  { code: 'salto_largo', label: 'Salto en largo', group: 'Saltos', type: 'distance', hint: '7.85', wind: true },
  { code: 'triple', label: 'Triple salto', group: 'Saltos', type: 'distance', hint: '16.20', wind: true },
  { code: 'salto_alto', label: 'Salto en alto', group: 'Saltos', type: 'distance', hint: '2.20' },
  { code: 'garrocha', label: 'Salto con garrocha', group: 'Saltos', type: 'distance', hint: '5.30' },
  // Lanzamientos
  { code: 'bala', label: 'Lanzamiento de bala', group: 'Lanzamientos', type: 'distance', hint: '18.45' },
  { code: 'disco', label: 'Lanzamiento de disco', group: 'Lanzamientos', type: 'distance', hint: '58.30' },
  { code: 'jabalina', label: 'Lanzamiento de jabalina', group: 'Lanzamientos', type: 'distance', hint: '72.10' },
  { code: 'martillo', label: 'Lanzamiento de martillo', group: 'Lanzamientos', type: 'distance', hint: '65.40' },
  // Combinadas (las pruebas, en el orden en que se compiten)
  {
    code: 'decatlon',
    label: 'Decatlón',
    group: 'Combinadas',
    type: 'points',
    hint: '8000',
    events: ['100m', 'salto_largo', 'bala', 'salto_alto', '400m', '110mv', 'disco', 'garrocha', 'jabalina', '1500m'],
  },
  {
    code: 'heptatlon',
    label: 'Heptatlón (aire libre)',
    group: 'Combinadas',
    type: 'points',
    hint: '6000',
    events: ['100mv', 'salto_alto', 'bala', '200m', 'salto_largo', 'jabalina', '800m'],
  },
  {
    code: 'heptatlon_cub',
    label: 'Heptatlón (cubierta)',
    group: 'Combinadas',
    type: 'points',
    hint: '5500',
    events: ['60m', 'salto_largo', 'bala', 'salto_alto', '60mv', 'garrocha', '1000m'],
  },
  {
    code: 'pentatlon_cub',
    label: 'Pentatlón (cubierta)',
    group: 'Combinadas',
    type: 'points',
    hint: '4500',
    events: ['60mv', 'salto_alto', 'bala', 'salto_largo', '800m'],
  },
  // Otras: el nombre lo escribe la persona
  { code: 'otra_tiempo', label: 'Otra prueba (tiempo)', group: 'Otras', type: 'time', hint: '12.50', custom: true },
  { code: 'otra_distancia', label: 'Otra prueba (distancia)', group: 'Otras', type: 'distance', hint: '10.25', custom: true },
]

const BY_CODE = new Map(DISCIPLINES.map((d) => [d.code, d]))

export function getDiscipline(code: string): Discipline | undefined {
  return BY_CODE.get(code)
}

export function isKnownDiscipline(code: string): boolean {
  return BY_CODE.has(code)
}

// Nombre para mostrar. En "otra prueba" se usa el nombre que escribio la persona.
export function disciplineLabel(code: string, customLabel?: string | null): string {
  const d = BY_CODE.get(code)
  if (d?.custom && customLabel) return customLabel
  return d?.label ?? code
}

export function markTypeOf(code: string): MarkType {
  return BY_CODE.get(code)?.type ?? 'time'
}

export function usesWind(code: string): boolean {
  return BY_CODE.get(code)?.wind === true
}

export function isCombined(code: string): boolean {
  return !!BY_CODE.get(code)?.events
}

export function isCustom(code: string): boolean {
  return BY_CODE.get(code)?.custom === true
}

// Las pruebas de una combinada, resueltas y en orden
export function combinedEvents(code: string): Discipline[] {
  const events = BY_CODE.get(code)?.events ?? []
  return events.map((c) => BY_CODE.get(c)).filter((d): d is Discipline => !!d)
}

// ¿Es "a" mejor que "b"? Los tiempos mejoran bajando; las distancias y los puntos, subiendo.
export function isBetterMark(type: MarkType, a: number, b: number): boolean {
  return type === 'time' ? a < b : a > b
}

// Una marca con viento a favor mayor a 2,0 m/s no es homologable
export function isLegalWind(wind: number | null): boolean {
  return wind === null || wind <= LEGAL_WIND
}

// ---------------------------------------------------------------------
// Lectura de marcas escritas por la persona
// ---------------------------------------------------------------------

// "7.85" o "7,85" (metros) -> 785 (centimetros). Entre 1 cm y 120 m.
export function parseDistanceCm(input: string): number | null {
  const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(input.trim())
  if (!m) return null
  const cm = parseInt(m[1], 10) * 100 + (m[2] ? parseInt((m[2] + '0').slice(0, 2), 10) : 0)
  return cm > 0 && cm <= 12000 ? cm : null
}

// Puntos totales de una combinada: entero de 1 a 15000
export function parsePoints(input: string): number | null {
  const s = input.trim()
  if (!/^\d{1,5}$/.test(s)) return null
  const n = parseInt(s, 10)
  return n >= 1 && n <= 15000 ? n : null
}

// Puntos de UNA prueba dentro de una combinada: entero de 0 a 2000
export function parseEventPoints(input: string): number | null {
  const s = input.trim()
  if (!/^\d{1,4}$/.test(s)) return null
  const n = parseInt(s, 10)
  return n <= 2000 ? n : null
}

export function parseMark(type: MarkType, input: string): number | null {
  if (type === 'time') return parseDurationToCs(input)
  if (type === 'distance') return parseDistanceCm(input)
  return parsePoints(input)
}

// ---------------------------------------------------------------------
// Formato de marcas para mostrar
// ---------------------------------------------------------------------

// Sin unidad: sirve para rellenar un campo. 1085 -> "10.85" ; 785 -> "7.85" ; 8012 -> "8012"
export function formatMark(type: MarkType, value: number): string {
  if (type === 'time') return formatDuration(value)
  if (type === 'distance') return (value / 100).toFixed(2)
  return String(value)
}

// Con unidad: "10.85 s" ; "7.85 m" ; "8012 pts". En tiempos de una hora o mas no se agrega "s".
export function formatMarkWithUnit(type: MarkType, value: number): string {
  const text = formatMark(type, value)
  if (type === 'time') return value >= 360000 ? text : `${text} s`
  return type === 'distance' ? `${text} m` : `${text} pts`
}

// Etiqueta del campo segun lo que se mide
export function markFieldLabel(type: MarkType): string {
  if (type === 'time') return 'Tiempo'
  if (type === 'distance') return 'Marca (m)'
  return 'Puntos'
}

// Diferencia contra el objetivo, en palabras. null si no hay objetivo.
export function compareToGoal(type: MarkType, result: number, goal: number | null): string | null {
  if (goal === null) return null
  const diff = result - goal
  if (diff === 0) return 'Igualaste tu objetivo'

  const better = type === 'time' ? diff < 0 : diff > 0
  const size = Math.abs(diff)

  if (type === 'time') {
    return `${formatDuration(size)}${size >= 360000 ? '' : ' s'} ${better ? 'mejor que' : 'por encima del'} objetivo`
  }
  if (type === 'distance') {
    return `${(size / 100).toFixed(2)} m ${better ? 'más que' : 'menos que'} el objetivo`
  }
  return `${size} pts ${better ? 'más que' : 'menos que'} el objetivo`
}

// Patron de lo que se puede escribir en un campo (el navegador lo usa para avisar antes de enviar)
export function markPattern(type: MarkType): string {
  if (type === 'time') return '(\\d{1,2}:\\d{2}:\\d{2}|\\d{1,3}:\\d{2}|\\d{1,5})([.,]\\d{1,3})?'
  if (type === 'distance') return '\\d{1,3}([.,]\\d{1,2})?'
  return '\\d{1,5}'
}
