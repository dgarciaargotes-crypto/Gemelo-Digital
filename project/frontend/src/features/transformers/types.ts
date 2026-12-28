/** Hoja de vida de transformadores (ADR-027). */

export type ParameterGroup = 'fisicoquimico' | 'gases' | 'rogers' | 'dornenburg' | 'furanos'

export interface TransformerParameter {
  key: string
  label: string
  unit: string | null
  group: ParameterGroup
  /** Pestaña (hoja del Excel) donde se muestra. */
  tab: string
  kind: 'number' | 'text'
  /** Se pide al digitar una prueba (las relaciones se calculan). */
  input: boolean
  ratio: [string, string] | null
}

export interface NameplateItem {
  etiqueta: string
  valor: string
}

export interface CriteriaItem {
  grupo: string
  parametro: string
  niveles: { nombre: string; rango: string | null }[]
  fuente: string
}

export interface TransformerImport {
  id: string
  original_filename: string
  workbook_title: string | null
  sample_count: number
  warnings: string[]
  sheet_comments: Record<string, string[]>
  notes: string[][]
  imported_by: string
  imported_at: string
}

export interface TransformerSummary {
  id: string
  code: string
  name: string
  unit_code: string
  nameplate: NameplateItem[]
  sample_count: number
  first_date: string | null
  last_date: string | null
}

export interface TransformerDetail extends TransformerSummary {
  criteria: CriteriaItem[]
  parameters: TransformerParameter[]
  active_import: TransformerImport | null
}

export interface SampleValue {
  parameter: string
  value: number | null
  text: string | null
  note: string | null
  source_ref: string | null
}

export interface Sample {
  id: string
  sample_date: string
  sequence: number
  source: 'excel' | 'manual'
  laboratory: string | null
  report_ref: string | null
  comment: string | null
  created_by: string
  created_at: string
  values: SampleValue[]
}

export interface SampleInput {
  sample_date: string
  laboratory?: string
  report_ref?: string
  comment?: string
  values: { parameter: string; value: number | null; text?: string; note?: string }[]
}

/** Comentario de un tema (hoja del libro). Los del Excel se copian como `app` al importar. */
export interface TransformerComment {
  id: string
  topic: string
  comment_date: string | null
  body: string
  author: string
  /** `app`: escrito o copiado del Excel (se elimina); `muestra`: nota de una prueba digitada. */
  source: 'app' | 'muestra'
  source_ref: string | null
  parameter: string | null
  deletable: boolean
  created_at: string | null
}

export interface CommentInput {
  topic: string
  comment_date: string
  body: string
}
