import { useEffect, useMemo, useState } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { LoadingState } from '../../components/ui/LoadingState'
import { saveFile } from '../generatedReports/api'
import { transformersApi } from './api'
import { yearOf } from './format'
import styles from './Transformers.module.css'
import type { ParameterGroup, Sample, TransformerDetail } from './types'
import { isGroupVisible } from './visibility'

const ALL_GROUPS: { id: ParameterGroup; label: string }[] = [
  { id: 'fisicoquimico', label: 'Análisis del aceite' },
  { id: 'gases', label: 'Gases disueltos' },
  { id: 'rogers', label: 'Relaciones de Rogers' },
  { id: 'dornenburg', label: 'Relaciones de Dornenburg' },
  { id: 'furanos', label: 'Análisis de furanos' },
]
const GROUPS = ALL_GROUPS.filter((g) => isGroupVisible(g.id))

type Mode = 'completo' | 'elegir'

/**
 * Informe del aceite en PowerPoint (pedido del usuario del 2026-12-22): completo
 * (todas las variables) o solo las elegidas, en los años elegidos. Tres pasos
 * numerados y botones grandes, como la hoja de vida.
 */
export function TransformerReportDialog({
  open,
  onClose,
  detail,
  samples,
}: {
  open: boolean
  onClose: () => void
  detail: TransformerDetail
  samples: Sample[]
}) {
  const years = useMemo(() => {
    const all = samples.map((s) => Number(yearOf(s))).filter(Number.isFinite)
    if (!all.length) return []
    const first = Math.min(...all)
    const last = Math.max(...all)
    return Array.from({ length: last - first + 1 }, (_, i) => first + i)
  }, [samples])
  const [mode, setMode] = useState<Mode>('completo')
  const [chosen, setChosen] = useState<Set<string>>(() => new Set())
  const [range, setRange] = useState<[number, number]>([0, 0])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  // Al abrir se parte de cero: informe completo de todo el historial.
  const first = years[0] ?? 0
  const last = years[years.length - 1] ?? 0
  useEffect(() => {
    if (!open) return
    setMode('completo')
    setChosen(new Set())
    setRange([first, last])
    setError(null)
    setDone(null)
  }, [open, first, last])

  const numeric = detail.parameters.filter((p) => p.kind === 'number')
  const [from, to] = range
  const inPeriod = samples.filter((s) => {
    const y = Number(yearOf(s))
    return y >= from && y <= to
  }).length
  const ready = inPeriod > 0 && (mode === 'completo' || chosen.size > 0)

  function toggle(key: string) {
    const next = new Set(chosen)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setChosen(next)
  }

  function toggleGroup(group: ParameterGroup) {
    const keys = numeric.filter((p) => p.group === group).map((p) => p.key)
    const all = keys.every((key) => chosen.has(key))
    const next = new Set(chosen)
    for (const key of keys) {
      if (all) next.delete(key)
      else next.add(key)
    }
    setChosen(next)
  }

  function choose(which: 0 | 1, year: number) {
    const next: [number, number] = which === 0 ? [year, to] : [from, year]
    setRange(next[0] <= next[1] ? next : [next[1], next[0]])
  }

  async function generate() {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const { blob, filename } = await transformersApi.report(detail.id, {
        parameters:
          mode === 'elegir'
            ? numeric.filter((p) => chosen.has(p.key)).map((p) => p.key)
            : undefined,
        year_from: from,
        year_to: to,
      })
      saveFile(blob, filename)
      setDone(filename)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo generar el informe.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Informe del aceite · ${detail.name}`}
      description="PowerPoint horizontal con un resumen de todo: una tabla por grupo con el último valor y su nivel según el criterio del libro, un resumen de lo que está dentro y fuera del criterio, y las tendencias con espacio para comentarios."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          <Button onClick={generate} disabled={busy || !ready}>
            {busy ? 'Generando…' : 'Descargar informe'}
          </Button>
        </>
      }
    >
      <div className={styles.reportForm}>
        <fieldset className={styles.reportStep}>
          <legend className={styles.reportLegend}>
            <span className={styles.stepNumber} aria-hidden="true">
              1
            </span>
            ¿Qué informe quiere?
          </legend>
          <div className={styles.reportModes}>
            {(
              [
                ['completo', 'Informe completo', 'Todas las variables de la hoja de vida.'],
                ['elegir', 'Elegir variables', 'Un informe sencillo con solo lo que marque.'],
              ] as const
            ).map(([value, title, hint]) => (
              <label
                key={value}
                className={`${styles.reportMode} ${mode === value ? styles.reportModeActive : ''}`}
              >
                <input
                  type="radio"
                  name="tx-report-mode"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                />
                <span className={styles.reportModeTitle}>{title}</span>
                <span className={styles.reportModeHint}>{hint}</span>
              </label>
            ))}
          </div>
          {mode === 'elegir' ? (
            <div className={styles.reportGroups}>
              {GROUPS.map((group) => {
                const params = numeric.filter((p) => p.group === group.id)
                if (!params.length) return null
                const all = params.every((p) => chosen.has(p.key))
                return (
                  <section key={group.id} className={styles.reportGroup} aria-label={group.label}>
                    <header className={styles.reportGroupHead}>
                      <h3>{group.label}</h3>
                      <button
                        type="button"
                        className={styles.smallButton}
                        onClick={() => toggleGroup(group.id)}
                      >
                        {all ? 'Desmarcar el grupo' : 'Marcar todo el grupo'}
                      </button>
                    </header>
                    <div className={styles.reportChecks}>
                      {params.map((p) => (
                        <label key={p.key} className={styles.reportCheck}>
                          <input
                            type="checkbox"
                            checked={chosen.has(p.key)}
                            onChange={() => toggle(p.key)}
                          />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          ) : null}
        </fieldset>

        <fieldset className={styles.reportStep}>
          <legend className={styles.reportLegend}>
            <span className={styles.stepNumber} aria-hidden="true">
              2
            </span>
            ¿Qué años?
          </legend>
          <div className={styles.rangeRow}>
            <label className={styles.rangeField}>
              Desde
              <select value={from} onChange={(e) => choose(0, Number(e.target.value))}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.rangeField}>
              Hasta
              <select value={to} onChange={(e) => choose(1, Number(e.target.value))}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>

        <div className={styles.reportStep}>
          <p className={styles.reportLegend}>
            <span className={styles.stepNumber} aria-hidden="true">
              3
            </span>
            Descargue el informe
          </p>
          <p className={styles.reportSummary} role="status">
            {inPeriod === 0
              ? 'No hay muestras en esos años.'
              : mode === 'elegir' && chosen.size === 0
                ? 'Marque al menos una variable.'
                : `${mode === 'completo' ? 'Todas las variables' : `${chosen.size} ${chosen.size === 1 ? 'variable' : 'variables'}`}, ${inPeriod} ${inPeriod === 1 ? 'muestra' : 'muestras'} de ${from === to ? from : `${from} a ${to}`}. Pulse «Descargar informe».`}
          </p>
        </div>

        {busy ? <LoadingState label="Generando el PowerPoint…" /> : null}
        {error ? (
          <Alert tone="error" title="No se generó el informe">
            {error}
          </Alert>
        ) : null}
        {done ? (
          <Alert tone="success" title="Informe generado">
            Se descargó «{done}». Ábralo en PowerPoint para revisarlo.
          </Alert>
        ) : null}
      </div>
    </Dialog>
  )
}

/** Botón «Generar informe resumen» de la página del transformador. */
export function TransformerReportButton({
  detail,
  samples,
}: {
  detail: TransformerDetail
  samples: Sample[]
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} disabled={!samples.length}>
        Generar informe resumen
      </Button>
      <TransformerReportDialog
        open={open}
        onClose={() => setOpen(false)}
        detail={detail}
        samples={samples}
      />
    </>
  )
}
