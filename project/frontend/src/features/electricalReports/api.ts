import { API_BASE_URL } from '../../services/api'
import { ApiRequestError, request } from '../assets/api'
import type {
  ElectricalReport,
  ReportEditList,
  ReportResult,
  ReportResultList,
  ReportData,
} from './types'

const UPLOAD_TIMEOUT_MS = 180_000

/** Carga del PDF: el backend lo lee y lo reparte por motor, puede tardar. */
async function upload(unitCode: string, file: File, name?: string): Promise<ElectricalReport> {
  const body = new FormData()
  body.append('file', file)
  if (name?.trim()) body.append('name', name.trim())
  const response = await fetch(
    `${API_BASE_URL}/api/v1/units/${encodeURIComponent(unitCode)}/electrical-reports`,
    {
      method: 'POST',
      body,
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    },
  )
  if (!response.ok) {
    let code = 'http_error'
    let message = `No se pudo cargar el informe (HTTP ${response.status}).`
    try {
      const envelope = (await response.json()) as { error?: { code?: string; message?: string } }
      code = envelope.error?.code ?? code
      message = envelope.error?.message ?? message
    } catch {
      // Respuesta sin sobre de error.
    }
    throw new ApiRequestError(response.status, code, message)
  }
  return (await response.json()) as ElectricalReport
}

export const electricalReportsApi = {
  upload,
  listForUnit: (unitCode: string, signal?: AbortSignal) =>
    request<{ items: ElectricalReport[]; total: number }>(
      `/api/v1/units/${encodeURIComponent(unitCode)}/electrical-reports`,
      {},
      signal,
    ),
  rename: (reportId: string, name: string) =>
    request<ElectricalReport>(`/api/v1/electrical-reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  reprocess: (reportId: string) =>
    request<ElectricalReport>(`/api/v1/electrical-reports/${reportId}/reprocess`, {
      method: 'POST',
    }),
  remove: async (reportId: string) => {
    const response = await fetch(`${API_BASE_URL}/api/v1/electrical-reports/${reportId}`, {
      method: 'DELETE',
    })
    if (!response.ok)
      throw new ApiRequestError(response.status, 'http_error', 'No se pudo eliminar.')
  },
  listForAsset: (assetId: string, signal?: AbortSignal) =>
    request<ReportResultList>(`/api/v1/assets/${assetId}/electrical-report-results`, {}, signal),
  getResult: (resultId: string, signal?: AbortSignal) =>
    request<ReportResult>(`/api/v1/electrical-report-results/${resultId}`, {}, signal),
  updateResult: (resultId: string, data: ReportData, rowVersion: number, reason?: string) =>
    request<ReportResult>(`/api/v1/electrical-report-results/${resultId}`, {
      method: 'PATCH',
      body: JSON.stringify({ data, row_version: rowVersion, reason: reason || null }),
    }),
  restoreResult: (resultId: string) =>
    request<ReportResult>(`/api/v1/electrical-report-results/${resultId}/restore`, {
      method: 'POST',
    }),
  edits: (resultId: string, signal?: AbortSignal) =>
    request<ReportEditList>(`/api/v1/electrical-report-results/${resultId}/edits`, {}, signal),
  imageUrl: (resultId: string, clave: string) =>
    `${API_BASE_URL}/api/v1/electrical-report-results/${resultId}/images/${clave}`,
  fileUrl: (reportId: string, page?: number) =>
    `${API_BASE_URL}/api/v1/electrical-reports/${reportId}/file${page ? `#page=${page}` : ''}`,
}
