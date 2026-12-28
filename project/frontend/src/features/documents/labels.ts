import type { DocumentCategory } from './types'

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  nameplate: 'Placa de especificaciones',
  datasheet: 'Datasheet',
  manual: 'Manual del fabricante',
  dimensional_drawing: 'Plano dimensional',
  electrical_drawing: 'Plano eléctrico',
  schematic: 'Esquema',
  photo: 'Fotografía',
  technical_report: 'Informe técnico',
  test_report: 'Informe de prueba',
  test_data: 'Datos de prueba',
  thermogram: 'Termograma',
  chart: 'Gráfica o espectro',
  other: 'Otro',
}

export const ACCEPTED_EXTENSIONS = '.pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png'
/** 1 GB por archivo (decisión del usuario del 2026-11-16; antes 200 MB). */
export const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(value)} ${units[index]}`
}

export function formatDocumentDate(value: string | null): string | null {
  if (!value) return null
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(
    new Date(year, month - 1, day),
  )
}

/** Categoría sugerida por la extensión; el usuario la confirma antes de cargar. */
export function suggestCategory(name: string): DocumentCategory {
  const extension = name.toLowerCase().split('.').pop() ?? ''
  if (extension === 'csv' || extension === 'xlsx') return 'test_data'
  if (extension === 'jpg' || extension === 'jpeg' || extension === 'png') return 'photo'
  if (/placa|nameplate/i.test(name)) return 'nameplate'
  if (/datasheet|hoja/i.test(name)) return 'datasheet'
  if (/manual/i.test(name)) return 'manual'
  if (/plano|drawing/i.test(name)) return 'dimensional_drawing'
  return 'technical_report'
}
