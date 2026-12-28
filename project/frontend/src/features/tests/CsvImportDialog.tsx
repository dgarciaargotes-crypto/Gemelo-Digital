import { useState, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { SelectField, TextField } from '../../components/ui/Field'
import { getErrorMessage } from '../../services/api'
import { testsApi } from './api'
import { DIRECTION_LABELS, VIBRATION_POINTS } from './labels'
import type { Direction, ExecutionDetail, ParameterDefinition, Quantity } from './types'
import styles from './Tests.module.css'

/** Importa una serie (p. ej. un espectro) desde un CSV ya citado como evidencia. */
export function CsvImportDialog({
  parameter,
  execution,
  units,
  onClose,
  onChange,
}: {
  parameter: ParameterDefinition
  execution: ExecutionDetail
  units: Quantity[]
  onClose: () => void
  onChange: (next: ExecutionDetail) => void
}) {
  const csvEvidence = execution.evidence.filter(
    (item) => item.status === 'active' && item.mime_type === 'text/csv',
  )
  const xUnits = units.find((item) => item.code === parameter.series_x_quantity)?.units ?? []
  const yUnits = units.find((item) => item.code === parameter.quantity)?.units ?? []
  const [evidenceId, setEvidenceId] = useState(csvEvidence[0]?.id ?? '')
  const [xColumn, setXColumn] = useState('1')
  const [yColumn, setYColumn] = useState('2')
  const [xUnit, setXUnit] = useState(parameter.series_x_default_unit ?? xUnits[0]?.symbol ?? '')
  const [yUnit, setYUnit] = useState(parameter.default_unit ?? yUnits[0]?.symbol ?? '')
  const [phase, setPhase] = useState('')
  const [point, setPoint] = useState('')
  const [direction, setDirection] = useState<Direction | ''>('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      onChange(
        await testsApi.importCsv(execution.id, {
          version: execution.row_version,
          evidence_id: evidenceId,
          parameter_code: parameter.code,
          x_column: xColumn,
          y_column: yColumn,
          x_unit: xUnit,
          y_unit: yUnit,
          phase: parameter.uses_phase ? phase || null : null,
          measurement_point: parameter.uses_point ? point || null : null,
          direction: parameter.uses_direction && direction ? direction : null,
        }),
      )
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Importar ${parameter.name} desde CSV`}
      description="El CSV debe estar cargado como evidencia. La serie queda con origen «Extraído de archivo» y cita el documento y las columnas usadas."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se importó la serie">
              {error}
            </Alert>
          </div>
        ) : null}
        {csvEvidence.length === 0 ? (
          <div className={styles.full}>
            <Alert tone="info" title="No hay archivos CSV">
              Cargue primero el CSV en Evidencias con el tipo «Datos de resultados».
            </Alert>
          </div>
        ) : null}
        <SelectField
          className={styles.full}
          label="Archivo CSV"
          value={evidenceId}
          onChange={(e) => setEvidenceId(e.target.value)}
        >
          {csvEvidence.map((item) => (
            <option key={item.id} value={item.id}>
              {item.document_title} · {item.original_filename}
            </option>
          ))}
        </SelectField>
        <TextField
          label={`Columna de ${parameter.series_x_label ?? 'x'}`}
          value={xColumn}
          onChange={(e) => setXColumn(e.target.value)}
          hint="Número (1, 2…) o nombre de la cabecera."
        />
        <SelectField
          label={`Unidad de ${parameter.series_x_label ?? 'x'}`}
          value={xUnit}
          onChange={(e) => setXUnit(e.target.value)}
        >
          {xUnits.map((unit) => (
            <option key={unit.symbol}>{unit.symbol}</option>
          ))}
        </SelectField>
        <TextField
          label={`Columna de ${parameter.name}`}
          value={yColumn}
          onChange={(e) => setYColumn(e.target.value)}
        />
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
            list="csv-vibration-points"
            value={point}
            onChange={(e) => setPoint(e.target.value)}
          />
        ) : null}
        <datalist id="csv-vibration-points">
          {VIBRATION_POINTS.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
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
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving || !evidenceId}>
            {saving ? 'Importando…' : 'Importar serie'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
