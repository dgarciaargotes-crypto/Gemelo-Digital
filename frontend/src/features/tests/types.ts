// Contrato de PRUEBA_MOTOR con el backend (backend/app/schemas/test.py).

export type TestCategory = 'electrical' | 'vibration' | 'thermography' | 'other'
export type TestModality = 'online' | 'offline' | 'not_applicable'
export type ExecutionStatus = 'draft' | 'pending_review' | 'approved' | 'rejected' | 'superseded'
export type ParameterDataType = 'decimal' | 'integer' | 'text' | 'enum' | 'boolean' | 'date'
export type MeasurementOrigin =
  'manual_entry' | 'transcribed_report' | 'extracted_metadata' | 'extracted_parser' | 'calculated'
export type Direction = 'horizontal' | 'vertical' | 'axial'
export type EvidenceRole = 'report' | 'data' | 'photo' | 'thermogram' | 'chart' | 'other'

export interface ParameterDefinition {
  id: string
  test_type_id: string
  code: string
  name: string
  description: string | null
  data_type: ParameterDataType
  quantity: string | null
  default_unit: string | null
  enum_options: string[] | null
  value_kind: 'measured' | 'calculated'
  is_required: boolean
  allows_multiple: boolean
  uses_phase: boolean
  uses_point: boolean
  uses_direction: boolean
  uses_elapsed_time: boolean
  informative_min: string | null
  informative_max: string | null
  technical_reference: string | null
  display_order: number
  status: 'active' | 'inactive'
  series_x_quantity: string | null
  series_x_label: string | null
  series_x_default_unit: string | null
}

export interface TestType {
  id: string
  code: string
  name: string
  category: TestCategory
  modality: TestModality
  description: string | null
  status: 'active' | 'inactive'
  validation_status: 'pending' | 'validated'
  config_version: number
  row_version: number
  created_at: string
  updated_at: string
  parameters: ParameterDefinition[]
}

export interface UnitOption {
  symbol: string
  name: string
  family: string
  convertible: boolean
}

export interface Quantity {
  code: string
  name: string
  units: UnitOption[]
}

export interface TestTypeBrief {
  id: string
  code: string
  name: string
  category: TestCategory
  modality: TestModality
}

export interface ExecutionSummary {
  id: string
  asset_id: string
  test_type: TestTypeBrief
  executed_at: string
  modality: TestModality
  status: ExecutionStatus
  revision_number: number
  revision_group_id: string
  responsible_name: string
  reviewer_name: string | null
  self_review: boolean
  measurement_count: number
  series_count: number
  is_official: boolean
  created_at: string
  updated_at: string
}

export interface SourceDocument {
  document_id: string
  version_id: string
  version_number: number
  title: string
  original_filename: string
}

export interface Measurement {
  id: string
  execution_id: string
  parameter_definition_id: string
  parameter_code: string
  parameter_name: string
  data_type: ParameterDataType
  quantity: string | null
  value_kind: 'measured' | 'calculated'
  value: string | number | boolean | null
  raw_value: string
  raw_unit: string | null
  unit: string | null
  normalized_value: string | null
  normalized_unit: string | null
  phase: string | null
  measurement_point: string | null
  direction: Direction | null
  elapsed_seconds: string | null
  measured_at: string | null
  origin: MeasurementOrigin
  source_reference: string | null
  source_locator: string | null
  source_document: SourceDocument | null
  formula: string | null
  inputs: { role: string; input_measurement_id: string }[]
  notes: string | null
  out_of_informative_range: boolean
  status: 'active' | 'voided'
  void_reason: string | null
  sequence: number
  created_by: string
  created_at: string
  updated_at: string
}

export interface Evidence {
  id: string
  document_id: string
  document_title: string
  document_category: string
  document_status: string
  version_id: string
  version_number: number
  original_filename: string
  mime_type: string
  size_bytes: number
  sha256: string
  role: EvidenceRole
  description: string | null
  status: 'active' | 'voided'
  void_reason: string | null
  created_by: string
  created_at: string
}

export interface Series {
  id: string
  execution_id: string
  parameter_code: string
  parameter_name: string
  x_label: string | null
  x_quantity: string
  y_quantity: string
  label: string | null
  phase: string | null
  measurement_point: string | null
  direction: Direction | null
  x_unit: string
  y_unit: string
  point_count: number
  origin: MeasurementOrigin
  source_reference: string | null
  source_locator: string | null
  source_document: SourceDocument | null
  notes: string | null
  status: 'active' | 'voided'
  void_reason: string | null
  created_by: string
  created_at: string
}

export interface SeriesPoint {
  position: number
  x: string
  y: string
  x_raw: string
  y_raw: string
  elapsed_seconds: string | null
}

export interface SeriesDetail extends Series {
  points: SeriesPoint[]
}

export type ThermalStatus =
  'common_image' | 'radiometric_detected_not_decoded' | 'radiometric_decoded' | 'unknown_format'

export interface ThermalItem {
  id: number
  field: string
  label: string
  value: string
  unit: string | null
  target: string
  source_locator: string
  confidence: string
  note: string | null
  status: 'pending' | 'accepted' | 'rejected'
  measurement_id: string | null
  reviewed_by_name: string | null
  review_reason: string | null
  reviewed_at: string | null
}

export interface ThermalPoint {
  id: number
  label: string
  x_ratio: string
  y_ratio: string
  description: string | null
  status: 'active' | 'voided'
  void_reason: string | null
}

export interface ThermalImage {
  id: string
  evidence_id: string
  document_id: string
  version_number: number
  original_filename: string
  mime_type: string
  sha256: string
  status: ThermalStatus
  image_format: string
  manufacturer: string | null
  camera_model: string | null
  camera_serial: string | null
  captured_at_local: string | null
  width: number | null
  height: number | null
  thermal_width: number | null
  thermal_height: number | null
  decoder: string
  notes: string[]
  raw_metadata: Record<string, unknown>
  title: string | null
  inspected_point: string | null
  description: string | null
  created_at: string
  items: ThermalItem[]
  points: ThermalPoint[]
}

export interface RevisionLink {
  id: string
  revision_number: number
  status: ExecutionStatus
  executed_at: string
  created_at: string
}

export interface ExecutionDetail extends ExecutionSummary {
  asset: { id: string; name: string; plant_tag: string | null; unit_code: string }
  test_type_config_version: number
  supersedes_id: string | null
  superseded_by_id: string | null
  revision_reason: string | null
  responsible_role: string | null
  recorded_by_name: string | null
  instrument_name: string | null
  instrument_model: string | null
  instrument_serial: string | null
  instrument_calibration_date: string | null
  procedure: string | null
  operating_condition: string | null
  ambient_temperature_value: string | null
  ambient_temperature_unit: string | null
  relative_humidity_pct: string | null
  load_value: string | null
  load_unit: string | null
  observations: string | null
  submitted_at: string | null
  reviewed_at: string | null
  review_note: string | null
  created_by: string
  row_version: number
  missing_required: string[]
  measurements: Measurement[]
  evidence: Evidence[]
  series: Series[]
  thermal_images: ThermalImage[]
  revisions: RevisionLink[]
}

export interface ExecutionList {
  items: ExecutionSummary[]
  total: number
  page: number
  page_size: number
}

export interface ExecutionQuery {
  category?: TestCategory | ''
  modality?: TestModality | ''
  status?: ExecutionStatus[]
  test_type_id?: string
  date_from?: string
  date_to?: string
  responsible?: string
  include_superseded?: boolean
  order?: 'asc' | 'desc'
  page?: number
  page_size?: number
}

export interface ExecutionFields {
  executed_at?: string
  responsible_name?: string
  responsible_role?: string | null
  recorded_by_name?: string | null
  instrument_name?: string | null
  instrument_model?: string | null
  instrument_serial?: string | null
  instrument_calibration_date?: string | null
  procedure?: string | null
  operating_condition?: string | null
  ambient_temperature_value?: string | null
  ambient_temperature_unit?: string | null
  relative_humidity_pct?: string | null
  load_value?: string | null
  load_unit?: string | null
  observations?: string | null
}

export interface MeasurementInput {
  parameter_code: string
  value: string | boolean
  raw_value?: string | null
  unit?: string | null
  phase?: string | null
  measurement_point?: string | null
  direction?: Direction | null
  elapsed_seconds?: string | null
  origin?: 'manual_entry' | 'transcribed_report'
  source_reference?: string | null
  source_locator?: string | null
  source_document_id?: string | null
  notes?: string | null
}

export interface SeriesInput {
  parameter_code: string
  label?: string | null
  phase?: string | null
  measurement_point?: string | null
  direction?: Direction | null
  x_unit: string
  y_unit: string
  origin?: 'manual_entry' | 'transcribed_report'
  source_reference?: string | null
  source_locator?: string | null
  source_document_id?: string | null
  notes?: string | null
  points: { x: string; y: string; elapsed_seconds?: string | null }[]
}

export interface EvidenceCheck {
  evidence_id: string
  document_id: string
  version_number: number
  ok: boolean
  code: string
  message: string
}

export interface HistoryEvent {
  id: number
  action: string
  actor: string
  occurred_at: string
  changes: Record<string, unknown> | null
}

export interface MeasurementChange {
  id: number
  measurement_id: string
  execution_id: string
  action: string
  previous_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  reason: string | null
  responsible_name: string | null
  actor: string
  changed_at: string
}

export interface ExecutionHistory {
  events: HistoryEvent[]
  measurement_changes: MeasurementChange[]
}
