'use client'

import { useState } from 'react'
import {
  DISCIPLINES,
  DISCIPLINE_GROUPS,
  getDiscipline,
  markPattern,
  type MarkType,
} from '@/lib/disciplines'
import { createCompetition } from './actions'

const inputClass =
  'field'

const IMPORTANCE_HELP: Record<string, string> = {
  A: 'objetivo principal',
  B: 'importante',
  C: 'preparación o control',
}

// Lo que se pide como objetivo depende de lo que se mide en la prueba
const GOAL_LABEL: Record<MarkType, string> = {
  time: 'Tiempo objetivo, opcional',
  distance: 'Marca objetivo en metros, opcional',
  points: 'Puntos objetivo, opcional',
}

export default function NewCompetitionForm({
  defaultDiscipline,
}: {
  defaultDiscipline: string
}) {
  const [code, setCode] = useState(getDiscipline(defaultDiscipline) ? defaultDiscipline : '100m')
  const discipline = getDiscipline(code)
  const type: MarkType = discipline?.type ?? 'time'

  return (
    <details className="card">
      <summary className="cursor-pointer font-medium">+ Agregar competencia</summary>

      <form action={createCompetition} className="mt-4 space-y-3">
        <input
          name="name"
          required
          maxLength={80}
          placeholder="Nombre (ej: Torneo Metropolitano)"
          className={inputClass}
        />

        <input type="date" name="date" required className={inputClass} />

        <label className="block space-y-1.5 text-sm text-neutral-300">
          <span>Prueba</span>
          <select
            name="discipline"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className={inputClass}
          >
            {DISCIPLINE_GROUPS.map((group) => (
              <optgroup key={group} label={group}>
                {DISCIPLINES.filter((d) => d.group === group).map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        {/* "Otra prueba": el nombre lo escribe la persona */}
        {discipline?.custom && (
          <label className="block space-y-1.5 text-sm text-neutral-300">
            <span>Nombre de la prueba</span>
            <input
              name="discipline_label"
              required
              maxLength={60}
              placeholder="Ej: Carrera de montaña"
              className={inputClass}
            />
          </label>
        )}

        <label className="block space-y-1.5 text-sm text-neutral-300">
          <span>Importancia</span>
          <select name="importance" defaultValue="B" className={inputClass}>
            {Object.entries(IMPORTANCE_HELP).map(([value, help]) => (
              <option key={value} value={value}>
                {value}, {help}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5 text-sm text-neutral-300">
          <span>{GOAL_LABEL[type]}</span>
          <input
            name="goal"
            inputMode={type === 'points' ? 'numeric' : 'decimal'}
            placeholder={discipline?.hint}
            pattern={markPattern(type)}
            title={`Ej: ${discipline?.hint ?? ''}`}
            className={inputClass}
          />
        </label>

        <textarea
          name="notes"
          rows={2}
          placeholder="Notas (opcional)"
          className={inputClass}
        />

        <p className="text-xs text-neutral-500">
          Podés cargar también competencias pasadas: después se te pide el resultado.
        </p>

        <div className="sticky-actions">
          <button className="btn btn-primary">
            Guardar competencia
          </button>
        </div>
      </form>
    </details>
  )
}
