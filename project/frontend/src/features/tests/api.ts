import { request } from '../assets/api'
import { upload } from '../documents/api'
import type {
  EvidenceCheck,
  EvidenceRole,
  ExecutionDetail,
  ExecutionFields,
  ExecutionHistory,
  ExecutionList,
  ExecutionQuery,
  MeasurementInput,
  ParameterDefinition,
  Quantity,
  SeriesDetail,
  SeriesInput,
  TestCategory,
  TestModality,
  TestType,
} from './types'

const API = '/api/v1'
const enc = encodeURIComponent

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) })
}

function patch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'PATCH', body: JSON.stringify(body) })
}

export interface NewTestType {
  code: string
  name: string
  category: TestCategory
  modality: TestModality
  description?: string | null
}

export interface NewParameter {
  code: string
  name: string
  data_type: ParameterDefinition['data_type']
  quantity?: string | null
  default_unit?: string | null
  enum_options?: string[] | null
  value_kind?: 'measured' | 'calculated'
  is_required?: boolean
  allows_multiple?: boolean
  uses_phase?: boolean
  uses_point?: boolean
  uses_direction?: boolean
  uses_elapsed_time?: boolean
  series_x_quantity?: string | null
  series_x_label?: string | null
  series_x_default_unit?: string | null
  technical_reference?: string | null
  description?: string | null
}

export const testsApi = {
  types: (signal?: AbortSignal) => request<TestType[]>(`${API}/test-types`, {}, signal),
  units: (signal?: AbortSignal) => request<Quantity[]>(`${API}/measurement-units`, {}, signal),
  createType: (body: NewTestType) => post<TestType>(`${API}/test-types`, body),
  updateType: (
    id: string,
    body: {
      version: number
      name?: string
      status?: 'active' | 'inactive'
      validation_status?: 'pending' | 'validated'
    },
  ) => patch<TestType>(`${API}/test-types/${enc(id)}`, body),
  addParameter: (typeId: string, body: NewParameter) =>
    post<ParameterDefinition>(`${API}/test-types/${enc(typeId)}/parameters`, body),

  list: (assetId: string, query: ExecutionQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (query.category) params.set('category', query.category)
    if (query.modality) params.set('modality', query.modality)
    if (query.test_type_id) params.set('test_type_id', query.test_type_id)
    for (const status of query.status ?? []) params.append('status', status)
    if (query.date_from) params.set('date_from', query.date_from)
    if (query.date_to) params.set('date_to', query.date_to)
    if (query.responsible) params.set('responsible', query.responsible)
    if (query.include_superseded === false) params.set('include_superseded', 'false')
    if (query.order) params.set('order', query.order)
    params.set('page', String(query.page ?? 1))
    params.set('page_size', String(query.page_size ?? 50))
    return request<ExecutionList>(
      `${API}/assets/${enc(assetId)}/test-executions?${params.toString()}`,
      {},
      signal,
    )
  },
  create: (assetId: string, body: ExecutionFields & { test_type_id: string }) =>
    post<ExecutionDetail>(`${API}/assets/${enc(assetId)}/test-executions`, body),
  get: (id: string, signal?: AbortSignal) =>
    request<ExecutionDetail>(`${API}/test-executions/${enc(id)}`, {}, signal),
  update: (id: string, version: number, fields: ExecutionFields) =>
    patch<ExecutionDetail>(`${API}/test-executions/${enc(id)}`, { version, ...fields }),
  history: (id: string, signal?: AbortSignal) =>
    request<ExecutionHistory>(`${API}/test-executions/${enc(id)}/history`, {}, signal),

  addMeasurements: (id: string, version: number, measurements: MeasurementInput[]) =>
    post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/measurements`, {
      version,
      measurements,
    }),
  correctMeasurement: (
    measurementId: string,
    body: { version: number; reason: string; responsible_name: string } & Partial<MeasurementInput>,
  ) => patch<ExecutionDetail>(`${API}/test-measurements/${enc(measurementId)}`, body),
  voidMeasurement: (
    measurementId: string,
    body: { version: number; reason: string; responsible_name: string },
  ) => post<ExecutionDetail>(`${API}/test-measurements/${enc(measurementId)}/void`, body),
  calculate: (
    id: string,
    body: {
      version: number
      calculation: 'PI' | 'DAR'
      phase?: string | null
      numerator_seconds?: string | null
      denominator_seconds?: string | null
    },
  ) => post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/calculations`, body),

  addSeries: (id: string, version: number, series: SeriesInput) =>
    post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/series`, { version, ...series }),
  series: (seriesId: string, signal?: AbortSignal) =>
    request<SeriesDetail>(`${API}/test-series/${enc(seriesId)}`, {}, signal),
  voidSeries: (
    seriesId: string,
    body: { version: number; reason: string; responsible_name: string },
  ) => post<ExecutionDetail>(`${API}/test-series/${enc(seriesId)}/void`, body),

  linkEvidence: (
    id: string,
    body: { version: number; document_id: string; role: EvidenceRole; description?: string | null },
  ) => post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/evidence`, body),
  uploadEvidence: (
    id: string,
    fields: {
      version: number
      file: File
      role: EvidenceRole
      category: string
      title: string
      description: string
    },
    onProgress?: (percent: number) => void,
  ) => {
    const body = new FormData()
    body.append('file', fields.file)
    body.append('version', String(fields.version))
    body.append('role', fields.role)
    body.append('category', fields.category)
    if (fields.title.trim()) body.append('title', fields.title.trim())
    if (fields.description.trim()) body.append('description', fields.description.trim())
    return upload<ExecutionDetail>(
      `${API}/test-executions/${enc(id)}/evidence/upload`,
      body,
      onProgress,
    )
  },
  voidEvidence: (
    evidenceId: string,
    body: { version: number; reason: string; responsible_name: string },
  ) => post<ExecutionDetail>(`${API}/test-evidence/${enc(evidenceId)}/void`, body),
  verifyEvidence: (id: string) =>
    request<{ all_ok: boolean; checked: number; items: EvidenceCheck[] }>(
      `${API}/test-executions/${enc(id)}/evidence/verify`,
    ),

  analyzeImage: (
    id: string,
    body: {
      version: number
      evidence_id: string
      title?: string | null
      inspected_point?: string | null
      description?: string | null
    },
  ) => post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/thermal-images`, body),
  acceptItem: (itemId: number, version: number, reviewer_name: string) =>
    post<ExecutionDetail>(`${API}/thermal-items/${itemId}/accept`, { version, reviewer_name }),
  rejectItem: (itemId: number, version: number, reviewer_name: string, reason: string) =>
    post<ExecutionDetail>(`${API}/thermal-items/${itemId}/reject`, {
      version,
      reviewer_name,
      reason,
    }),
  addPoint: (
    analysisId: string,
    body: { version: number; label: string; x: string; y: string; description?: string | null },
  ) => post<ExecutionDetail>(`${API}/thermal-images/${enc(analysisId)}/points`, body),
  voidPoint: (pointId: number, version: number, reason: string) =>
    post<ExecutionDetail>(`${API}/thermal-points/${pointId}/void`, { version, reason }),
  importCsv: (
    id: string,
    body: {
      version: number
      evidence_id: string
      parameter_code: string
      x_column: string
      y_column: string
      x_unit: string
      y_unit: string
      phase?: string | null
      measurement_point?: string | null
      direction?: string | null
    },
  ) => post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/series/from-csv`, body),

  submit: (id: string, version: number) =>
    post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/submit`, { version }),
  returnToDraft: (id: string, version: number, reason: string) =>
    post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/return-to-draft`, {
      version,
      reason,
    }),
  approve: (id: string, version: number, reviewer_name: string, note: string) =>
    post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/approve`, {
      version,
      reviewer_name,
      note: note.trim() || null,
    }),
  reject: (id: string, version: number, reviewer_name: string, reason: string) =>
    post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/reject`, {
      version,
      reviewer_name,
      reason,
    }),
  revise: (id: string, version: number, reason: string, requested_by_name: string) =>
    post<ExecutionDetail>(`${API}/test-executions/${enc(id)}/revisions`, {
      version,
      reason,
      requested_by_name,
    }),
}
