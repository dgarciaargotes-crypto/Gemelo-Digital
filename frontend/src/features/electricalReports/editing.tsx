import { useEffect, useState } from 'react'

import styles from './ElectricalReports.module.css'
import { CONDITION_OPTIONS, conditionLabel, conditionTone, fmtDate, fmtNumber } from './format'
import { getIn, parseInput, useEdit, type Path } from './editState'

/** Número del informe; con el candado abierto se convierte en campo editable. */
export function Num({ path, digits = 2, unit }: { path: Path; digits?: number; unit?: string }) {
  const { data, editing, set } = useEdit()
  const value = getIn(data, path) as number | null | undefined
  const [text, setText] = useState(
    value === null || value === undefined ? '' : String(value).replace('.', ','),
  )
  useEffect(() => {
    setText(value === null || value === undefined ? '' : String(value).replace('.', ','))
  }, [value])
  if (!editing) {
    return (
      <span className={styles.num}>
        {fmtNumber(value ?? null, digits)}
        {unit && value !== null && value !== undefined ? (
          <span className={styles.unit}> {unit}</span>
        ) : null}
      </span>
    )
  }
  return (
    <input
      className={styles.numInput}
      inputMode="decimal"
      value={text}
      aria-label={path.join('.')}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => set(path, parseInput(text))}
      onKeyDown={(event) => {
        if (event.key === 'Enter') set(path, parseInput(text))
      }}
    />
  )
}

/** Texto corto editable (placa, proceso, etiquetas). */
export function Txt({ path, placeholder = '—' }: { path: Path; placeholder?: string }) {
  const { data, editing, set } = useEdit()
  const raw = getIn(data, path)
  const value = raw === null || raw === undefined ? '' : String(raw)
  if (!editing) return <span>{value || placeholder}</span>
  return (
    <input
      className={styles.textInput}
      value={value}
      aria-label={path.join('.')}
      onChange={(event) => set(path, event.target.value || null)}
    />
  )
}

export function DateVal({ path }: { path: Path }) {
  const { data, editing, set } = useEdit()
  const value = (getIn(data, path) as string | null) ?? ''
  if (!editing) return <span>{fmtDate(value)}</span>
  return (
    <input
      type="date"
      className={styles.textInput}
      value={value}
      aria-label={path.join('.')}
      onChange={(event) => set(path, event.target.value || null)}
    />
  )
}

export function CondPill({
  value,
  label,
  title,
}: {
  value: string | null | undefined
  /** Texto visible; por defecto, el nombre del nivel. */
  label?: string
  title?: string
}) {
  return (
    <span className={`${styles.pill} ${styles[conditionTone(value)]}`} title={title}>
      {label ?? conditionLabel(value)}
    </span>
  )
}

export function Cond({ path }: { path: Path }) {
  const { data, editing, set } = useEdit()
  const value = getIn(data, path) as string | null | undefined
  if (!editing) return <CondPill value={value} />
  return (
    <select
      className={styles.select}
      value={value ?? ''}
      aria-label={path.join('.')}
      onChange={(event) => set(path, event.target.value || null)}
    >
      <option value="">Sin dato</option>
      {CONDITION_OPTIONS.map((c) => (
        <option key={c} value={c}>
          {conditionLabel(c)}
        </option>
      ))}
    </select>
  )
}

/** Lista de párrafos (conclusiones, análisis). */
export function Paras({
  path,
  empty = 'Sin texto en el informe.',
}: {
  path: Path
  empty?: string
}) {
  const { data, editing, set } = useEdit()
  const list = (getIn(data, path) as string[] | undefined) ?? []
  if (!editing) {
    return list.length ? (
      <div className={styles.paras}>
        {list.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    ) : (
      <p className={styles.muted}>{empty}</p>
    )
  }
  return (
    <textarea
      className={styles.textarea}
      rows={Math.max(3, list.length * 3)}
      value={list.join('\n\n')}
      aria-label={path.join('.')}
      onChange={(event) =>
        set(
          path,
          event.target.value
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean),
        )
      }
    />
  )
}

/** Editor de una serie histórica (fecha, empresa y valor o valores). */
export function SeriesEditor({
  path,
  size,
  valueLabels,
}: {
  path: Path
  /** Número de valores por fecha en series agrupadas (fases o picos). */
  size?: number
  valueLabels?: string[]
}) {
  const { data, editing, set } = useEdit()
  if (!editing) return null
  const rows = (getIn(data, path) as Record<string, unknown>[] | undefined) ?? []
  const labels =
    valueLabels ?? (size ? Array.from({ length: size }, (_, i) => `Valor ${i + 1}`) : ['Valor'])
  const update = (index: number, key: string, value: unknown) => set([...path, index, key], value)
  return (
    <details className={styles.seriesEditor} open>
      <summary>Editar datos de la gráfica ({rows.length} puntos)</summary>
      <table>
        <thead>
          <tr>
            <th>Fecha / etiqueta</th>
            <th>Empresa</th>
            {labels.map((l) => (
              <th key={l}>{l}</th>
            ))}
            <th aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <td>
                <input
                  className={styles.textInput}
                  value={String(row.etiqueta ?? '')}
                  onChange={(e) => update(i, 'etiqueta', e.target.value)}
                  aria-label={`Etiqueta ${i + 1}`}
                />
              </td>
              <td>
                <input
                  className={styles.textInputSmall}
                  value={String(row.empresa ?? '')}
                  onChange={(e) => update(i, 'empresa', e.target.value || null)}
                  aria-label={`Empresa ${i + 1}`}
                />
              </td>
              {size ? (
                labels.map((_, k) => (
                  <td key={k}>
                    <Num path={[...path, i, 'valores', k]} />
                  </td>
                ))
              ) : (
                <td>
                  <Num path={[...path, i, 'valor']} />
                </td>
              )}
              <td>
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() =>
                    set(
                      path,
                      rows.filter((_, k) => k !== i),
                    )
                  }
                >
                  Quitar
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        className={styles.linkButton}
        onClick={() =>
          set(path, [
            ...rows,
            size
              ? {
                  fecha: null,
                  etiqueta: 'Nueva fecha',
                  empresa: null,
                  valores: Array(size).fill(null),
                }
              : { fecha: null, etiqueta: 'Nueva fecha', empresa: null, valor: null },
          ])
        }
      >
        + Agregar punto (comparación)
      </button>
    </details>
  )
}
