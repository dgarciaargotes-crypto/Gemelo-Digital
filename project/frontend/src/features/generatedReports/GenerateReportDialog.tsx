import { useEffect, useMemo, useState } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { LoadingState } from '../../components/ui/LoadingState'
import { useResource } from '../assets/useResource'
import { generatedReportsApi, saveFile, type ReportCandidate, type ReportKind } from './api'
import styles from './GeneratedReports.module.css'

const LEVELS: Record<ReportKind, { code: string; label: string }[]> = {
  electrical: [
    { code: 'SEVERO', label: 'Severo' },
    { code: 'PRECAUCION', label: 'Precaución' },
    { code: 'OBSERVACION', label: 'Observación' },
    { code: 'NORMAL', label: 'Normal' },
  ],
  vibration: [
    { code: 'rojo', label: 'Rojo' },
    { code: 'naranja', label: 'Naranja' },
    { code: 'amarillo', label: 'Amarillo' },
    { code: 'verde', label: 'Verde' },
    { code: 'sin_dato', label: 'Sin alarma' },
  ],
}

const KIND_TEXT: Record<ReportKind, { title: string; hint: string; criticality: string }> = {
  electrical: {
    title: 'Pruebas eléctricas',
    hint: 'Primero OFF-LINE y luego ON-LINE: una hoja por motor con lo señalado, tendencias y comentarios.',
    criticality: 'Condición global declarada por la contratista',
  },
  vibration: {
    title: 'Pruebas de vibraciones',
    hint: 'Una hoja por motor: lecturas en alarma, tendencias de los puntos y comentarios.',
    criticality: 'Alarma máxima del software de vibraciones en la última lectura',
  },
}

function levelLabel(kind: ReportKind, code: string | null | undefined): string {
  if (!code) return kind === 'vibration' ? 'Sin alarma' : 'Sin dato'
  return LEVELS[kind].find((level) => level.code === code)?.label ?? code
}

function levelOf(kind: ReportKind, item: ReportCandidate): string {
  return item.level ?? (kind === 'electrical' ? 'NO TEST' : 'sin_dato')
}

/** Mismo criterio que el servidor: entra por la condición de la sección 8 o, si el informe se contradice, por la del listado 7.1. */
function matches(kind: ReportKind, item: ReportCandidate, levels: Set<string>): boolean {
  if (levels.has(levelOf(kind, item))) return true
  return Boolean(item.conflict_level && levels.has(item.conflict_level))
}

function Pill({ kind, code }: { kind: ReportKind; code: string | null | undefined }) {
  const tone = code ? styles[code.replace(' ', '_')] : undefined
  return (
    <span className={`${styles.pill} ${tone ?? styles.neutral}`}>{levelLabel(kind, code)}</span>
  )
}

export interface GenerateReportDialogProps {
  open: boolean
  onClose: () => void
  unitCode: string
  unitName: string
  initialKind?: ReportKind
  /** Informe de un solo motor (desde la página del motor). */
  motor?: { id: string; name: string }
}

export function GenerateReportDialog({
  open,
  onClose,
  unitCode,
  unitName,
  initialKind = 'electrical',
  motor,
}: GenerateReportDialogProps) {
  const [kind, setKind] = useState<ReportKind>(initialKind)
  const [campaign, setCampaign] = useState('')
  const [levels, setLevels] = useState<Set<string>>(
    () => new Set(LEVELS[initialKind].map((level) => level.code)),
  )
  const [scope, setScope] = useState<'unit' | 'motors'>(motor ? 'motors' : 'unit')
  const [comments, setComments] = useState<'own' | 'contractor'>('own')
  const [selected, setSelected] = useState<Set<string>>(() => new Set(motor ? [motor.id] : []))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  // Al abrir de nuevo se parte del tipo y del motor con que se abrió.
  const motorId = motor?.id
  useEffect(() => {
    if (!open) return
    setKind(initialKind)
    setLevels(new Set(LEVELS[initialKind].map((level) => level.code)))
    setScope(motorId ? 'motors' : 'unit')
    setSelected(new Set(motorId ? [motorId] : []))
    setCampaign('')
    setError(null)
    setDone(null)
  }, [open, initialKind, motorId])

  const candidates = useResource(
    (signal) =>
      open
        ? generatedReportsApi.candidates(unitCode, kind, campaign || undefined, signal)
        : Promise.resolve({ items: [], campaigns: [] }),
    `report-candidates-${unitCode}-${kind}-${campaign}-${open}`,
  )
  const items = useMemo(() => candidates.data?.items ?? [], [candidates.data])

  const included = items.filter(
    (item) => matches(kind, item, levels) && (scope === 'unit' || selected.has(item.asset_id)),
  )
  const counts = useMemo(() => {
    const out = new Map<string, number>()
    const extra = new Map<string, number>()
    for (const item of items) {
      out.set(levelOf(kind, item), (out.get(levelOf(kind, item)) ?? 0) + 1)
      if (item.conflict_level)
        extra.set(item.conflict_level, (extra.get(item.conflict_level) ?? 0) + 1)
    }
    return { out, extra }
  }, [items, kind])

  function changeKind(next: ReportKind) {
    setKind(next)
    setLevels(new Set(LEVELS[next].map((level) => level.code)))
    setCampaign('')
    setError(null)
    setDone(null)
  }

  function toggle(set: Set<string>, value: string, update: (next: Set<string>) => void) {
    const next = new Set(set)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    update(next)
  }

  async function generate() {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const { blob, filename } = await generatedReportsApi.generate(unitCode, kind, {
        levels: [...levels],
        asset_ids: scope === 'motors' ? [...selected] : undefined,
        report_id: kind === 'electrical' && campaign ? campaign : undefined,
        comments,
      })
      saveFile(blob, filename)
      setDone(filename)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo generar el informe.')
    } finally {
      setBusy(false)
    }
  }

  const text = KIND_TEXT[kind]

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={motor ? `Informe resumen de ${motor.name}` : `Generar informe resumen · ${unitName}`}
      description="PowerPoint horizontal (16:9), resumido: tabla solo con lo señalado, gráficas y recuadro de observaciones por motor; al final, el resumen de la unidad."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          <Button onClick={generate} disabled={busy || included.length === 0}>
            {busy ? 'Generando…' : 'Generar PowerPoint'}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <fieldset className={styles.fieldset}>
          <legend>Tipo de informe</legend>
          <div className={styles.kinds}>
            {(['electrical', 'vibration'] as ReportKind[]).map((option) => (
              <label
                key={option}
                className={`${styles.kind} ${kind === option ? styles.kindActive : ''}`}
              >
                <input
                  type="radio"
                  name="report-kind"
                  value={option}
                  checked={kind === option}
                  onChange={() => changeKind(option)}
                />
                <span className={styles.kindTitle}>{KIND_TEXT[option].title}</span>
                <span className={styles.kindHint}>{KIND_TEXT[option].hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {kind === 'electrical' ? (
          <label className={styles.field}>
            <span>Campaña</span>
            <select value={campaign} onChange={(event) => setCampaign(event.target.value)}>
              <option value="">Prueba más reciente de cada motor</option>
              {(candidates.data?.campaigns ?? []).map((item) => (
                <option key={item.report_id} value={item.report_id}>
                  {item.name ?? 'Informe'}
                  {item.test_date
                    ? ` · pruebas hasta ${item.test_date.split('-').reverse().join('/')}`
                    : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <fieldset className={styles.fieldset}>
          <legend>Criticidad a incluir</legend>
          <p className={styles.help}>{text.criticality}.</p>
          <div className={styles.levels}>
            {LEVELS[kind].map((level) => (
              <label key={level.code} className={styles.level}>
                <input
                  type="checkbox"
                  checked={levels.has(level.code)}
                  onChange={() => toggle(levels, level.code, setLevels)}
                />
                <Pill kind={kind} code={level.code} />
                <span className={styles.count}>
                  {counts.out.get(level.code) ?? 0}
                  {counts.extra.get(level.code) ? (
                    <span title="Motores cuyo informe contradice su condición global">
                      {' '}
                      + {counts.extra.get(level.code)} por contradicción
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Comentarios</legend>
          <div className={styles.scopes}>
            <label>
              <input
                type="radio"
                name="report-comments"
                checked={comments === 'own'}
                onChange={() => setComments('own')}
              />
              Con comentarios propios (recuadro en blanco)
            </label>
            <label>
              <input
                type="radio"
                name="report-comments"
                checked={comments === 'contractor'}
                onChange={() => setComments('contractor')}
              />
              {kind === 'electrical'
                ? 'Con los comentarios de la contratista'
                : 'Con lo que dice el informe'}
            </label>
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Alcance</legend>
          <div className={styles.scopes}>
            <label>
              <input
                type="radio"
                name="report-scope"
                checked={scope === 'unit'}
                onChange={() => setScope('unit')}
              />
              Toda la unidad
            </label>
            <label>
              <input
                type="radio"
                name="report-scope"
                checked={scope === 'motors'}
                onChange={() => setScope('motors')}
              />
              Motores seleccionados
            </label>
          </div>
          {candidates.loading && !candidates.data ? (
            <LoadingState label="Cargando motores…" />
          ) : candidates.error ? (
            <Alert tone="error" title="No fue posible cargar los motores">
              {candidates.error}
            </Alert>
          ) : items.length === 0 ? (
            <p className={styles.help}>
              {kind === 'electrical'
                ? 'Esta unidad no tiene informes de pruebas eléctricas cargados.'
                : 'Esta unidad no tiene lecturas de vibraciones cargadas.'}
            </p>
          ) : scope === 'motors' ? (
            <ul className={styles.motors} aria-label="Motores del informe">
              {items.map((item) => {
                const fits = matches(kind, item, levels)
                return (
                  <li key={item.asset_id} className={fits ? undefined : styles.dimmed}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.has(item.asset_id)}
                        onChange={() => toggle(selected, item.asset_id, setSelected)}
                      />
                      <span className={styles.motorName}>{item.name}</span>
                      <Pill kind={kind} code={item.level} />
                    </label>
                    {item.conflict_level ? (
                      <span className={styles.conflict}>
                        El informe se contradice: la sección 8 indica {levelLabel(kind, item.level)}{' '}
                        y el listado 7.1, {levelLabel(kind, item.conflict_level)}.
                      </span>
                    ) : null}
                    {!fits ? (
                      <span className={styles.conflict}>Fuera de la criticidad elegida.</span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          ) : null}
        </fieldset>

        <p className={styles.summary} role="status">
          {included.length === 0
            ? 'Ningún motor cumple el alcance y la criticidad elegidos.'
            : `Se incluirán ${included.length} ${included.length === 1 ? 'motor' : 'motores'}.`}
        </p>
        {items.some((item) => item.conflict_level) && kind === 'electrical' ? (
          <p className={styles.help}>
            Los motores cuyo informe contradice su condición global entran por cualquiera de las dos
            y el informe muestra ambas; se corrigen con el candado del motor.
          </p>
        ) : null}
        {busy ? <LoadingState label="Generando el PowerPoint…" /> : null}
        {error ? (
          <Alert tone="error" title="No se generó el informe">
            {error}
          </Alert>
        ) : null}
        {done ? (
          <Alert tone="success" title="Informe generado">
            Se descargó «{done}». Ábralo en PowerPoint para revisarlo o corregirlo.
          </Alert>
        ) : null}
      </div>
    </Dialog>
  )
}

/** Botón que abre el diálogo de generación. */
export function GenerateReportButton({
  label = 'Generar informe resumen',
  variant = 'secondary',
  ...props
}: Omit<GenerateReportDialogProps, 'open' | 'onClose'> & {
  label?: string
  variant?: 'primary' | 'secondary'
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <GenerateReportDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
