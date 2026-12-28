import type { StatusTone } from '../../components/ui/StatusPill'
import type { AliasStatus, AssetStatus, ImportRowStatus, VerificationStatus } from './types'

/** Texto visible para un dato que no está registrado. Nunca se reemplaza por un supuesto. */
export const NOT_REGISTERED = 'No registrado'

export const STATUS_OPTIONS: { value: Exclude<AssetStatus, 'retired'>; label: string }[] = [
  { value: 'in_service', label: 'En servicio' },
  { value: 'out_of_service', label: 'Fuera de servicio' },
  { value: 'maintenance', label: 'En mantenimiento' },
  { value: 'reserve', label: 'Reserva' },
]

const STATUS_LABELS: Record<AssetStatus, string> = {
  in_service: 'En servicio',
  out_of_service: 'Fuera de servicio',
  maintenance: 'En mantenimiento',
  reserve: 'Reserva',
  retired: 'Retirado',
}

// El rojo se reserva a valores críticos; los estados del activo no lo usan.
const STATUS_TONES: Record<AssetStatus, StatusTone> = {
  in_service: 'success',
  out_of_service: 'neutral',
  maintenance: 'info',
  reserve: 'info',
  retired: 'neutral',
}

export function statusLabel(status: AssetStatus | null): string {
  return status ? STATUS_LABELS[status] : NOT_REGISTERED
}

export function statusTone(status: AssetStatus | null): StatusTone {
  return status ? STATUS_TONES[status] : 'neutral'
}

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  pending: 'Verificación pendiente',
  partial: 'Verificación parcial',
  verified: 'Verificado',
  rejected: 'Verificación rechazada',
}

export function verificationTone(status: VerificationStatus): StatusTone {
  return status === 'verified' ? 'success' : status === 'partial' ? 'info' : 'neutral'
}

export const ALIAS_STATUS_LABELS: Record<AliasStatus, string> = {
  pending: 'Pendiente',
  verified: 'Verificado',
  rejected: 'Rechazado',
}

export const ALIAS_TYPES: { value: string; label: string }[] = [
  { value: 'historical', label: 'Nombre o código histórico' },
  { value: 'report_code', label: 'Código en informes' },
  { value: 'cmms_code', label: 'Código de mantenimiento' },
  { value: 'other', label: 'Otro' },
]

export function aliasTypeLabel(value: string): string {
  return ALIAS_TYPES.find((type) => type.value === value)?.label ?? value
}

export const IMPORT_ROW_LABELS: Record<ImportRowStatus, string> = {
  valid: 'Válida',
  invalid: 'Con errores',
  duplicate: 'Posible duplicado',
  imported: 'Importada',
}

export function importRowTone(status: ImportRowStatus): StatusTone {
  return status === 'valid' || status === 'imported' ? 'success' : 'neutral'
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  asset_created: 'Motor creado',
  asset_updated: 'Motor editado',
  asset_retired: 'Motor retirado',
  asset_seeded: 'Cargado desde semilla preliminar U1',
  asset_imported: 'Importado desde archivo',
  asset_replacement_registered: 'Reemplazo registrado',
  asset_created_as_replacement: 'Creado como reemplazo',
  alias_created: 'Alias agregado',
  alias_status_changed: 'Estado de alias cambiado',
  document_uploaded: 'Documento cargado',
  document_version_added: 'Nueva versión de documento',
  document_archived: 'Documento archivado',
  document_restored: 'Documento restaurado',
}

export interface TechnicalField {
  key:
    | 'rated_power_kw'
    | 'rated_voltage_v'
    | 'rated_current_a'
    | 'frequency_hz'
    | 'rated_speed_rpm'
    | 'power_factor'
  label: string
  unit: string
  max: number
  step: string
}

export const TECHNICAL_FIELDS: TechnicalField[] = [
  { key: 'rated_power_kw', label: 'Potencia nominal', unit: 'kW', max: 1_000_000, step: 'any' },
  { key: 'rated_voltage_v', label: 'Tensión nominal', unit: 'V', max: 1_000_000, step: 'any' },
  { key: 'rated_current_a', label: 'Corriente nominal', unit: 'A', max: 1_000_000, step: 'any' },
  { key: 'frequency_hz', label: 'Frecuencia', unit: 'Hz', max: 1000, step: 'any' },
  { key: 'rated_speed_rpm', label: 'Velocidad nominal', unit: 'rpm', max: 1_000_000, step: 'any' },
  { key: 'power_factor', label: 'Factor de potencia', unit: '0–1', max: 1, step: '0.001' },
]

export function formatValue(value: string | number | null | undefined, unit?: string): string {
  if (value === null || value === undefined || value === '') return NOT_REGISTERED
  if (typeof value === 'number') {
    const text = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 }).format(value)
    return unit ? `${text} ${unit}` : text
  }
  return value
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return NOT_REGISTERED
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return NOT_REGISTERED
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
