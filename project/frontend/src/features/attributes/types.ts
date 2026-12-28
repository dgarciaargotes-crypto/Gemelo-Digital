export type AttributeCategory = 'manufacturer' | 'electrical' | 'mechanical' | 'other'
export type AttributeDataType = 'decimal' | 'integer' | 'text' | 'enum' | 'boolean' | 'date'
export type AttributeSource =
  'nameplate' | 'datasheet' | 'manual' | 'drawing' | 'report' | 'field_inspection' | 'other'
export type AttributeReviewStatus = 'pending' | 'verified' | 'rejected'

export interface AttributeDefinition {
  id: string
  key: string
  label: string
  category: AttributeCategory
  data_type: AttributeDataType
  unit: string | null
  allowed_values: string[] | null
  min_value: number | null
  max_value: number | null
  equipment_families: string[] | null
  is_active: boolean
  sort_order: number
  created_at: string
}

export interface AttributeDefinitionInput {
  key: string
  label: string
  category: AttributeCategory
  data_type: AttributeDataType
  unit: string | null
  allowed_values: string[] | null
  min_value: number | null
  max_value: number | null
}

export interface AttributeValue {
  id: string
  value: string | number | boolean
  original_value: string | null
  original_unit: string | null
  source_type: AttributeSource
  source_reference: string
  source_document: { id: string; title: string } | null
  verification_status: AttributeReviewStatus
  recorded_by: string
  recorded_at: string
  verified_by: string | null
  verified_at: string | null
  row_version: number
}

export interface AssetAttribute {
  definition: AttributeDefinition
  current: AttributeValue | null
}

export interface AttributeWrite {
  value: string | number | boolean
  original_value: string | null
  original_unit: string | null
  source_type: AttributeSource
  source_reference: string
  source_document_id: string | null
  version: number | null
  reason: string | null
}

export interface AttributeHistoryEntry {
  id: number
  action: string
  before: { value?: unknown } | null
  after: { value?: unknown }
  reason: string | null
  actor: string
  occurred_at: string
}
