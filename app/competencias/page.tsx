import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { daysBetween, dayLabel, todayISO } from '@/lib/dates'
import { countdown, phaseFor } from '@/lib/season'
import {
  combinedEvents,
  compareToGoal,
  disciplineLabel,
  formatMark,
  formatMarkWithUnit,
  getDiscipline,
  isBetterMark,
  isCombined,
  isCustom,
  isLegalWind,
  markFieldLabel,
  markPattern,
  markTypeOf,
  usesWind,
} from '@/lib/disciplines'
import { deleteCompetition, saveResult } from './actions'
import NewCompetitionForm from './NewCompetitionForm'

type Search = Promise<{ error?: string; message?: string }>

type EventRow = {
  event_order: number
  discipline: string
  result_value: number | null
  wind_ms: number | string | null
  points: number | null
}

type Comp = {
  id: string
  event_date: string
  name: string
  discipline: string
  discipline_label: string | null
  importance: string
  goal_value: number | null
  result_value: number | null
  wind_ms: number | string | null
  notes: string | null
  competition_events: EventRow[] | null
}

const IMPORTANCE_BADGE: Record<string, string> = {
  A: 'bg-amber-900 text-amber-200',
  B: 'bg-sky-900 text-sky-200',
  C: 'bg-neutral-700 text-neutral-200',
}

const inputClass =
  'w-full rounded-lg border border-neutral-700 bg-neutral-800 p-3 text-neutral-100'

function windText(w: number | string | null): string | null {
  if (w === null) return null
  const n = Number(w)
  return `${n > 0 ? '+' : ''}${n} m/s`
}

function dateText(iso: string, today: string): string {
  const year = iso.slice(0, 4)
  return year === today.slice(0, 4) ? dayLabel(iso) : `${dayLabel(iso)} ${year}`
}

// Una competencia tiene resultado si hay una marca total o si se cargo alguna prueba
function hasResult(c: Comp): boolean {
  return c.result_value !== null || (c.competition_events?.length ?? 0) > 0
}

// Campos para cargar o corregir el resultado. Cambian segun lo que se mide:
//  - una prueba de tiempo o distancia: una marca (y el viento, si la prueba lo mide);
//  - una combinada: los puntos totales y el resultado de cada prueba.
function ResultFields({ comp }: { comp: Comp }) {
  const type = markTypeOf(comp.discipline)
  const discipline = getDiscipline(comp.discipline)

  if (!isCombined(comp.discipline)) {
    return (
      <div className={usesWind(comp.discipline) ? 'grid grid-cols-2 gap-3' : 'grid gap-3'}>
        <label className="space-y-1 text-xs text-neutral-400">
          <span>{markFieldLabel(type)}</span>
          <input
            name="result"
            required
            inputMode={type === 'time' ? 'decimal' : 'decimal'}
            placeholder={discipline?.hint}
            pattern={markPattern(type)}
            title={`Ej: ${discipline?.hint ?? ''}`}
            defaultValue={comp.result_value !== null ? formatMark(type, comp.result_value) : ''}
            className={inputClass}
          />
        </label>

        {usesWind(comp.discipline) && (
          <label className="space-y-1 text-xs text-neutral-400">
            <span>Viento (m/s)</span>
            <input
              type="number"
              name="wind"
              inputMode="decimal"
              step="0.1"
              min="-10"
              max="10"
              placeholder="+1.2"
              defaultValue={comp.wind_ms !== null ? Number(comp.wind_ms) : ''}
              className={inputClass}
            />
          </label>
        )}
      </div>
    )
  }

  // ---- Combinada ----
  const events = combinedEvents(comp.discipline)
  const byOrder = new Map((comp.competition_events ?? []).map((e) => [e.event_order, e]))

  return (
    <div className="space-y-3">
      <label className="block space-y-1 text-xs text-neutral-400">
        <span>Puntos totales</span>
        <input
          name="result"
          inputMode="numeric"
          placeholder={discipline?.hint}
          pattern={markPattern('points')}
          title={`Ej: ${discipline?.hint ?? ''}`}
          defaultValue={comp.result_value !== null ? String(comp.result_value) : ''}
          className={inputClass}
        />
        <span className="block text-neutral-500">
          Si lo dejás vacío y cargás los puntos de todas las pruebas, se suma solo. Los puntos
          figuran en la planilla oficial.
        </span>
      </label>

      <p className="text-sm font-medium">Resultado de cada prueba (opcional)</p>

      {events.map((ev, i) => {
        const row = byOrder.get(i + 1)
        return (
          <div key={ev.code} className="space-y-2 rounded-xl bg-neutral-950 p-3">
            <p className="text-sm font-medium">
              {i + 1}. {ev.label}
            </p>
            <div className={ev.wind ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2'}>
              <label className="space-y-1 text-xs text-neutral-400">
                <span>{markFieldLabel(ev.type)}</span>
                <input
                  name={`ev_mark_${i}`}
                  inputMode="decimal"
                  placeholder={ev.hint}
                  pattern={markPattern(ev.type)}
                  title={`Ej: ${ev.hint}`}
                  defaultValue={
                    row?.result_value != null ? formatMark(ev.type, row.result_value) : ''
                  }
                  className={`${inputClass} min-w-0`}
                />
              </label>

              {ev.wind && (
                <label className="space-y-1 text-xs text-neutral-400">
                  <span>Viento</span>
                  <input
                    type="number"
                    name={`ev_wind_${i}`}
                    inputMode="decimal"
                    step="0.1"
                    min="-10"
                    max="10"
                    defaultValue={row?.wind_ms != null ? Number(row.wind_ms) : ''}
                    className={`${inputClass} min-w-0`}
                  />
                </label>
              )}

              <label className="space-y-1 text-xs text-neutral-400">
                <span>Puntos</span>
                <input
                  name={`ev_points_${i}`}
                  inputMode="numeric"
                  placeholder="0 a 2000"
                  pattern="\d{1,4}"
                  defaultValue={row?.points != null ? String(row.points) : ''}
                  className={`${inputClass} min-w-0`}
                />
              </label>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// Desglose de una combinada ya cargada
function EventBreakdown({ comp }: { comp: Comp }) {
  const rows = [...(comp.competition_events ?? [])].sort((a, b) => a.event_order - b.event_order)
  if (rows.length === 0) return null

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-neutral-400">Ver el resultado de cada prueba</summary>
      <ul className="mt-2 space-y-1">
        {rows.map((r) => {
          const type = markTypeOf(r.discipline)
          const wind = windText(r.wind_ms)
          return (
            <li key={r.event_order} className="flex justify-between gap-3">
              <span className="text-neutral-300">
                {r.event_order}. {disciplineLabel(r.discipline)}
              </span>
              <span className="shrink-0 text-right text-neutral-400">
                {r.result_value !== null ? formatMarkWithUnit(type, r.result_value) : 'sin marca'}
                {wind && ` (${wind})`}
                {r.points !== null && `, ${r.points} pts`}
              </span>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

// Todo lo que lee sesion o datos va dentro de Suspense, y empieza con connection()
async function CompetenciasContent({ searchParams }: { searchParams: Search }) {
  await connection()

  const { error, message } = await searchParams
  const today = todayISO()
  const supabase = await createClient()

  const { data, error: dbError } = await supabase
    .from('competitions')
    .select(
      'id, event_date, name, discipline, discipline_label, importance, goal_value, result_value, wind_ms, notes, competition_events(event_order, discipline, result_value, wind_ms, points)'
    )
    .order('event_date', { ascending: true })
    .limit(500)

  const all = (data ?? []) as Comp[]

  const upcoming = all.filter((c) => c.event_date > today)
  const pending = all.filter((c) => c.event_date <= today && !hasResult(c))
  const past = all
    .filter((c) => c.event_date <= today && hasResult(c))
    .sort((a, b) => b.event_date.localeCompare(a.event_date))

  // Competencia principal: la proxima de importancia A; si no hay, la proxima a secas
  const mainTarget = upcoming.find((c) => c.importance === 'A') ?? upcoming[0] ?? null
  const mainDays = mainTarget ? daysBetween(today, mainTarget.event_date) : 0
  const phase = mainTarget ? phaseFor(mainDays) : null

  // Mejor marca por prueba. Los tiempos mejoran bajando; las distancias y los puntos, subiendo.
  // Con viento a favor mayor a 2,0 m/s la marca no es homologable y no cuenta.
  // "Otra prueba" no se compara: cada una puede ser una cosa distinta.
  const bestByDiscipline = new Map<string, number>()
  for (const c of all) {
    if (c.result_value === null || isCustom(c.discipline)) continue
    const wind = c.wind_ms === null ? null : Number(c.wind_ms)
    if (usesWind(c.discipline) && !isLegalWind(wind)) continue

    const best = bestByDiscipline.get(c.discipline)
    if (best === undefined || isBetterMark(markTypeOf(c.discipline), c.result_value, best)) {
      bestByDiscipline.set(c.discipline, c.result_value)
    }
  }

  // La prueba que se uso por ultima vez es la que se propone al agregar otra competencia
  const lastDiscipline = all.length > 0 ? all[all.length - 1].discipline : '100m'

  return (
    <div className="space-y-5">
      {error && <p className="rounded-lg bg-red-950 p-3 text-sm text-red-300">{error}</p>}
      {message && (
        <p className="rounded-lg bg-emerald-950 p-3 text-sm text-emerald-300">{message}</p>
      )}
      {dbError && (
        <p className="rounded-lg bg-red-950 p-3 text-sm text-red-300">
          Error al cargar las competencias: {dbError.message}
        </p>
      )}

      {/* Fase de la temporada */}
      {mainTarget && phase ? (
        <section className="space-y-2 rounded-xl bg-neutral-900 p-4 ring-1 ring-brand">
          <p className="text-sm text-neutral-400">
            {mainTarget.importance === 'A' ? 'Objetivo principal' : 'Próxima competencia'}
          </p>
          <p className="text-lg font-semibold">{mainTarget.name}</p>
          <p className="text-sm text-neutral-300">
            {disciplineLabel(mainTarget.discipline, mainTarget.discipline_label)}
            {mainTarget.goal_value !== null &&
              `, objetivo ${formatMarkWithUnit(markTypeOf(mainTarget.discipline), mainTarget.goal_value)}`}
          </p>
          <p className="text-sm capitalize text-neutral-300">
            {dateText(mainTarget.event_date, today)}, {countdown(mainDays)}
          </p>
          <div className="rounded-lg bg-neutral-950 p-3">
            <p className="text-sm font-medium text-brand-fg">Fase orientativa: {phase.name}</p>
            <p className="text-sm text-neutral-400">{phase.hint}</p>
          </div>
          <p className="text-xs text-neutral-500">
            Es una referencia general según los días que faltan. El plan concreto depende de tu
            entrenador y de cómo vengas.
          </p>
        </section>
      ) : (
        <p className="rounded-xl bg-neutral-900 p-4 text-sm text-neutral-400">
          No tenés competencias próximas cargadas. Al agregar una, la app cuenta los días que
          faltan y te dice en qué fase de la temporada estás.
        </p>
      )}

      {/* Resultados pendientes */}
      {pending.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-medium">Cargá el resultado ({pending.length})</h2>
          {pending.map((c) => (
            <article key={c.id} className="space-y-3 rounded-xl bg-neutral-900 p-4">
              <div>
                <p className="font-medium">{c.name}</p>
                <p className="text-sm capitalize text-neutral-400">
                  {dateText(c.event_date, today)}, {disciplineLabel(c.discipline, c.discipline_label)}
                </p>
                {c.goal_value !== null && (
                  <p className="text-xs text-neutral-500">
                    Objetivo: {formatMarkWithUnit(markTypeOf(c.discipline), c.goal_value)}
                  </p>
                )}
              </div>

              <form action={saveResult} className="space-y-3">
                <input type="hidden" name="id" value={c.id} />
                <ResultFields comp={c} />
                <button className="w-full rounded-lg bg-brand p-3 font-medium text-on-brand">
                  Guardar resultado
                </button>
              </form>

              <form action={deleteCompetition}>
                <input type="hidden" name="id" value={c.id} />
                <button className="text-sm text-red-400">Eliminar (no se corrió)</button>
              </form>
            </article>
          ))}
        </section>
      )}

      {/* Proximas */}
      <section className="space-y-3">
        <h2 className="font-medium">Próximas ({upcoming.length})</h2>

        {upcoming.length === 0 ? (
          <p className="rounded-xl bg-neutral-900 p-4 text-sm text-neutral-500">
            No hay competencias futuras.
          </p>
        ) : (
          upcoming.map((c) => {
            const days = daysBetween(today, c.event_date)
            return (
              <article key={c.id} className="space-y-2 rounded-xl bg-neutral-900 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-sm capitalize text-neutral-400">
                      {dateText(c.event_date, today)}, {countdown(days)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
                      IMPORTANCE_BADGE[c.importance] ?? IMPORTANCE_BADGE.C
                    }`}
                  >
                    {c.importance}
                  </span>
                </div>

                <p className="text-sm text-neutral-400">
                  {disciplineLabel(c.discipline, c.discipline_label)}
                  {c.goal_value !== null &&
                    `, objetivo ${formatMarkWithUnit(markTypeOf(c.discipline), c.goal_value)}`}
                </p>
                {c.notes && <p className="text-sm text-neutral-500">{c.notes}</p>}

                <details className="text-sm">
                  <summary className="cursor-pointer text-neutral-500">Editar</summary>
                  <form action={deleteCompetition} className="mt-2">
                    <input type="hidden" name="id" value={c.id} />
                    <button className="text-red-400">Eliminar competencia</button>
                  </form>
                </details>
              </article>
            )
          })
        )}
      </section>

      {/* Nueva competencia */}
      <NewCompetitionForm defaultDiscipline={lastDiscipline} />

      {/* Pasadas */}
      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-medium">Resultados</h2>

          {past.map((c) => {
            const type = markTypeOf(c.discipline)
            const result = c.result_value
            const wind = c.wind_ms === null ? null : Number(c.wind_ms)
            const illegalWind = usesWind(c.discipline) && !isLegalWind(wind)
            const isBest =
              result !== null &&
              !isCustom(c.discipline) &&
              !illegalWind &&
              bestByDiscipline.get(c.discipline) === result
            const diffText = result !== null ? compareToGoal(type, result, c.goal_value) : null

            return (
              <article key={c.id} className="space-y-1 rounded-xl bg-neutral-900 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-sm capitalize text-neutral-400">
                      {dateText(c.event_date, today)}, {disciplineLabel(c.discipline, c.discipline_label)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
                      IMPORTANCE_BADGE[c.importance] ?? IMPORTANCE_BADGE.C
                    }`}
                  >
                    {c.importance}
                  </span>
                </div>

                <p className="text-lg font-semibold">
                  {result !== null ? formatMarkWithUnit(type, result) : 'Sin puntaje total'}
                  {isBest && (
                    <span className="ml-2 rounded-full bg-amber-900 px-2 py-0.5 text-xs font-normal text-amber-200">
                      🏅 Mejor marca en competencia
                    </span>
                  )}
                </p>

                <p className="text-xs text-neutral-500">
                  {wind !== null && usesWind(c.discipline) && `Viento ${windText(wind)}`}
                  {wind !== null && usesWind(c.discipline) && diffText && ', '}
                  {diffText}
                </p>

                {illegalWind && (
                  <p className="text-xs text-amber-400">
                    Viento a favor mayor a 2,0 m/s: la marca no sería homologable.
                  </p>
                )}
                {c.notes && <p className="text-sm text-neutral-500">{c.notes}</p>}

                {isCombined(c.discipline) && <EventBreakdown comp={c} />}

                <details className="pt-1 text-sm">
                  <summary className="cursor-pointer text-neutral-500">Editar</summary>
                  <div className="mt-2 space-y-3">
                    <form action={saveResult} className="space-y-3">
                      <input type="hidden" name="id" value={c.id} />
                      <ResultFields comp={c} />
                      <button className="w-full rounded-lg border border-neutral-600 p-3">
                        Guardar cambios
                      </button>
                    </form>

                    <form action={deleteCompetition}>
                      <input type="hidden" name="id" value={c.id} />
                      <button className="text-red-400">Eliminar competencia</button>
                    </form>
                  </div>
                </details>
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}

export default function CompetenciasPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="app-main">
      <div className="mx-auto max-w-md space-y-4">
        <Link href="/" className="text-sm text-neutral-400">
          ← Inicio
        </Link>
        <h1 className="font-display text-4xl font-bold">Competencias</h1>

        <Suspense fallback={<p className="text-neutral-400">Cargando…</p>}>
          <CompetenciasContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  )
}
