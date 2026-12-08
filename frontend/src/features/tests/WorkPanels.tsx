import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { DropZone } from '../../components/ui/DropZone'
import { Dialog } from '../../components/ui/Dialog'
import { Panel } from '../../components/ui/Panel'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import { StatusPill } from '../../components/ui/StatusPill'
import { getErrorMessage } from '../../services/api'
import { useResource } from '../assets/useResource'
import type { DocumentItem } from '../documents/types'
import { testsApi } from './api'
import { DIRECTION_LABELS, ORIGIN_LABELS, ROLE_CATEGORY, ROLE_LABELS, formatBytes } from './labels'
import { CsvImportDialog } from './CsvImportDialog'
import { parsePoints } from './helpers'
import { ReasonDialog } from './ReasonDialog'
import { SeriesChart } from './SeriesChart'
import type {
  EvidenceCheck,
  EvidenceRole,
  ExecutionDetail,
  ParameterDefinition,
  Quantity,
  Series,
  TestType,
} from './types'
import styles from './Tests.module.css'
import { LoadingState } from '../../components/ui/LoadingState'

// --- Cálculos -------------------------------------------------------------------

export function CalculationPanel({
  execution,
  testType,
  onChange,
}: {
  execution: ExecutionDetail
  testType: TestType
  onChange: (next: ExecutionDetail) => void
}) {
  const codes = testType.parameters
    .filter(
      (parameter) =>
        parameter.value_kind === 'calculated' && ['PI', 'DAR'].includes(parameter.code),
    )
    .map((parameter) => parameter.code as 'PI' | 'DAR')
  const [phase, setPhase] = useState('')
  const [numerator, setNumerator] = useState('')
  const [denominator, setDenominator] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!codes.length || execution.status !== 'draft') return null
  const calculation = codes[0]

  async function run(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      onChange(
        await testsApi.calculate(execution.id, {
          version: execution.row_version,
          calculation,
          phase: phase.trim() || null,
          numerator_seconds: calculation === 'DAR' ? numerator || null : null,
          denominator_seconds: calculation === 'DAR' ? denominator || null : null,
        }),
      )
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title={`Calcular ${calculation}`}
      description={
        calculation === 'PI'
          ? 'PI = IR(10 min) / IR(1 min). Se usan las lecturas registradas de la fase; si falta alguna, no se calcula.'
          : 'DAR = IR(t2) / IR(t1). Indique los tiempos del procedimiento aplicado: no hay tiempos por defecto.'
      }
      tone="subtle"
    >
      <form className={styles.toolbar} onSubmit={run} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se calculó">
              {error}
            </Alert>
          </div>
        ) : null}
        <TextField
          label="Fase o devanado"
          value={phase}
          onChange={(e) => setPhase(e.target.value)}
        />
        {calculation === 'DAR' ? (
          <>
            <TextField
              label="t2, numerador (s)"
              inputMode="decimal"
              value={numerator}
              onChange={(e) => setNumerator(e.target.value)}
            />
            <TextField
              label="t1, denominador (s)"
              inputMode="decimal"
              value={denominator}
              onChange={(e) => setDenominator(e.target.value)}
            />
          </>
        ) : null}
        <Button type="submit" variant="secondary" disabled={busy}>
          {busy ? 'Calculando…' : `Calcular ${calculation}`}
        </Button>
      </form>
    </Panel>
  )
}

// --- Series -----------------------------------------------------------------------

function SeriesView({ series }: { series: Series }) {
  const detail = useResource((signal) => testsApi.series(series.id, signal), series.id)
  if (!detail.data) return <LoadingState label="Cargando puntos…" />
  const data = detail.data
  return (
    <>
      <SeriesChart
        points={data.points}
        title={series.parameter_name}
        xLabel={`${series.x_label ?? 'x'} (${series.x_unit})`}
        yLabel={`${series.parameter_name} (${series.y_unit === '1' ? 'adimensional' : series.y_unit})`}
      />
      {data.points.length <= 50 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">
                  {series.x_label ?? 'x'} ({series.x_unit})
                </th>
                <th scope="col">
                  {series.parameter_name} ({series.y_unit})
                </th>
                <th scope="col">Tiempo (s)</th>
              </tr>
            </thead>
            <tbody>
              {data.points.map((point) => (
                <tr key={point.position}>
                  <td className={styles.key}>{point.position}</td>
                  <td className={styles.numeric}>{point.x_raw}</td>
                  <td className={styles.numeric}>{point.y_raw}</td>
                  <td className={styles.numeric}>{point.elapsed_seconds ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.muted}>
          {data.points.length} puntos; la tabla completa está en la API y en el archivo de
          evidencia.
        </p>
      )}
    </>
  )
}

function AddSeriesDialog({
  open,
  parameter,
  execution,
  units,
  documents,
  onClose,
  onChange,
}: {
  open: boolean
  parameter: ParameterDefinition
  execution: ExecutionDetail
  units: Quantity[]
  documents: DocumentItem[]
  onClose: () => void
  onChange: (next: ExecutionDetail) => void
}) {
  const xUnits = units.find((item) => item.code === parameter.series_x_quantity)?.units ?? []
  const yUnits = units.find((item) => item.code === parameter.quantity)?.units ?? []
  const [xUnit, setXUnit] = useState(parameter.series_x_default_unit ?? xUnits[0]?.symbol ?? '')
  const [yUnit, setYUnit] = useState(parameter.default_unit ?? yUnits[0]?.symbol ?? '')
  const [phase, setPhase] = useState('')
  const [point, setPoint] = useState('')
  const [text, setText] = useState('')
  const [origin, setOrigin] = useState<'manual_entry' | 'transcribed_report'>('manual_entry')
  const [sourceDocument, setSourceDocument] = useState('')
  const [sourceReference, setSourceReference] = useState('')
  const [sourceLocator, setSourceLocator] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const points = parsePoints(text)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!points.length) {
      setError('Pegue o escriba al menos un punto.')
      return
    }
    setSaving(true)
    try {
      onChange(
        await testsApi.addSeries(execution.id, execution.row_version, {
          parameter_code: parameter.code,
          phase: parameter.uses_phase ? phase || null : null,
          measurement_point: parameter.uses_point ? point || null : null,
          x_unit: xUnit,
          y_unit: yUnit,
          origin,
          source_document_id: sourceDocument || null,
          source_reference: sourceReference || null,
          source_locator: sourceLocator || null,
          points,
        }),
      )
      setText('')
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Registrar serie: ${parameter.name}`}
      description="Una fila por punto. Separe columnas con tabulador (pegado desde Excel) o punto y coma."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se registró la serie">
              {error}
            </Alert>
          </div>
        ) : null}
        <SelectField
          label={`Unidad de ${parameter.series_x_label ?? 'x'}`}
          value={xUnit}
          onChange={(e) => setXUnit(e.target.value)}
        >
          {xUnits.map((unit) => (
            <option key={unit.symbol}>{unit.symbol}</option>
          ))}
        </SelectField>
        <SelectField
          label={`Unidad de ${parameter.name}`}
          value={yUnit}
          onChange={(e) => setYUnit(e.target.value)}
        >
          {yUnits.map((unit) => (
            <option key={unit.symbol}>{unit.symbol}</option>
          ))}
        </SelectField>
        {parameter.uses_phase ? (
          <TextField
            label="Fase o devanado"
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
          />
        ) : null}
        {parameter.uses_point ? (
          <TextField
            label="Punto de medición"
            value={point}
            onChange={(e) => setPoint(e.target.value)}
          />
        ) : null}
        <TextAreaField
          className={styles.full}
          label={`Puntos: ${parameter.series_x_label ?? 'x'}; ${parameter.name}; tiempo en s (opcional)`}
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint={`${points.length} punto(s) leído(s).`}
        />
        <SelectField
          label="Origen del dato"
          value={origin}
          onChange={(e) => setOrigin(e.target.value as 'manual_entry' | 'transcribed_report')}
        >
          <option value="manual_entry">{ORIGIN_LABELS.manual_entry}</option>
          <option value="transcribed_report">{ORIGIN_LABELS.transcribed_report}</option>
        </SelectField>
        {origin === 'transcribed_report' ? (
          <>
            <SelectField
              label="Documento de origen"
              value={sourceDocument}
              onChange={(e) => setSourceDocument(e.target.value)}
            >
              <option value="">Sin documento cargado</option>
              {documents.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Referencia del informe"
              value={sourceReference}
              onChange={(e) => setSourceReference(e.target.value)}
            />
            <TextField
              label="Ubicación en la fuente"
              value={sourceLocator}
              onChange={(e) => setSourceLocator(e.target.value)}
            />
          </>
        ) : null}
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Registrar serie'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export function SeriesPanel({
  execution,
  testType,
  units,
  documents,
  onChange,
}: {
  execution: ExecutionDetail
  testType: TestType
  units: Quantity[]
  documents: DocumentItem[]
  onChange: (next: ExecutionDetail) => void
}) {
  const parameters = testType.parameters.filter((parameter) => parameter.series_x_quantity !== null)
  const [adding, setAdding] = useState<ParameterDefinition | null>(null)
  const [importing, setImporting] = useState<ParameterDefinition | null>(null)
  const [voiding, setVoiding] = useState<Series | null>(null)
  if (!parameters.length) return null
  const editable = execution.status === 'draft'

  return (
    <Panel
      title="Series de puntos"
      description="Tablas de varios puntos de esta ejecución. No comparan pruebas distintas."
    >
      {parameters.map((parameter) => {
        const series = execution.series.filter((item) => item.parameter_code === parameter.code)
        return (
          <section key={parameter.id} className={styles.parameterBlock} aria-label={parameter.name}>
            <div className={styles.parameterHeader}>
              <h3>
                {parameter.name} <span className={styles.muted}>{parameter.code}</span>
              </h3>
              {editable ? (
                <span className={styles.rowActions}>
                  <Button variant="secondary" onClick={() => setAdding(parameter)}>
                    Registrar serie
                  </Button>
                  <Button variant="ghost" onClick={() => setImporting(parameter)}>
                    Importar desde CSV
                  </Button>
                </span>
              ) : null}
            </div>
            {series.length === 0 ? <p className={styles.muted}>Sin series registradas.</p> : null}
            {series.map((item) => (
              <div key={item.id} className={styles.listItem}>
                <div className={styles.listItemHeader}>
                  <strong>
                    {[
                      item.phase ? `Fase ${item.phase}` : null,
                      item.measurement_point,
                      item.direction ? DIRECTION_LABELS[item.direction] : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Serie'}{' '}
                    · {item.point_count} puntos
                  </strong>
                  <span className={styles.chips}>
                    <StatusPill tone="neutral">{ORIGIN_LABELS[item.origin]}</StatusPill>
                    {item.status === 'voided' ? (
                      <StatusPill tone="neutral">Anulada</StatusPill>
                    ) : null}
                    {editable && item.status === 'active' ? (
                      <Button variant="ghost" onClick={() => setVoiding(item)}>
                        Anular
                      </Button>
                    ) : null}
                  </span>
                </div>
                {item.status === 'voided' ? (
                  <p className={styles.muted}>Motivo: {item.void_reason}</p>
                ) : (
                  <SeriesView series={item} />
                )}
              </div>
            ))}
          </section>
        )
      })}
      {importing ? (
        <CsvImportDialog
          parameter={importing}
          execution={execution}
          units={units}
          onClose={() => setImporting(null)}
          onChange={onChange}
        />
      ) : null}
      {adding ? (
        <AddSeriesDialog
          open
          parameter={adding}
          execution={execution}
          units={units}
          documents={documents}
          onClose={() => setAdding(null)}
          onChange={onChange}
        />
      ) : null}
      <ReasonDialog
        open={voiding !== null}
        title="Anular serie"
        description="La serie no se borra: queda visible como anulada. Para corregirla, registre otra."
        confirmLabel="Anular serie"
        onClose={() => setVoiding(null)}
        onConfirm={async ({ reason, person }) => {
          if (!voiding) return
          onChange(
            await testsApi.voidSeries(voiding.id, {
              version: execution.row_version,
              reason,
              responsible_name: person,
            }),
          )
        }}
      />
    </Panel>
  )
}

// --- Evidencias -------------------------------------------------------------------

export function EvidencePanel({
  execution,
  documents,
  onChange,
}: {
  execution: ExecutionDetail
  documents: DocumentItem[]
  onChange: (next: ExecutionDetail) => void
}) {
  const editable = execution.status === 'draft'
  const [file, setFile] = useState<File | null>(null)
  const [role, setRole] = useState<EvidenceRole>(
    execution.test_type.category === 'thermography' ? 'thermogram' : 'report',
  )
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [existing, setExisting] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checks, setChecks] = useState<EvidenceCheck[] | null>(null)
  const [voiding, setVoiding] = useState<string | null>(null)
  const linked = new Set(
    execution.evidence.filter((item) => item.status === 'active').map((item) => item.version_id),
  )
  const available = documents.filter((document) => !linked.has(document.current_version.id))

  /** Archivos soltados: cada uno se carga y se cita con el tipo de evidencia elegido. */
  async function uploadDropped(files: File[]) {
    setError(null)
    let current = execution
    for (const [index, dropped] of files.entries()) {
      setProgress(0)
      try {
        current = await testsApi.uploadEvidence(
          current.id,
          {
            version: current.row_version,
            file: dropped,
            role,
            category: ROLE_CATEGORY[role],
            title:
              files.length === 1 && title.trim() ? title : dropped.name.replace(/\.[^.]+$/, ''),
            description,
          },
          setProgress,
        )
        onChange(current)
      } catch (caught) {
        setError(`${dropped.name} (${index + 1} de ${files.length}): ${getErrorMessage(caught)}`)
        break
      } finally {
        setProgress(null)
      }
    }
  }

  async function uploadFile(event: FormEvent) {
    event.preventDefault()
    if (!file) return
    setError(null)
    setProgress(0)
    try {
      onChange(
        await testsApi.uploadEvidence(
          execution.id,
          {
            version: execution.row_version,
            file,
            role,
            category: ROLE_CATEGORY[role],
            title,
            description,
          },
          setProgress,
        ),
      )
      setFile(null)
      setTitle('')
      setDescription('')
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setProgress(null)
    }
  }

  async function linkExisting() {
    if (!existing) return
    setError(null)
    try {
      onChange(
        await testsApi.linkEvidence(execution.id, {
          version: execution.row_version,
          document_id: existing,
          role,
          description: description || null,
        }),
      )
      setExisting('')
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  async function verify() {
    setError(null)
    try {
      setChecks((await testsApi.verifyEvidence(execution.id)).items)
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <Panel
      title="Evidencias"
      description="Originales que respaldan la prueba. Se guardan en la biblioteca del motor sin duplicarse ni modificarse."
      action={
        execution.evidence.length ? (
          <Button variant="secondary" onClick={verify}>
            Verificar integridad
          </Button>
        ) : undefined
      }
    >
      {error ? (
        <Alert tone="error" title="No se completó la acción">
          {error}
        </Alert>
      ) : null}
      {checks ? (
        <Alert
          tone={checks.every((item) => item.ok) ? 'success' : 'error'}
          title={
            checks.every((item) => item.ok)
              ? checks.length === 1
                ? 'El original conserva su hash registrado.'
                : `Los ${checks.length} originales conservan su hash registrado.`
              : 'Hay originales alterados o ausentes.'
          }
        >
          {checks
            .filter((item) => !item.ok)
            .map((item) => (
              <div key={item.evidence_id}>{item.message}</div>
            ))}
        </Alert>
      ) : null}
      {execution.evidence.length ? (
        <ul className={styles.list}>
          {execution.evidence.map((item) => (
            <li key={item.id} className={styles.listItem}>
              <div className={styles.listItemHeader}>
                <Link
                  className={styles.link}
                  to={`/inventario/${execution.asset_id}/documentos/${item.document_id}?version=${item.version_number}`}
                >
                  {item.document_title}
                </Link>
                <span className={styles.chips}>
                  <StatusPill tone="info">{ROLE_LABELS[item.role]}</StatusPill>
                  {item.status === 'voided' ? (
                    <StatusPill tone="neutral">Retirada</StatusPill>
                  ) : null}
                  {editable && item.status === 'active' ? (
                    <Button variant="ghost" onClick={() => setVoiding(item.id)}>
                      Retirar
                    </Button>
                  ) : null}
                </span>
              </div>
              <span className={styles.muted}>
                {item.original_filename} · versión {item.version_number} ·{' '}
                {formatBytes(item.size_bytes)} · SHA-256 {item.sha256.slice(0, 12)}…
              </span>
              {item.description ? <span>{item.description}</span> : null}
              {item.void_reason ? (
                <span className={styles.muted}>Motivo: {item.void_reason}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>Sin evidencias.</p>
      )}
      {editable ? (
        <form className={styles.formGrid} onSubmit={uploadFile} noValidate>
          <div className={styles.full}>
            <DropZone
              onFiles={uploadDropped}
              accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png"
              disabled={progress !== null}
              title="Arrastre aquí informes, imágenes o archivos de datos"
              hint="Se cargan a la biblioteca del motor y se citan como evidencia con el tipo elegido abajo."
            />
          </div>
          <SelectField
            label="Tipo de evidencia"
            value={role}
            onChange={(e) => setRole(e.target.value as EvidenceRole)}
          >
            {Object.entries(ROLE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <TextField label="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
          <TextField
            label="Descripción"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <TextField
            label="Archivo original"
            type="file"
            accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            hint="PDF, Word, Excel, CSV, JPG o PNG. Hasta 1 GB."
          />
          <div className={`${styles.full} ${styles.rowActions}`}>
            <Button type="submit" disabled={!file || progress !== null}>
              {progress !== null ? `Cargando… ${progress} %` : 'Cargar y citar'}
            </Button>
          </div>
          {available.length ? (
            <div className={`${styles.full} ${styles.toolbar}`}>
              <SelectField
                className={styles.grow}
                label="O citar un documento ya cargado del motor"
                value={existing}
                onChange={(e) => setExisting(e.target.value)}
              >
                <option value="">Seleccione…</option>
                {available.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.title} · v{document.current_version.version_number}
                  </option>
                ))}
              </SelectField>
              <Button type="button" variant="secondary" disabled={!existing} onClick={linkExisting}>
                Citar documento
              </Button>
            </div>
          ) : null}
        </form>
      ) : null}
      <ReasonDialog
        open={voiding !== null}
        title="Retirar evidencia"
        description="El documento sigue en la biblioteca del motor; solo deja de citarse en esta prueba."
        confirmLabel="Retirar"
        onClose={() => setVoiding(null)}
        onConfirm={async ({ reason, person }) => {
          if (!voiding) return
          onChange(
            await testsApi.voidEvidence(voiding, {
              version: execution.row_version,
              reason,
              responsible_name: person,
            }),
          )
        }}
      />
    </Panel>
  )
}
