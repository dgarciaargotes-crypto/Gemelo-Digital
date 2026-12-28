export type DocumentCategory =
  | 'nameplate'
  | 'datasheet'
  | 'manual'
  | 'dimensional_drawing'
  | 'electrical_drawing'
  | 'schematic'
  | 'photo'
  | 'technical_report'
  | 'test_report'
  | 'test_data'
  | 'thermogram'
  | 'chart'
  | 'other'

export interface DocumentVersion {
  id: string
  version_number: number
  original_filename: string
  mime_type: string
  extension: string
  size_bytes: number
  sha256: string
  uploaded_by: string
  uploaded_at: string
  notes: string | null
}

export interface DocumentItem {
  id: string
  /** Dueño de la carpeta: un motor o un transformador auxiliar. */
  asset_id: string | null
  transformer_id?: string | null
  category: DocumentCategory
  title: string
  document_date: string | null
  status: 'active' | 'archived'
  created_by: string
  created_at: string
  updated_at: string
  current_version: DocumentVersion
  versions: DocumentVersion[]
}

export interface DocumentUploadResult {
  document: DocumentItem
  warnings: string[]
}

export interface DocumentListQuery {
  category?: string
  q?: string
  include_archived?: boolean
}
