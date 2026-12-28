import type {
  ExecutionStatus,
  SourceDocument,
  TestCategory,
  TestModality,
  TestTypeBrief,
} from '../tests/types'

export type EvaluationSource = 'engineer' | 'contractor_report' | 'rule'

export type NormativeValidation =
  'referencia_pendiente' | 'verificada' | 'aprobada_para_uso' | 'suspendida' | 'obsoleta'

export interface NormativeReference {
  id: string
  organization: string
  code: string
  title: string
  edition: string | null
  year: number | null
  test_category: TestCategory | null
  scope: string | null
  applicable_clause: string | null
  source_document: string | null
  validation_status: NormativeValidation
  validation_note: string | null
  validated_by: string | null
  validated_at: string | null
  /** Estado de la edición en el catálogo del organismo (sección «Normativas»). */
  edition_status?: EditionStatus | null
  /** Dónde se usa la norma: informes que la citan, indicación del usuario. */
  usage_note?: string | null
  status: 'active' | 'inactive'
  row_version: number
  created_at: string
  updated_at: string
  /** PDF vigentes de la norma. */
  files?: NormativeFile[]
}

export type EditionStatus = 'vigente' | 'reemplazada' | 'retirada' | 'por_verificar'

export type NormativeFileKind = 'vista_previa' | 'norma_completa' | 'otro'

export interface NormativeFile {
  id: string
  reference_id: string
  kind: NormativeFileKind
  title: string
  original_filename: string
  size_bytes: number
  sha256: string
  page_count: number | null
  source_url: string | null
  uploaded_by: string
  uploaded_at: string
}

export interface NewNormativeReference {
  organization: string
  code: string
  title: string
  edition?: string | null
  year?: number | null
  test_category?: TestCategory | null
  scope?: string | null
  applicable_clause?: string | null
  source_document?: string | null
}

export interface NormativeReferenceChanges {
  version: number
  validation_status?: NormativeValidation
  validated_by?: string | null
  validation_note?: string | null
  status?: 'active' | 'inactive'
}

export interface Classification {
  id: string
  code: string
  name: string
  description: string | null
  severity_order: number
  is_condition: boolean
  status: 'active' | 'inactive'
  row_version: number
}

export interface NewClassification {
  code: string
  name: string
  description?: string | null
  severity_order?: number
  is_condition?: boolean
}

export interface EvaluationReference {
  reference_id: string
  organization: string
  code: string
  title: string
  edition: string | null
  year: number | null
  validation_status: NormativeValidation
  clause: string | null
  note: string | null
}

export interface Evaluation {
  id: string
  execution_id: string
  asset_id: string
  execution: {
    id: string
    test_type: TestTypeBrief
    executed_at: string
    modality: TestModality
    status: ExecutionStatus
    revision_number: number
  }
  source_kind: EvaluationSource
  classification: Classification | null
  result: string
  findings: string | null
  observations: string | null
  justification: string | null
  recommendations: string | null
  evaluator_name: string
  evaluator_role: string | null
  evaluated_at: string
  reported_by_organization: string | null
  source_document: SourceDocument | null
  source_locator: string | null
  references: EvaluationReference[]
  status: 'active' | 'voided'
  void_reason: string | null
  voided_by_name: string | null
  voided_at: string | null
  replaces_id: string | null
  replaced_by_id: string | null
  created_by: string
  created_at: string
}

export interface NewEvaluation {
  source_kind: 'engineer' | 'contractor_report'
  classification_id?: string | null
  result: string
  findings?: string | null
  observations?: string | null
  justification?: string | null
  recommendations?: string | null
  evaluator_name: string
  evaluator_role?: string | null
  evaluated_at?: string | null
  reported_by_organization?: string | null
  source_document_id?: string | null
  source_locator?: string | null
  references: { reference_id: string; clause?: string | null; note?: string | null }[]
}

export interface EvaluationList {
  items: Evaluation[]
  total: number
  page: number
  page_size: number
}

export interface EvaluationQuery {
  category?: TestCategory | ''
  classification_id?: string
  source_kind?: EvaluationSource | ''
  evaluator?: string
  date_from?: string
  date_to?: string
  include_voided?: boolean
}

export type TimelineKind =
  | 'test_executed'
  | 'registered'
  | 'revision_registered'
  | 'submitted'
  | 'returned_to_draft'
  | 'approved'
  | 'rejected'
  | 'superseded'
  | 'evaluation_registered'
  | 'evaluation_voided'

export interface TimelineEvent {
  id: string
  occurred_at: string
  kind: TimelineKind
  execution_id: string
  evaluation_id: string | null
  test_type: TestTypeBrief
  modality: TestModality
  execution_status: ExecutionStatus
  revision_number: number
  actor_name: string | null
  summary: string | null
  classification: Classification | null
  source_kind: EvaluationSource | null
  details: Record<string, unknown> | null
}

export interface TimelineList {
  items: TimelineEvent[]
  total: number
  page: number
  page_size: number
}

export interface TimelineQuery {
  category?: TestCategory | ''
  kinds?: TimelineKind[]
  date_from?: string
  date_to?: string
  order?: 'asc' | 'desc'
}

/** Clasificación vigente de un motor para un tipo de prueba (señal en la unidad). */
export interface UnitTestCondition {
  asset_id: string
  category: 'vibration' | 'thermography'
  classification: Classification
  executed_at: string
  source_kind: 'engineer' | 'contractor_report' | 'rule'
  evaluation_id: string
  execution_id: string
}
