import { API_BASE_URL } from '../../services/api'
import type { ApiErrorEnvelope } from '../../types/api'
import { ApiRequestError, request } from '../assets/api'
import type { DocumentItem, DocumentListQuery, DocumentUploadResult } from './types'

const DOCUMENTS = '/api/v1/documents'

interface DocumentFields {
  file: File
  category: string
  title: string
  documentDate: string
  notes: string
}

function documentUrl(id: string): string {
  return `${DOCUMENTS}/${encodeURIComponent(id)}`
}

function uploadError(xhr: XMLHttpRequest): ApiRequestError {
  let envelope: Partial<ApiErrorEnvelope> | null = null
  try {
    envelope = JSON.parse(xhr.responseText) as Partial<ApiErrorEnvelope>
  } catch {
    // Respuesta sin sobre de error.
  }
  return new ApiRequestError(
    xhr.status,
    envelope?.error?.code ?? 'http_error',
    envelope?.error?.message ?? 'No fue posible cargar el archivo.',
    envelope?.error?.details,
  )
}

/** Sin límite de tiempo y con progreso: un original puede pesar hasta 1 GB. */
export function upload<T = DocumentUploadResult>(
  path: string,
  body: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE_URL}${path}`)
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText) as T)
      } else {
        reject(uploadError(xhr))
      }
    }
    xhr.onerror = () =>
      reject(new TypeError('No fue posible contactar la API durante la carga del archivo.'))
    xhr.send(body)
  })
}

/** Ruta de la API del dueño de una carpeta: un motor o un transformador. */
export const assetDocumentsBase = (assetId: string) =>
  `/api/v1/assets/${encodeURIComponent(assetId)}`
export const transformerDocumentsBase = (transformerId: string) =>
  `/api/v1/transformers/${encodeURIComponent(transformerId)}`

export const documentsApi = {
  list: (assetId: string, query: DocumentListQuery, signal?: AbortSignal) =>
    documentsApi.listAt(assetDocumentsBase(assetId), query, signal),
  /** Documentos de una carpeta, dada la ruta de su dueño (`assetDocumentsBase`…). */
  listAt: (base: string, query: DocumentListQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (query.category) params.set('category', query.category)
    if (query.q) params.set('q', query.q)
    if (query.include_archived) params.set('include_archived', 'true')
    const text = params.toString()
    return request<{ items: DocumentItem[]; total: number }>(
      `${base}/documents${text ? `?${text}` : ''}`,
      {},
      signal,
    )
  },
  get: (id: string, signal?: AbortSignal) => request<DocumentItem>(documentUrl(id), {}, signal),
  create: (assetId: string, fields: DocumentFields, onProgress?: (percent: number) => void) =>
    documentsApi.createAt(assetDocumentsBase(assetId), fields, onProgress),
  createAt: (base: string, fields: DocumentFields, onProgress?: (percent: number) => void) => {
    const body = new FormData()
    body.append('file', fields.file)
    body.append('category', fields.category)
    if (fields.title.trim()) body.append('title', fields.title.trim())
    if (fields.documentDate) body.append('document_date', fields.documentDate)
    if (fields.notes.trim()) body.append('notes', fields.notes.trim())
    return upload(`${base}/documents`, body, onProgress)
  },
  addVersion: (id: string, file: File, notes: string, onProgress?: (percent: number) => void) => {
    const body = new FormData()
    body.append('file', file)
    if (notes.trim()) body.append('notes', notes.trim())
    return upload(`${documentUrl(id)}/versions`, body, onProgress)
  },
  rename: (id: string, title: string) =>
    request<DocumentItem>(documentUrl(id), {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),
  archive: (id: string) => request<DocumentItem>(`${documentUrl(id)}/archive`, { method: 'POST' }),
  restore: (id: string) => request<DocumentItem>(`${documentUrl(id)}/restore`, { method: 'POST' }),
  contentUrl: (id: string, version: number, disposition: 'attachment' | 'inline' = 'attachment') =>
    `${API_BASE_URL}${documentUrl(id)}/versions/${version}/content?disposition=${disposition}`,
}
