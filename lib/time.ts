// Los tiempos se guardan como enteros en centesimas de segundo (10,85 s = 1085).

// Acepta "10.85", "10,85", "10.8", "22" o "1:02.30". Devuelve centesimas o null.
export function parseTimeToCs(input: string): number | null {
  const s = input.trim().replace(',', '.')
  const m = /^(?:(\d{1,2}):)?(\d{1,3})(?:\.(\d{1,3}))?$/.exec(s)
  if (!m) return null

  const minutes = m[1] ? parseInt(m[1], 10) : 0
  const seconds = parseInt(m[2], 10)
  if (m[1] && seconds >= 60) return null

  // Fraccion: se toman las dos primeras cifras ("10.8" -> 80 centesimas)
  const cs = m[3] ? parseInt((m[3] + '00').slice(0, 2), 10) : 0

  const total = (minutes * 60 + seconds) * 100 + cs
  return total > 0 && total <= 1080000 ? total : null // maximo 3 horas
}

// 1085 -> "10.85" ; 6230 -> "1:02.30" ; 462300 -> "1:17:03.00"
export function formatCs(cs: number): string {
  const hours = Math.floor(cs / 360000)
  const afterHours = cs % 360000
  const minutes = Math.floor(afterHours / 6000)
  const afterMinutes = afterHours % 6000
  const seconds = Math.floor(afterMinutes / 100)
  const hundredths = String(afterMinutes % 100).padStart(2, '0')
  const pad = (n: number) => String(n).padStart(2, '0')

  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}.${hundredths}`
  return minutes > 0 ? `${minutes}:${pad(seconds)}.${hundredths}` : `${seconds}.${hundredths}`
}

// Como formatCs, pero en tiempos de una hora o mas no muestra ".00" (un maraton no se mide en
// centesimas): 462300 -> "1:17:03"
export function formatDuration(cs: number): string {
  const text = formatCs(cs)
  return cs >= 360000 && text.endsWith('.00') ? text.slice(0, -3) : text
}

// Tiempos de competencia, de segundos a horas. Acepta "10.85", "1:52.40", "2:15:30" o "2:15:30.5".
// Devuelve centesimas de segundo, o null si no es valido (maximo 24 horas).
export function parseDurationToCs(input: string): number | null {
  const s = input.trim().replace(',', '.')
  let hours = 0
  let minutes = 0
  let seconds = 0
  let fraction = ''

  let m = /^(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(s)
  if (m) {
    hours = parseInt(m[1], 10)
    minutes = parseInt(m[2], 10)
    seconds = parseInt(m[3], 10)
    fraction = m[4] ?? ''
    if (minutes >= 60 || seconds >= 60) return null
  } else if ((m = /^(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?$/.exec(s))) {
    minutes = parseInt(m[1], 10)
    seconds = parseInt(m[2], 10)
    fraction = m[3] ?? ''
    if (seconds >= 60) return null
  } else if ((m = /^(\d{1,5})(?:\.(\d{1,3}))?$/.exec(s))) {
    seconds = parseInt(m[1], 10)
    fraction = m[2] ?? ''
  } else {
    return null
  }

  const cs = fraction ? parseInt((fraction + '00').slice(0, 2), 10) : 0
  const total = ((hours * 60 + minutes) * 60 + seconds) * 100 + cs
  return total > 0 && total <= 8640000 ? total : null
}
