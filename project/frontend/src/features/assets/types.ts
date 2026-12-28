import type { Unit } from '../../types/api'

export type AssetStatus = 'in_service' | 'out_of_service' | 'maintenance' | 'reserve' | 'retired'
export type VerificationStatus = 'pending' | 'partial' | 'verified' | 'rejected'
export type AliasStatus = 'pending' | 'verified' | 'rejected'

export interface Asset {
  id: string
  unit: Unit
  name: string
  equipment_family: string | null
  plant_tag: string | null
  import_key: string | null
  manufacturer: string | null
  model: string | null
  serial_number: string | null
  manufacturing_year: number | null
  location: string | null
  description: string | null
  notes: string | null
  rated_power_kw: number | null
  rated_voltage_v: number | null
  rated_current_a: number | null
  frequency_hz: number | null
  rated_speed_rpm: number | null
  power_factor: number | null
  status: AssetStatus | null
  verification_status: VerificationStatus
  retired_at: string | null
  retirement_reason: string | null
  row_version: number
  created_at: string
  updated_at: string
}

export interface AssetLink {
  id: string
  name: string
  plant_tag: string | null
  status: AssetStatus | null
}

export interface AssetAlias {
  id: string
  value: string
  alias_type: string
  source: string | null
  notes: string | null
  status: AliasStatus
  verified_by: string | null
  verified_at: string | null
  created_at: string
}

export interface AssetDetail extends Asset {
  aliases: AssetAlias[]
  predecessor: AssetLink | null
  successor: AssetLink | null
}

export interface AssetListResponse {
  items: Asset[]
  page: number
  page_size: number
  total: number
  pages: number
}

export interface AssetSummary {
  total: number
  by_unit: { code: string; name: string; count: number }[]
  by_status: { status: AssetStatus | null; count: number }[]
}

export interface AuditEvent {
  id: number
  entity_type: string
  entity_id: string
  action: string
  actor: string
  occurred_at: string
  changes: Record<string, unknown> | null
}

/** Campos editables del motor, tal como los acepta la API. */
export interface AssetWritable {
  unit_code: string
  name: string
  equipment_family: string | null
  plant_tag: string | null
  manufacturer: string | null
  model: string | null
  serial_number: string | null
  manufacturing_year: number | null
  location: string | null
  description: string | null
  notes: string | null
  rated_power_kw: number | null
  rated_voltage_v: number | null
  rated_current_a: number | null
  frequency_hz: number | null
  rated_speed_rpm: number | null
  power_factor: number | null
  status: Exclude<AssetStatus, 'retired'> | null
}

export interface AssetListQuery {
  q?: string
  unit?: string
  status?: string
  verification_status?: string
  manufacturer?: string
  location?: string
  equipment_family?: string
  has_plant_tag?: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
}

export type ImportRowStatus = 'valid' | 'invalid' | 'duplicate' | 'imported'

export interface ImportRowError {
  field: string | null
  code: string
  message: string
}

export interface ImportRow {
  id: string
  row_number: number
  sheet_name: string | null
  raw_data: Record<string, string>
  normalized_data: Record<string, unknown> | null
  status: ImportRowStatus
  include: boolean
  errors: ImportRowError[]
  duplicate_kind: string | null
  duplicate_asset_id: string | null
  asset_id: string | null
}

export interface ImportBatch {
  id: string
  original_filename: string
  file_sha256: string
  size_bytes: number
  content_type: string | null
  status: 'preview_ready' | 'confirmed' | 'cancelled' | 'failed'
  total_rows: number
  valid_rows: number
  invalid_rows: number
  duplicate_rows: number
  imported_rows: number
  excluded_rows: number
  warnings: string[] | null
  summary: Record<string, unknown> | null
  created_at: string
  confirmed_at: string | null
  rows: ImportRow[]
}

export interface ImportConfirmResponse {
  batch: ImportBatch
  created_assets: Asset[]
}
