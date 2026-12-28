import type { StatusTone } from '../../components/ui/StatusPill'
import type {
  AttributeCategory,
  AttributeDataType,
  AttributeHistoryEntry,
  AttributeReviewStatus,
  AttributeSource,
} from './types'

export const CATEGORY_LABELS: Record<AttributeCategory, string> = {
  manufacturer: 'Fabricante',
  electrical: 'Parámetros eléctricos',
  mechanical: 'Parámetros mecánicos',
  other: 'Otros datos',
}

export const CATEGORY_ORDER: AttributeCategory[] = [
  'manufacturer',
  'electrical',
  'mechanical',
  'other',
]

export const DATA_TYPE_LABELS: Record<AttributeDataType, string> = {
  decimal: 'Número decimal',
  integer: 'Número entero',
  text: 'Texto',
  enum: 'Lista de valores',
  boolean: 'Sí / No',
  date: 'Fecha',
}

export const SOURCE_LABELS: Record<AttributeSource, string> = {
  nameplate: 'Placa',
  datasheet: 'Datasheet',
  manual: 'Manual',
  drawing: 'Plano',
  report: 'Informe',
  field_inspection: 'Inspección en campo',
  other: 'Otra fuente',
}

export const REVIEW_LABELS: Record<AttributeReviewStatus, string> = {
  pending: 'Pendiente',
  verified: 'Verificado',
  rejected: 'Rechazado',
}

export function reviewTone(status: AttributeReviewStatus): StatusTone {
  if (status === 'verified') return 'success'
  return status === 'pending' ? 'info' : 'neutral'
}

export const HISTORY_LABELS: Record<string, string> = {
  created: 'Valor registrado',
  updated: 'Valor corregido',
  verified: 'Valor verificado',
  rejected: 'Valor rechazado',
  reopened: 'Valor reabierto',
}

export function displayAttributeValue(
  value: string | number | boolean | undefined,
  unit: string | null,
): string {
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (value === undefined || value === '') return ''
  return unit ? `${String(value)} ${unit}` : String(value)
}

export function historyDetail(entry: AttributeHistoryEntry): string {
  const after = String(entry.after.value ?? '')
  if (entry.action === 'updated') return `${String(entry.before?.value ?? '')} → ${after}`
  return after
}
