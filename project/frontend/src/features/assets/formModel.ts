import { ApiRequestError } from './api'
import { TECHNICAL_FIELDS } from './labels'
import type { Asset, AssetWritable } from './types'

/** Modelo del formulario de motor: valores como texto, conversión y validación local. */
const CURRENT_YEAR = new Date().getFullYear()

export type FormValues = Record<keyof AssetWritable, string>

const TEXT_FIELDS = [
  'name',
  'equipment_family',
  'plant_tag',
  'manufacturer',
  'model',
  'serial_number',
  'location',
  'description',
  'notes',
] as const

export function emptyFormValues(unitCode = ''): FormValues {
  return {
    unit_code: unitCode,
    name: '',
    equipment_family: '',
    plant_tag: '',
    manufacturer: '',
    model: '',
    serial_number: '',
    manufacturing_year: '',
    location: '',
    description: '',
    notes: '',
    rated_power_kw: '',
    rated_voltage_v: '',
    rated_current_a: '',
    frequency_hz: '',
    rated_speed_rpm: '',
    power_factor: '',
    status: '',
  }
}

export function formValuesFromAsset(asset: Asset): FormValues {
  const values = emptyFormValues(asset.unit.code)
  for (const key of TEXT_FIELDS) values[key] = asset[key] ?? ''
  values.manufacturing_year = asset.manufacturing_year?.toString() ?? ''
  for (const field of TECHNICAL_FIELDS) values[field.key] = asset[field.key]?.toString() ?? ''
  values.status = asset.status && asset.status !== 'retired' ? asset.status : ''
  return values
}

function parseNumber(text: string): number | null {
  const compact = text.trim().replace(/\s/g, '').replace(',', '.')
  if (!compact) return null
  const value = Number(compact)
  return Number.isFinite(value) ? value : Number.NaN
}

export function toWritable(values: FormValues): AssetWritable {
  const text = (value: string) => value.trim().replace(/\s+/g, ' ') || null
  const year = values.manufacturing_year.trim()
  return {
    unit_code: values.unit_code,
    name: values.name.trim(),
    equipment_family: text(values.equipment_family),
    plant_tag: text(values.plant_tag),
    manufacturer: text(values.manufacturer),
    model: text(values.model),
    serial_number: text(values.serial_number),
    manufacturing_year: year ? Number(year) : null,
    location: text(values.location),
    description: values.description.trim() || null,
    notes: values.notes.trim() || null,
    rated_power_kw: parseNumber(values.rated_power_kw),
    rated_voltage_v: parseNumber(values.rated_voltage_v),
    rated_current_a: parseNumber(values.rated_current_a),
    frequency_hz: parseNumber(values.frequency_hz),
    rated_speed_rpm: parseNumber(values.rated_speed_rpm),
    power_factor: parseNumber(values.power_factor),
    status: (values.status || null) as AssetWritable['status'],
  }
}

export function validate(values: FormValues): Partial<Record<keyof AssetWritable, string>> {
  const errors: Partial<Record<keyof AssetWritable, string>> = {}
  if (!values.unit_code) errors.unit_code = 'Seleccione la unidad.'
  if (values.name.trim().length < 2) errors.name = 'El nombre debe tener al menos 2 caracteres.'
  const year = values.manufacturing_year.trim()
  if (year) {
    const parsed = Number(year)
    if (!Number.isInteger(parsed)) errors.manufacturing_year = 'Ingrese un año entero.'
    else if (parsed < 1900 || parsed > CURRENT_YEAR)
      errors.manufacturing_year = `El año debe estar entre 1900 y ${CURRENT_YEAR}.`
  }
  for (const field of TECHNICAL_FIELDS) {
    const value = parseNumber(values[field.key])
    if (value === null) continue
    if (Number.isNaN(value)) errors[field.key] = 'Ingrese un número válido.'
    else if (value <= 0) errors[field.key] = 'El valor debe ser mayor que cero.'
    else if (value > field.max)
      errors[field.key] = `El valor no puede superar ${field.max.toLocaleString('es-CO')}.`
  }
  return errors
}

/** Traduce los errores de validación de FastAPI (loc = ['body', ..., campo]) a errores por campo. */
export function serverFieldErrors(error: unknown): Partial<Record<keyof AssetWritable, string>> {
  if (!(error instanceof ApiRequestError) || !Array.isArray(error.details)) return {}
  const result: Partial<Record<keyof AssetWritable, string>> = {}
  for (const detail of error.details as { loc?: unknown[]; msg?: string }[]) {
    const field = detail.loc?.[detail.loc.length - 1]
    if (typeof field === 'string' && field in emptyFormValues()) {
      result[field as keyof AssetWritable] =
        detail.msg?.replace(/^Value error, /, '') ?? 'Valor no válido.'
    }
  }
  return result
}

export const CONFLICT_FIELDS: Record<string, keyof AssetWritable> = {
  duplicate_plant_tag: 'plant_tag',
  duplicate_serial: 'serial_number',
  unit_not_found: 'unit_code',
}
