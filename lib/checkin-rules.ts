// Validacion del formulario del check-in, en funciones puras (sin base de datos).
//
// La usan DOS lugares: el telefono (antes de salir de la pantalla, para marcar un error con el
// formulario todavia lleno) y el servidor (que vuelve a validar todo). Es la misma funcion:
// no pueden quedar con reglas distintas.

export type CheckinData = {
  sleepHours: number
  quality: number
  energy: number
  soreness: number
  notes: string | null
}

export type ParsedCheckin = { ok: true; data: CheckinData } | { ok: false; error: string }

// Entero dentro de un rango; si no es valido, devuelve null
function intIn(value: FormDataEntryValue | null, min: number, max: number): number | null {
  const s = String(value ?? '').trim()
  if (!/^\d+$/.test(s)) return null
  const n = parseInt(s, 10)
  return n >= min && n <= max ? n : null
}

const bad = (error: string): ParsedCheckin => ({ ok: false, error })

export function parseCheckinForm(fd: FormData): ParsedCheckin {
  const sleepRaw = String(fd.get('sleep_hours') ?? '').trim().replace(',', '.')
  const sleepHours = sleepRaw === '' ? NaN : Number(sleepRaw)
  const quality = intIn(fd.get('sleep_quality'), 1, 5)
  const energy = intIn(fd.get('energy'), 1, 5)
  const soreness = intIn(fd.get('soreness'), 1, 5)
  const notes = String(fd.get('notes') ?? '').trim() || null

  if (!Number.isFinite(sleepHours) || sleepHours < 0 || sleepHours > 24) {
    return bad('Las horas de sueño tienen que estar entre 0 y 24.')
  }
  if (quality === null) return bad('Elegí cómo dormiste.')
  if (energy === null) return bad('Elegí tu nivel de energía.')
  if (soreness === null) return bad('Elegí cuánto dolor muscular tenés.')

  return {
    ok: true,
    data: { sleepHours: Math.round(sleepHours * 10) / 10, quality, energy, soreness, notes },
  }
}
