import { useState, type FormEvent, type ReactNode } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import type { Unit } from '../../types/api'
import { ApiRequestError } from './api'
import {
  CONFLICT_FIELDS,
  serverFieldErrors,
  toWritable,
  validate,
  type FormValues,
} from './formModel'
import { STATUS_OPTIONS, TECHNICAL_FIELDS } from './labels'
import type { AssetWritable } from './types'
import styles from './AssetForm.module.css'

const CURRENT_YEAR = new Date().getFullYear()

interface AssetFormProps {
  units: Unit[]
  initialValues: FormValues
  submitLabel: string
  onSubmit: (payload: AssetWritable) => Promise<void>
  onCancel: () => void
  /** Bloque adicional antes de los botones (por ejemplo, datos del reemplazo). */
  extra?: ReactNode
  /** Oculta la sección de estado (al crear un sucesor sí se permite elegirlo). */
  hideStatus?: boolean
}

export function AssetForm({
  units,
  initialValues,
  submitLabel,
  onSubmit,
  onCancel,
  extra,
  hideStatus,
}: AssetFormProps) {
  const [values, setValues] = useState<FormValues>(initialValues)
  const [errors, setErrors] = useState<Partial<Record<keyof AssetWritable, string>>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function set(key: keyof AssetWritable) {
    return (event: { target: { value: string } }) => {
      const value = event.target.value
      setValues((current) => ({ ...current, [key]: value }))
      setErrors((current) => ({ ...current, [key]: undefined }))
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const found = validate(values)
    setErrors(found)
    setSubmitError(null)
    if (Object.values(found).some(Boolean)) {
      setSubmitError('Revise los campos marcados antes de guardar.')
      return
    }
    setSubmitting(true)
    try {
      await onSubmit(toWritable(values))
    } catch (error) {
      const fieldErrors = serverFieldErrors(error)
      if (error instanceof ApiRequestError && CONFLICT_FIELDS[error.code]) {
        fieldErrors[CONFLICT_FIELDS[error.code]] = error.message
      }
      setErrors(fieldErrors)
      setSubmitError(error instanceof Error ? error.message : 'No fue posible guardar el motor.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {submitError ? (
        <Alert tone="error" title="No se guardaron los cambios">
          {submitError}
        </Alert>
      ) : null}

      <fieldset className={styles.section}>
        <legend className={styles.legend}>Identificación</legend>
        <div className={styles.grid}>
          <TextField
            label="Nombre del motor"
            required
            value={values.name}
            onChange={set('name')}
            error={errors.name}
            maxLength={200}
            className={styles.wide}
          />
          <SelectField
            label="Unidad"
            required
            value={values.unit_code}
            onChange={set('unit_code')}
            error={errors.unit_code}
          >
            <option value="">Seleccione…</option>
            {units.map((unit) => (
              <option key={unit.code} value={unit.code}>
                {unit.name} ({unit.code})
              </option>
            ))}
          </SelectField>
          <TextField
            label="Tag oficial de planta"
            value={values.plant_tag}
            onChange={set('plant_tag')}
            error={errors.plant_tag}
            maxLength={120}
            hint="Solo un tag oficial verificado. No use claves temporales como U1-SEED-###."
          />
          <TextField
            label="Familia o tipo de equipo"
            value={values.equipment_family}
            onChange={set('equipment_family')}
            maxLength={160}
          />
          <TextField
            label="Ubicación"
            value={values.location}
            onChange={set('location')}
            maxLength={200}
          />
          <TextAreaField
            label="Descripción"
            value={values.description}
            onChange={set('description')}
            maxLength={4000}
            className={styles.wide}
          />
          <TextAreaField
            label="Observaciones"
            value={values.notes}
            onChange={set('notes')}
            maxLength={4000}
            className={styles.wide}
          />
        </div>
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>Fabricante</legend>
        <div className={styles.grid}>
          <TextField
            label="Fabricante"
            value={values.manufacturer}
            onChange={set('manufacturer')}
            maxLength={160}
          />
          <TextField label="Modelo" value={values.model} onChange={set('model')} maxLength={160} />
          <TextField
            label="Número de serie"
            value={values.serial_number}
            onChange={set('serial_number')}
            error={errors.serial_number}
            maxLength={160}
          />
          <TextField
            label="Año de fabricación"
            inputMode="numeric"
            value={values.manufacturing_year}
            onChange={set('manufacturing_year')}
            error={errors.manufacturing_year}
            placeholder={`1900–${CURRENT_YEAR}`}
          />
        </div>
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>Información técnica inicial</legend>
        <p className={styles.sectionNote}>
          Todos los datos técnicos son opcionales. Registre solo valores tomados de placa o de
          documentación verificada; deje vacío lo que no se conozca.
        </p>
        <div className={styles.grid}>
          {TECHNICAL_FIELDS.map((field) => (
            <TextField
              key={field.key}
              label={field.label}
              inputMode="decimal"
              suffix={field.unit}
              value={values[field.key]}
              onChange={set(field.key)}
              error={errors[field.key]}
            />
          ))}
        </div>
      </fieldset>

      {hideStatus ? null : (
        <fieldset className={styles.section}>
          <legend className={styles.legend}>Estado del activo</legend>
          <div className={styles.grid}>
            <SelectField
              label="Estado"
              value={values.status}
              onChange={set('status')}
              hint="El retiro se registra con la acción «Retirar motor» de la ficha, con motivo."
            >
              <option value="">No registrado</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          </div>
        </fieldset>
      )}

      {extra}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Guardando…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
