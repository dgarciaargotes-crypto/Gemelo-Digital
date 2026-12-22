import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { TextAreaField, TextField } from '../../components/ui/Field'
import { StatusPill } from '../../components/ui/StatusPill'
import { useResource } from '../../features/assets/useResource'
import { testsApi } from '../../features/tests/api'
import {
  CATEGORY_LABELS,
  CHANGE_LABELS,
  EVENT_LABELS,
  MODALITY_LABELS,
  STATUS_HELP,
  formatDateTimeShort,
  fromLocalInput,
  toLocalInput,
} from '../../features/tests/labels'
import { EvaluationsPanel } from '../../features/evaluations/EvaluationsPanel'
import { MeasurementsPanel } from '../../features/tests/MeasurementsPanel'
import { ReasonDialog } from '../../features/tests/ReasonDialog'
import { StatusBadge } from '../../features/tests/TestHistory'
import { ThermalPanel } from '../../features/tests/ThermalPanel'
import type { ExecutionDetail, ExecutionFields } from '../../features/tests/types'
import { useAssetDocuments } from '../../features/tests/helpers'
import { CalculationPanel, EvidencePanel, SeriesPanel } from '../../features/tests/WorkPanels'
import styles from '../../features/tests/Tests.module.css'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { getErrorMessage } from '../../services/api'
import { NotFoundPage } from '../NotFoundPage'
import { MOTORS_CRUMB } from '../motor/motorRoutes'
import { LoadingState } from '../../components/ui/LoadingState'

const CATEGORY_PAGE: Record<string, { slug: string; label: string }> = {
  electrical: { slug: 'electricas', label: 'Pruebas eléctricas' },
  vibration: { slug: 'vibraciones', label: 'Pruebas de vibraciones' },
  thermography: { slug: 'termograficas', label: 'Pruebas termográficas' },
  other: { slug: 'otras', label: 'Otras pruebas' },
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  )
}

function withUnit(value: string | null, unit: string | null): string | null {
  return value === null ? null : `${value} ${unit ?? ''}`.trim()
}

function GeneralDialog({
  execution,
  open,
  onClose,
  onChange,
}: {
  execution: ExecutionDetail
  open: boolean
  onClose: () => void
  onChange: (next: ExecutionDetail) => void
}) {
  const [form, setForm] = useState<Record<string, string>>(() => ({
    executed_at: toLocalInput(execution.executed_at),
    responsible_name: execution.responsible_name,
    responsible_role: execution.responsible_role ?? '',
    recorded_by_name: execution.recorded_by_name ?? '',
    instrument_name: execution.instrument_name ?? '',
    instrument_model: execution.instrument_model ?? '',
    instrument_serial: execution.instrument_serial ?? '',
    instrument_calibration_date: execution.instrument_calibration_date ?? '',
    procedure: execution.procedure ?? '',
    operating_condition: execution.operating_condition ?? '',
    ambient_temperature_value: execution.ambient_temperature_value ?? '',
    relative_humidity_pct: execution.relative_humidity_pct ?? '',
    load_value: execution.load_value ?? '',
    load_unit: execution.load_unit ?? '%',
    observations: execution.observations ?? '',
  }))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (key: string) => (event: { target: { value: string } }) =>
    setForm((previous) => ({ ...previous, [key]: event.target.value }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const nullable = (key: string) => form[key].trim() || null
    const fields: ExecutionFields = {
      executed_at: fromLocalInput(form.executed_at),
      responsible_name: form.responsible_name.trim(),
      responsible_role: nullable('responsible_role'),
      recorded_by_name: nullable('recorded_by_name'),
      instrument_name: nullable('instrument_name'),
      instrument_model: nullable('instrument_model'),
      instrument_serial: nullable('instrument_serial'),
      instrument_calibration_date: nullable('instrument_calibration_date'),
      procedure: nullable('procedure'),
      operating_condition: nullable('operating_condition'),
      ambient_temperature_value: nullable('ambient_temperature_value'),
      ambient_temperature_unit: nullable('ambient_temperature_value') ? '°C' : null,
      relative_humidity_pct: nullable('relative_humidity_pct'),
      load_value: nullable('load_value'),
      load_unit: nullable('load_value') ? form.load_unit : null,
      observations: nullable('observations'),
    }
    setSaving(true)
    try {
      onChange(await testsApi.update(execution.id, execution.row_version, fields))
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Datos generales de la prueba">
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se guardaron los cambios">
              {error}
            </Alert>
          </div>
        ) : null}
        <TextField
          label="Fecha y hora"
          type="datetime-local"
          value={form.executed_at}
          onChange={set('executed_at')}
        />
        <TextField
          label="Responsable"
          value={form.responsible_name}
          onChange={set('responsible_name')}
        />
        <TextField
          label="Cargo del responsable"
          value={form.responsible_role}
          onChange={set('responsible_role')}
        />
        <TextField
          label="Registrado por"
          value={form.recorded_by_name}
          onChange={set('recorded_by_name')}
        />
        <TextField
          label="Instrumento"
          value={form.instrument_name}
          onChange={set('instrument_name')}
        />
        <TextField
          label="Modelo del instrumento"
          value={form.instrument_model}
          onChange={set('instrument_model')}
        />
        <TextField
          label="Serie del instrumento"
          value={form.instrument_serial}
          onChange={set('instrument_serial')}
        />
        <TextField
          label="Fecha de calibración"
          type="date"
          value={form.instrument_calibration_date}
          onChange={set('instrument_calibration_date')}
        />
        <TextField label="Procedimiento" value={form.procedure} onChange={set('procedure')} />
        <TextField
          label="Temperatura ambiente"
          suffix="°C"
          inputMode="decimal"
          value={form.ambient_temperature_value}
          onChange={set('ambient_temperature_value')}
        />
        <TextField
          label="Humedad relativa"
          suffix="%"
          inputMode="decimal"
          value={form.relative_humidity_pct}
          onChange={set('relative_humidity_pct')}
        />
        <TextField
          label="Carga del motor"
          inputMode="decimal"
          value={form.load_value}
          onChange={set('load_value')}
        />
        <TextField
          label="Unidad de la carga"
          value={form.load_unit}
          onChange={set('load_unit')}
          hint="%, A o kW"
        />
        <TextAreaField
          className={styles.full}
          label="Condiciones de operación"
          rows={2}
          value={form.operating_condition}
          onChange={set('operating_condition')}
        />
        <TextAreaField
          className={styles.full}
          label="Observaciones"
          rows={3}
          value={form.observations}
          onChange={set('observations')}
        />
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

type ReviewAction = 'approve' | 'reject' | 'return' | 'revise' | null

function ReviewPanel({
  execution,
  onChange,
}: {
  execution: ExecutionDetail
  onChange: (next: ExecutionDetail) => void
}) {
  const navigate = useNavigate()
  const [action, setAction] = useState<ReviewAction>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const status = execution.status
  const close = () => setAction(null)

  async function submit() {
    setError(null)
    try {
      onChange(await testsApi.submit(execution.id, execution.row_version))
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <Panel title="Revisión" description={STATUS_HELP[status]}>
      {error ? (
        <Alert tone="error" title="No se envió a revisión">
          {error}
        </Alert>
      ) : null}
      {execution.reviewer_name ? (
        <p>
          Revisada por <strong>{execution.reviewer_name}</strong> el{' '}
          {formatDateTimeShort(execution.reviewed_at)}.
          {execution.self_review ? (
            <strong className={styles.selfReview}>
              {' '}
              El revisor coincide con el autor de la prueba.
            </strong>
          ) : null}
          {execution.review_note ? (
            <span className={styles.muted}> {execution.review_note}</span>
          ) : null}
        </p>
      ) : null}
      <div className={styles.rowActions}>
        {status === 'draft' ? <Button onClick={submit}>Enviar a revisión</Button> : null}
        {status === 'pending_review' ? (
          <>
            <Button onClick={() => setAction('approve')}>Aprobar</Button>
            <Button variant="secondary" onClick={() => setAction('reject')}>
              Rechazar
            </Button>
            <Button variant="ghost" onClick={() => setAction('return')}>
              Devolver a borrador
            </Button>
          </>
        ) : null}
        {(status === 'approved' || status === 'rejected') && !execution.superseded_by_id ? (
          <Button variant="secondary" onClick={() => setAction('revise')}>
            Corregir mediante revisión
          </Button>
        ) : null}
        {execution.superseded_by_id ? (
          <Link
            className={styles.link}
            to={`/inventario/${execution.asset_id}/pruebas/${execution.superseded_by_id}`}
          >
            Ver la revisión siguiente
          </Link>
        ) : null}
      </div>

      <ReasonDialog
        open={action === 'approve'}
        title="Aprobar prueba"
        description="La prueba pasará a ser oficial y no podrá modificarse; solo corregirse con una revisión."
        personLabel="Nombre del revisor"
        askReason={false}
        confirmLabel="Aprobar"
        onClose={close}
        onConfirm={async ({ person }) =>
          onChange(await testsApi.approve(execution.id, execution.row_version, person, note))
        }
      >
        <TextAreaField
          label="Nota de revisión (opcional)"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </ReasonDialog>
      <ReasonDialog
        open={action === 'reject'}
        title="Rechazar prueba"
        description="La prueba se conserva como rechazada y no será oficial."
        personLabel="Nombre del revisor"
        confirmLabel="Rechazar"
        onClose={close}
        onConfirm={async ({ reason, person }) =>
          onChange(await testsApi.reject(execution.id, execution.row_version, person, reason))
        }
      />
      <ReasonDialog
        open={action === 'return'}
        title="Devolver a borrador"
        askPerson={false}
        confirmLabel="Devolver"
        onClose={close}
        onConfirm={async ({ reason }) =>
          onChange(await testsApi.returnToDraft(execution.id, execution.row_version, reason))
        }
      />
      <ReasonDialog
        open={action === 'revise'}
        title="Corregir mediante revisión"
        description="Se crea una revisión en borrador con copia de los datos. Esta versión no cambia y sigue vigente hasta que se apruebe la revisión."
        personLabel="Quién solicita la corrección"
        confirmLabel="Crear revisión"
        onClose={close}
        onConfirm={async ({ reason, person }) => {
          const revision = await testsApi.revise(
            execution.id,
            execution.row_version,
            reason,
            person,
          )
          navigate(`/inventario/${execution.asset_id}/pruebas/${revision.id}`)
        }}
      />
    </Panel>
  )
}

function HistoryPanel({ executionId, version }: { executionId: string; version: number }) {
  const history = useResource(
    (signal) => testsApi.history(executionId, signal),
    `${executionId}|${version}`,
  )
  return (
    <Panel title="Trazabilidad" description="Eventos de la prueba y cambios de cada medición.">
      {history.data ? (
        <>
          <ul className={styles.list}>
            {history.data.events.map((event) => (
              <li key={`e${event.id}`} className={styles.listItem}>
                <div className={styles.listItemHeader}>
                  <strong>{EVENT_LABELS[event.action] ?? event.action}</strong>
                  <span className={styles.muted}>{formatDateTimeShort(event.occurred_at)}</span>
                </div>
                {typeof event.changes?.reason === 'string' ? (
                  <span>Motivo: {event.changes.reason}</span>
                ) : null}
              </li>
            ))}
          </ul>
          {history.data.measurement_changes.some(
            (change) => change.action === 'corrected' || change.action === 'voided',
          ) ? (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className="visually-hidden">
                  Correcciones y anulaciones de mediciones
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Cambio</th>
                    <th scope="col">Antes</th>
                    <th scope="col">Después</th>
                    <th scope="col">Motivo y responsable</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.measurement_changes
                    .filter((change) => change.action === 'corrected' || change.action === 'voided')
                    .map((change) => (
                      <tr key={change.id}>
                        <td className={styles.numeric}>{formatDateTimeShort(change.changed_at)}</td>
                        <td>{CHANGE_LABELS[change.action] ?? change.action}</td>
                        <td className={styles.formula}>{JSON.stringify(change.previous_values)}</td>
                        <td className={styles.formula}>{JSON.stringify(change.new_values)}</td>
                        <td>
                          {change.reason}
                          <div className={styles.muted}>{change.responsible_name}</div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : (
        <LoadingState label="Cargando historial…" />
      )}
    </Panel>
  )
}

export function TestExecutionPage() {
  const { assetId = '', executionId = '' } = useParams()
  const [reload, setReload] = useState(0)
  const [override, setOverride] = useState<ExecutionDetail | null>(null)
  const [editing, setEditing] = useState(false)
  const loaded = useResource(
    (signal) => testsApi.get(executionId, signal),
    `${executionId}|${reload}`,
  )
  const types = useResource((signal) => testsApi.types(signal), 'types')
  const units = useResource((signal) => testsApi.units(signal), 'units')
  const execution = override && override.id === executionId ? override : loaded.data
  const documents = useAssetDocuments(assetId, execution?.row_version ?? 0)
  useDocumentTitle(execution ? execution.test_type.name : 'Prueba')

  const onChange = (next: ExecutionDetail) => {
    setOverride(next)
    setReload((value) => value + 1)
  }

  if (loaded.error && !execution && loaded.error.includes('no existe')) return <NotFoundPage />
  if (execution && execution.asset_id !== assetId) return <NotFoundPage />
  const testType = types.data?.find((item) => item.id === execution?.test_type.id)

  return (
    <div className={styles.stack}>
      <PageHeader
        eyebrow="PRUEBA_MOTOR"
        title={execution?.test_type.name ?? 'Prueba'}
        description={
          execution
            ? `${CATEGORY_LABELS[execution.test_type.category]} · ${MODALITY_LABELS[execution.modality]} · ${formatDateTimeShort(execution.executed_at)}`
            : undefined
        }
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          ...(execution
            ? [
                MOTORS_CRUMB,
                {
                  label: `Unidad ${execution.asset.unit_code.replace(/^U/i, '')}`,
                  to: `/unidades/${execution.asset.unit_code.toLowerCase()}`,
                },
              ]
            : []),
          { label: execution?.asset.name ?? 'Motor', to: `/motores/${assetId}` },
          { label: 'Pruebas realizadas', to: `/motores/${assetId}/pruebas` },
          ...(execution
            ? [
                {
                  label: CATEGORY_PAGE[execution.test_type.category].label,
                  to: `/motores/${assetId}/pruebas/${CATEGORY_PAGE[execution.test_type.category].slug}`,
                },
              ]
            : []),
          { label: execution?.test_type.name ?? 'Prueba' },
        ]}
      />
      {loaded.error ? (
        <Alert tone="error" title="No fue posible cargar la prueba">
          {loaded.error}
        </Alert>
      ) : null}
      {execution ? (
        <>
          <div className={styles.chips}>
            <StatusBadge status={execution.status} selfReview={execution.self_review} />
            <StatusPill tone="info">Revisión {execution.revision_number}</StatusPill>
            {execution.is_official ? (
              <StatusPill tone="success">Dato oficial</StatusPill>
            ) : (
              <StatusPill tone="neutral">No oficial</StatusPill>
            )}
          </div>
          {execution.revision_reason ? (
            <Alert tone="info" title={`Revisión ${execution.revision_number}`}>
              Motivo de la corrección: {execution.revision_reason}
            </Alert>
          ) : null}
          <Panel
            title="Datos de la prueba"
            action={
              execution.status === 'draft' ? (
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  Editar datos
                </Button>
              ) : undefined
            }
          >
            <dl className={styles.details}>
              <Detail
                label="Motor"
                value={`${execution.asset.name}${execution.asset.plant_tag ? ` · ${execution.asset.plant_tag}` : ''}`}
              />
              <Detail label="Fecha y hora" value={formatDateTimeShort(execution.executed_at)} />
              <Detail label="Responsable" value={execution.responsible_name} />
              <Detail label="Cargo" value={execution.responsible_role} />
              <Detail label="Registrado por" value={execution.recorded_by_name} />
              <Detail label="Instrumento" value={execution.instrument_name} />
              <Detail label="Modelo" value={execution.instrument_model} />
              <Detail label="Serie" value={execution.instrument_serial} />
              <Detail label="Calibración" value={execution.instrument_calibration_date} />
              <Detail label="Procedimiento" value={execution.procedure} />
              <Detail
                label="Temperatura ambiente"
                value={withUnit(
                  execution.ambient_temperature_value,
                  execution.ambient_temperature_unit,
                )}
              />
              <Detail
                label="Humedad relativa"
                value={withUnit(execution.relative_humidity_pct, '%')}
              />
              <Detail label="Carga" value={withUnit(execution.load_value, execution.load_unit)} />
              <Detail label="Condiciones de operación" value={execution.operating_condition} />
              <Detail label="Observaciones" value={execution.observations} />
              <Detail
                label="Configuración del tipo"
                value={`Versión ${execution.test_type_config_version}`}
              />
            </dl>
          </Panel>
          {testType && units.data ? (
            <>
              <MeasurementsPanel
                execution={execution}
                testType={testType}
                units={units.data}
                documents={documents.data?.items ?? []}
                onChange={onChange}
              />
              <CalculationPanel execution={execution} testType={testType} onChange={onChange} />
              <SeriesPanel
                execution={execution}
                testType={testType}
                units={units.data}
                documents={documents.data?.items ?? []}
                onChange={onChange}
              />
            </>
          ) : (
            <LoadingState label="Cargando catálogo…" />
          )}
          <EvidencePanel
            execution={execution}
            documents={documents.data?.items ?? []}
            onChange={onChange}
          />
          <ThermalPanel execution={execution} onChange={onChange} />
          <ReviewPanel execution={execution} onChange={onChange} />
          <EvaluationsPanel execution={execution} documents={documents.data?.items ?? []} />
          <HistoryPanel executionId={execution.id} version={execution.row_version} />
          {editing ? (
            <GeneralDialog
              execution={execution}
              open
              onClose={() => setEditing(false)}
              onChange={onChange}
            />
          ) : null}
        </>
      ) : loaded.loading ? (
        <LoadingState label="Cargando prueba…" />
      ) : null}
    </div>
  )
}
