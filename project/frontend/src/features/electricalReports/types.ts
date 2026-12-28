/** FR-14: tipos del informe consolidado de pruebas eléctricas. */

export type Condition = 'NORMAL' | 'OBSERVACION' | 'PRECAUCION' | 'SEVERO' | 'NO TEST' | 'NO APLICA'

export interface ReportMotorSummary {
  id: string
  motor_key: string
  report_name: string
  asset_id: string | null
  asset_name: string | null
  pages: number[]
  condicion_global: Condition | null
  ejecutados: { offline?: boolean; online?: boolean }
  edited: boolean
  /** Fecha de la prueba más reciente de este motor en el informe. */
  fecha_prueba: string | null
  /** Contradicciones del PDF registradas al leerlo. */
  discrepancias: number
}

export interface ElectricalReport {
  id: string
  unit_code: string
  title: string | null
  report_date: string | null
  /** Nombre visible («Informe año 2026»): automático y editable. */
  name: string | null
  /** Fecha de la prueba más reciente del informe: ordena los informes. */
  test_date: string | null
  original_filename: string
  size_bytes: number
  page_count: number
  extractor: string
  warnings: string[] | null
  uploaded_by: string
  uploaded_at: string
  motors: ReportMotorSummary[]
}

export interface ReportResultListItem {
  id: string
  report_id: string
  report_title: string | null
  report_date: string | null
  report_label: string | null
  test_date: string | null
  uploaded_at: string
  condicion_global: Condition | null
  fecha_offline: string | null
  fecha_online: string | null
  edited: boolean
}

export interface ReportResultList {
  items: ReportResultListItem[]
  total: number
}

export interface SeriesPoint {
  fecha: string | null
  etiqueta: string
  empresa: string | null
  valor: number | null
}

export interface GroupedPoint {
  fecha: string | null
  etiqueta: string
  empresa: string | null
  valores: (number | null)[]
  desbalance?: number | null
}

/** Datos de un motor tal como los devuelve el extractor (todo editable). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ReportData = Record<string, any>

export interface ReportImage {
  clave: string
  titulo: string
  pagina: number
  ancho: number
  alto: number
}

export interface ReportResult {
  id: string
  report_id: string
  asset_id: string | null
  motor_key: string
  report_name: string
  pages: number[]
  images: ReportImage[]
  data: ReportData
  edited: boolean
  row_version: number
  updated_at: string
  report_title: string | null
  report_date: string | null
  report_filename: string
  report_label: string | null
  report_test_date: string | null
}

/** Contradicción del propio PDF: se muestra la medición y se citan las demás copias. */
export interface Discrepancy {
  campo: string
  titulo: string
  valor: unknown
  fuente: string
  otros: { valor: unknown; fuente: string }[]
}

export interface ReportEdit {
  id: string
  path: string
  before: unknown
  after: unknown
  reason: string | null
  actor: string
  created_at: string
}

export interface ReportEditList {
  items: ReportEdit[]
  total: number
}
