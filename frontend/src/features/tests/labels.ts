import type { StatusTone } from '../../components/ui/StatusPill'
import type {
  Direction,
  EvidenceRole,
  ExecutionStatus,
  MeasurementOrigin,
  ParameterDataType,
  TestCategory,
  TestModality,
} from './types'

export const CATEGORY_LABELS: Record<TestCategory, string> = {
  electrical: 'Eléctrica',
  vibration: 'Vibraciones',
  thermography: 'Termografía',
  other: 'Otra',
}

export const MODALITY_LABELS: Record<TestModality, string> = {
  online: 'ONLINE',
  offline: 'OFFLINE',
  not_applicable: 'No aplica',
}

// El rojo #C00000 se reserva para pérdidas y valores críticos (UI_DESIGN_SYSTEM §4.2):
// un estado de revisión nunca lo usa. El nombre del estado siempre acompaña al color.
export const STATUS_LABELS: Record<ExecutionStatus, string> = {
  draft: 'Borrador',
  pending_review: 'Pendiente de revisión',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  superseded: 'Sustituida',
}

export const STATUS_TONES: Record<ExecutionStatus, StatusTone> = {
  draft: 'neutral',
  pending_review: 'info',
  approved: 'success',
  rejected: 'neutral',
  superseded: 'neutral',
}

export const STATUS_HELP: Record<ExecutionStatus, string> = {
  draft: 'En edición. No es un dato oficial.',
  pending_review: 'Esperando revisión. No es un dato oficial.',
  approved: 'Dato oficial: podrá usarse en tendencias.',
  rejected: 'Rechazada por el revisor. Se conserva y no es oficial.',
  superseded: 'Reemplazada por una revisión aprobada. Se conserva como historial.',
}

export const ORIGIN_LABELS: Record<MeasurementOrigin, string> = {
  manual_entry: 'Digitado',
  transcribed_report: 'Transcrito de informe',
  extracted_metadata: 'Extraído de metadatos',
  extracted_parser: 'Extraído de archivo',
  calculated: 'Calculado por el sistema',
}

export const DIRECTION_LABELS: Record<Direction, string> = {
  horizontal: 'Horizontal',
  vertical: 'Vertical',
  axial: 'Axial',
}

export const ROLE_LABELS: Record<EvidenceRole, string> = {
  report: 'Informe',
  data: 'Datos de resultados',
  photo: 'Fotografía',
  thermogram: 'Termograma',
  chart: 'Gráfica o espectro',
  other: 'Otro',
}

export const ROLE_CATEGORY: Record<EvidenceRole, string> = {
  report: 'test_report',
  data: 'test_data',
  photo: 'photo',
  thermogram: 'thermogram',
  chart: 'chart',
  other: 'other',
}

export const DATA_TYPE_LABELS: Record<ParameterDataType, string> = {
  decimal: 'Número decimal',
  integer: 'Número entero',
  text: 'Texto',
  enum: 'Lista de opciones',
  boolean: 'Sí / No',
  date: 'Fecha',
}

export const EVENT_LABELS: Record<string, string> = {
  created: 'Prueba registrada',
  created_as_revision: 'Revisión creada',
  updated: 'Datos generales editados',
  measurements_added: 'Mediciones registradas',
  measurement_corrected: 'Medición corregida',
  measurement_voided: 'Medición anulada',
  calculated: 'Cálculo realizado',
  series_added: 'Serie registrada',
  series_voided: 'Serie anulada',
  evidence_linked: 'Evidencia citada',
  evidence_uploaded: 'Evidencia cargada',
  evidence_voided: 'Evidencia retirada',
  submitted: 'Enviada a revisión',
  returned_to_draft: 'Devuelta a borrador',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  revision_requested: 'Corrección solicitada',
  superseded: 'Sustituida por una revisión',
  thermal_image_analyzed: 'Imagen analizada (metadatos)',
  extraction_accepted: 'Valor propuesto aceptado',
  extraction_rejected: 'Valor propuesto rechazado',
  thermal_point_added: 'Punto marcado en la imagen',
  thermal_point_voided: 'Punto retirado de la imagen',
  evaluation_added: 'Evaluación técnica registrada',
  evaluation_voided: 'Evaluación técnica anulada',
}

export const THERMAL_STATUS_LABELS: Record<string, string> = {
  common_image: 'Imagen común: sin datos térmicos',
  radiometric_detected_not_decoded: 'Radiométrica detectada · no decodificada',
  radiometric_decoded: 'Radiométrica decodificada',
  unknown_format: 'Formato desconocido',
}

export const CONFIDENCE_LABELS: Record<string, string> = {
  declarada_en_metadato: 'Declarado en el metadato',
  corroborada_en_muestra: 'Posición corroborada en una muestra',
}

export const VIBRATION_POINTS = [
  'Lado acople',
  'Lado libre',
  'Rodamiento lado acople',
  'Rodamiento lado libre',
]

export const CHANGE_LABELS: Record<string, string> = {
  created: 'Alta',
  copied: 'Copiada a la revisión',
  corrected: 'Corrección',
  voided: 'Anulación',
  calculated: 'Cálculo',
}

export function formatDateTimeShort(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

/** Valor para un <input type="datetime-local"> en la hora local del navegador. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

/** Convierte la hora local escrita en el formulario a un instante ISO con zona. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString()
}

export function formatSeconds(value: string | null): string {
  if (value === null) return '—'
  const seconds = Number(value)
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} min`
  return `${value} s`
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} kB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function measurementValue(value: string | number | boolean | null): string {
  if (value === null) return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return String(value)
}
