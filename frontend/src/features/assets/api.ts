import { API_BASE_URL } from '../../services/api'
import type { ApiErrorEnvelope } from '../../types/api'
import type {
  AssetAlias,
  AssetDetail,
  AssetListQuery,
  AssetListResponse,
  AssetSummary,
  AssetWritable,
  Asset,
  AuditEvent,
  ImportBatch,
  ImportConfirmResponse,
} from './types'

const ASSETS = '/api/v1/assets'
const IMPORTS = `${ASSETS}/imports`
const REQUEST_TIMEOUT_MS = 15_000

/** Error de la API con el código y los detalles del sobre estándar del backend. */
export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
    this.details = details
  }
}

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
  signal?: AbortSignal,
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    signal: withTimeout(signal),
  })
  if (!response.ok) {
    let envelope: Partial<ApiErrorEnvelope> | null = null
    try {
      envelope = (await response.json()) as Partial<ApiErrorEnvelope>
    } catch {
      // Respuesta sin sobre de error.
    }
    throw new ApiRequestError(
      response.status,
      envelope?.error?.code ?? 'http_error',
      envelope?.error?.message ?? `La API respondió con estado ${response.status}.`,
      envelope?.error?.details,
    )
  }
  return (await response.json()) as T
}

function toQuery(params: AssetListQuery): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const assetsApi = {
  list: (query: AssetListQuery, signal?: AbortSignal) =>
    request<AssetListResponse>(`${ASSETS}${toQuery(query)}`, {}, signal),
  summary: (signal?: AbortSignal) => request<AssetSummary>(`${ASSETS}/summary`, {}, signal),
  get: (id: string, signal?: AbortSignal) =>
    request<AssetDetail>(`${ASSETS}/${encodeURIComponent(id)}`, {}, signal),
  audit: (id: string, signal?: AbortSignal) =>
    request<{ items: AuditEvent[]; total: number }>(
      `${ASSETS}/${encodeURIComponent(id)}/audit`,
      {},
      signal,
    ),
  create: (payload: AssetWritable) =>
    request<Asset>(ASSETS, { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Partial<AssetWritable> & { version: number }) =>
    request<Asset>(`${ASSETS}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  retire: (id: string, version: number, reason: string) =>
    request<Asset>(`${ASSETS}/${encodeURIComponent(id)}/retire`, {
      method: 'POST',
      body: JSON.stringify({ version, reason }),
    }),
  replace: (
    id: string,
    newAsset: AssetWritable,
    reason: string | null,
    replacedAt: string | null,
  ) =>
    request<{ predecessor: Asset; successor: Asset; replacement_id: string; replaced_at: string }>(
      `${ASSETS}/${encodeURIComponent(id)}/replacement`,
      {
        method: 'POST',
        body: JSON.stringify({ new_asset: newAsset, reason, replaced_at: replacedAt }),
      },
    ),
  addAlias: (id: string, value: string, aliasType: string, source: string | null) =>
    request<AssetAlias>(`${ASSETS}/${encodeURIComponent(id)}/aliases`, {
      method: 'POST',
      body: JSON.stringify({ value, alias_type: aliasType, source }),
    }),
  setAliasStatus: (id: string, aliasId: string, status: AssetAlias['status']) =>
    request<AssetAlias>(
      `${ASSETS}/${encodeURIComponent(id)}/aliases/${encodeURIComponent(aliasId)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
    ),
}

export const importsApi = {
  templateUrl: (format: 'csv' | 'xlsx') => `${API_BASE_URL}${IMPORTS}/template?format=${format}`,
  upload: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<ImportBatch>(IMPORTS, { method: 'POST', body })
  },
  get: (batchId: string) => request<ImportBatch>(`${IMPORTS}/${encodeURIComponent(batchId)}`),
  updateRow: (
    batchId: string,
    rowId: string,
    patch: { include?: boolean; values?: Record<string, string | null> },
  ) =>
    request<ImportBatch>(
      `${IMPORTS}/${encodeURIComponent(batchId)}/rows/${encodeURIComponent(rowId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    ),
  confirm: (batchId: string) =>
    request<ImportConfirmResponse>(`${IMPORTS}/${encodeURIComponent(batchId)}/confirm`, {
      method: 'POST',
    }),
  cancel: (batchId: string) =>
    request<ImportBatch>(`${IMPORTS}/${encodeURIComponent(batchId)}/cancel`, { method: 'POST' }),
}
