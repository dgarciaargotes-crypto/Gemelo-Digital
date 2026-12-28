import { useState, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { SelectField, TextField } from '../../components/ui/Field'
import { StatusPill } from '../../components/ui/StatusPill'
import { getErrorMessage } from '../../services/api'
import type { DocumentItem } from '../documents/types'
import { testsApi } from './api'
import {
  DIRECTION_LABELS,
  ORIGIN_LABELS,
  VIBRATION_POINTS,
  formatSeconds,
  measurementValue,
} from './labels'
import { ReasonDialog } from './ReasonDialog'
import type {
  Direction,
  ExecutionDetail,
  Measurement,
  ParameterDefinition,
  Quantity,
  TestType,
} from './types'
import styles from './Tests.module.css'

interface Props {
  execution: ExecutionDetail
  testType: TestType
  units: Quantity[]
  documents: DocumentItem[]
  onChange: (next: ExecutionDetail) => void
}

function unitsFor(units: Quantity[], quantity: string | null) {
  return units.find((item) => item.code === quantity)?.units ?? []
}

function MeasurementForm({
  parameter,
  execution,
  units,
  documents,
  onChange,
}: {
  parameter: ParameterDefinition
  execution: ExecutionDetail
  units: Quantity[]
  documents: DocumentItem[]
  onChange: (next: ExecutionDetail) => void
}) {
  const options = unitsFor(units, parameter.quantity)
  const [value, setValue] = useState('')
  const [unit, setUnit] = useState(parameter.default_unit ?? options[0]?.symbol ?? '')
  const [phase, setPhase] = useState('')
  const [point, setPoint] = useState('')
  const [direction, setDirection] = useState<Direction | ''>('')
  const [elapsed, setElapsed] = useState('')
  const [origin, setOrigin] = useState<'manual_entry' | 'transcribed_report'>(
    parameter.value_kind === 'calculated' ? 'transcribed_report' : 'manual_entry',
  )
  const [sourceReference, setSourceReference] = useState('')
  const [sourceLocator, setSourceLocator] = useState('')
  const [sourceDocument, setSourceDocument] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const label = `${parameter.name} (${parameter.code})`

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const next = await testsApi.addMeasurements(execution.id, execution.row_version, [
        {
          parameter_code: parameter.code,
          value: parameter.data_type === 'boolean' ? value === 'true' : value,
          unit: parameter.quantity ? unit : null,
          phase: parameter.uses_phase ? phase || null : null,
          measurement_point: parameter.uses_point ? point || null : null,
          direction: parameter.uses_direction && direction ? direction : null,
          elapsed_seconds: parameter.uses_elapsed_time ? elapsed || null : null,
          origin,
          source_reference: sourceReference || null,
          source_locator: sourceLocator || null,
          source_document_id: sourceDocument || null,
        },
      ])
      setValue('')
      onChange(next)
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className={styles.formGrid}
      onSubmit={submit}
      aria-label={`Registrar ${label}`}
      noValidate
    >
      {error ? (
        <div className={styles.full}>
          <Alert tone="error" title="No se registró la medición">
            {error}
          </Alert>
        </div>
      ) : null}
      {parameter.data_type === 'enum' ? (
        <SelectField
          label={`Valor de ${parameter.code}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          <option value="">Seleccione…</option>
          {(parameter.enum_options ?? []).map((option) => (
            <option key={option}>{option}</option>
          ))}
        </SelectField>
      ) : parameter.data_type === 'boolean' ? (
        <SelectField
          label={`Valor de ${parameter.code}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          <option value="">Seleccione…</option>
          <option value="true">Sí</option>
          <option value="false">No</option>
        </SelectField>
      ) : (
        <TextField
          label={`Valor de ${parameter.code}`}
          value={value}
          type={parameter.data_type === 'date' ? 'date' : 'text'}
          inputMode={parameter.quantity ? 'decimal' : undefined}
          onChange={(e) => setValue(e.target.value)}
          hint={parameter.quantity ? 'Tal como aparece en la fuente.' : undefined}
        />
      )}
      {parameter.quantity ? (
        <SelectField
          label={`Unidad de ${parameter.code}`}
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        >
          {options.map((option) => (
            <option key={option.symbol} value={option.symbol}>
              {option.symbol === '1' ? 'Adimensional' : option.symbol}
            </option>
          ))}
        </SelectField>
      ) : null}
      {parameter.uses_phase ? (
        <TextField
          label="Fase o devanado"
          value={phase}
          onChange={(e) => setPhase(e.target.value)}
        />
      ) : null}
      {parameter.uses_elapsed_time ? (
        <TextField
          label="Tiempo de lectura (s)"
          inputMode="decimal"
          value={elapsed}
          onChange={(e) => setElapsed(e.target.value)}
          hint="Ej.: 60 para 1 min, 600 para 10 min."
        />
      ) : null}
      {parameter.uses_point ? (
        <>
          <TextField
            label="Punto de medición"
            list={`points-${parameter.id}`}
            value={point}
            onChange={(e) => setPoint(e.target.value)}
            hint="Lado acople, lado libre, rodamiento o la posición que defina."
          />
          <datalist id={`points-${parameter.id}`}>
            {VIBRATION_POINTS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </>
      ) : null}
      {parameter.uses_direction ? (
        <SelectField
          label="Dirección"
          value={direction}
          onChange={(e) => setDirection(e.target.value as Direction | '')}
        >
          <option value="">—</option>
          {Object.entries(DIRECTION_LABELS).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </SelectField>
      ) : null}
      <SelectField
        label="Origen del dato"
        value={origin}
        onChange={(e) => setOrigin(e.target.value as 'manual_entry' | 'transcribed_report')}
      >
        {parameter.value_kind === 'measured' ? (
          <option value="manual_entry">{ORIGIN_LABELS.manual_entry}</option>
        ) : null}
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
                {document.title} · v{document.current_version.version_number}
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
            hint="Página, tabla, hoja o celda."
          />
        </>
      ) : null}
      <div className={`${styles.full} ${styles.rowActions}`}>
        <Button type="submit" variant="secondary" disabled={saving || value === ''}>
          {saving ? 'Guardando…' : `Agregar ${parameter.code}`}
        </Button>
      </div>
    </form>
  )
}

/** Un parámetro sin contexto ni lecturas múltiples admite una sola lectura vigente. */
function acceptsAnother(parameter: ParameterDefinition, rows: Measurement[]): boolean {
  const contextual =
    parameter.allows_multiple ||
    parameter.uses_phase ||
    parameter.uses_point ||
    parameter.uses_elapsed_time ||
    parameter.uses_direction
  return contextual || !rows.some((row) => row.status === 'active')
}

function contextText(item: Measurement): string {
  const parts = [
    item.phase ? `Fase ${item.phase}` : null,
    item.elapsed_seconds !== null ? formatSeconds(item.elapsed_seconds) : null,
    item.measurement_point ? `Punto ${item.measurement_point}` : null,
    item.direction ? DIRECTION_LABELS[item.direction] : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : '—'
}

function sourceText(item: Measurement): string {
  const parts = [
    item.source_document
      ? `${item.source_document.title} (v${item.source_document.version_number})`
      : null,
    item.source_reference,
    item.source_locator,
  ].filter(Boolean)
  return parts.join(' · ')
}

export function MeasurementsPanel({ execution, testType, units, documents, onChange }: Props) {
  const editable = execution.status === 'draft'
  const [correcting, setCorrecting] = useState<Measurement | null>(null)
  const [voiding, setVoiding] = useState<Measurement | null>(null)
  const [newValue, setNewValue] = useState('')
  const parameters = testType.parameters.filter((parameter) => parameter.series_x_quantity === null)

  return (
    <Panel
      title="Mediciones"
      description="Cada valor conserva el texto y la unidad de la fuente. Medido y calculado se distinguen."
    >
      {execution.missing_required.length ? (
        <Alert tone="info" title="Parámetros obligatorios pendientes">
          {execution.missing_required.join(', ')}
        </Alert>
      ) : null}
      {parameters.map((parameter) => {
        const rows = execution.measurements.filter(
          (item) => item.parameter_definition_id === parameter.id,
        )
        return (
          <section key={parameter.id} className={styles.parameterBlock} aria-label={parameter.name}>
            <div className={styles.parameterHeader}>
              <h3>
                {parameter.name} <span className={styles.muted}>{parameter.code}</span>
              </h3>
              <span className={styles.chips}>
                {parameter.is_required ? <StatusPill tone="info">Obligatorio</StatusPill> : null}
                {parameter.value_kind === 'calculated' ? (
                  <StatusPill tone="neutral">Valor calculado</StatusPill>
                ) : null}
              </span>
            </div>
            {rows.length ? (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Valor</th>
                      <th scope="col">Contexto</th>
                      <th scope="col">Origen</th>
                      <th scope="col">Estado</th>
                      {editable ? <th scope="col">Acciones</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => (
                      <tr
                        key={item.id}
                        className={item.status === 'voided' ? styles.voided : undefined}
                      >
                        <td className={styles.numeric}>
                          <strong>{measurementValue(item.value)}</strong>{' '}
                          {item.unit && item.unit !== '1' ? item.unit : ''}
                          {item.raw_value !== String(item.value) || item.raw_unit !== item.unit ? (
                            <div className={styles.muted}>
                              Original: {item.raw_value} {item.raw_unit ?? ''}
                            </div>
                          ) : null}
                          {item.out_of_informative_range ? (
                            <div className={styles.muted}>
                              Fuera del rango informativo: revise la captura.
                            </div>
                          ) : null}
                        </td>
                        <td>{contextText(item)}</td>
                        <td>
                          {ORIGIN_LABELS[item.origin]}
                          {item.formula ? (
                            <div className={styles.formula}>{item.formula}</div>
                          ) : null}
                          {sourceText(item) ? (
                            <div className={styles.muted}>{sourceText(item)}</div>
                          ) : null}
                        </td>
                        <td>
                          {item.status === 'voided' ? (
                            <>
                              Anulada<div className={styles.muted}>{item.void_reason}</div>
                            </>
                          ) : (
                            'Vigente'
                          )}
                        </td>
                        {editable ? (
                          <td>
                            {item.status === 'active' ? (
                              <span className={styles.rowActions}>
                                {item.origin !== 'calculated' ? (
                                  <Button
                                    variant="ghost"
                                    onClick={() => {
                                      setNewValue(String(item.value ?? ''))
                                      setCorrecting(item)
                                    }}
                                  >
                                    Corregir
                                  </Button>
                                ) : null}
                                <Button variant="ghost" onClick={() => setVoiding(item)}>
                                  Anular
                                </Button>
                              </span>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={styles.muted}>Sin lecturas registradas.</p>
            )}
            {editable && acceptsAnother(parameter, rows) ? (
              <MeasurementForm
                parameter={parameter}
                execution={execution}
                units={units}
                documents={documents}
                onChange={onChange}
              />
            ) : null}
          </section>
        )
      })}

      <ReasonDialog
        open={correcting !== null}
        title="Corregir medición"
        description="El valor anterior, el motivo, el responsable y la fecha quedan en el historial."
        confirmLabel="Guardar corrección"
        onClose={() => setCorrecting(null)}
        onConfirm={async ({ reason, person }) => {
          if (!correcting) return
          onChange(
            await testsApi.correctMeasurement(correcting.id, {
              version: execution.row_version,
              value: newValue,
              reason,
              responsible_name: person,
            }),
          )
        }}
      >
        <TextField
          label={`Nuevo valor${correcting?.unit && correcting.unit !== '1' ? ` (${correcting.unit})` : ''}`}
          value={newValue}
          onChange={(event) => setNewValue(event.target.value)}
        />
      </ReasonDialog>
      <ReasonDialog
        open={voiding !== null}
        title="Anular medición"
        description="La medición no se borra: queda visible como anulada, con su motivo."
        confirmLabel="Anular"
        onClose={() => setVoiding(null)}
        onConfirm={async ({ reason, person }) => {
          if (!voiding) return
          onChange(
            await testsApi.voidMeasurement(voiding.id, {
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
