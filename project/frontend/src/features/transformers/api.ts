import { API_BASE_URL } from '../../services/api'
import { ApiRequestError, request } from '../assets/api'
import { filenameFrom } from '../generatedReports/api'
import type {
  CommentInput,
  Sample,
  SampleInput,
  TransformerDetail,
  TransformerImport,
  TransformerComment,
  TransformerSummary,
} from './types'
import { withVisibleParameters } from './visibility'

const UPLOAD_TIMEOUT_MS = 180_000

/** Importación del Excel: el libro puede pesar varios MB. */
/** DELETE con el mensaje de error del backend, si lo hay. */
async function remove(path: string, failure: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    let message = `${failure} (HTTP ${response.status}).`
    try {
      const envelope = (await response.json()) as { error?: { message?: string } }
      message = envelope.error?.message ?? message
    } catch {
      // Respuesta sin sobre de error.
    }
    throw new ApiRequestError(response.status, 'delete_failed', message)
  }
}

async function importWorkbook(transformerId: string, file: File): Promise<TransformerImport> {
  const body = new FormData()
  body.append('file', file)
  const response = await fetch(
    `${API_BASE_URL}/api/v1/transformers/${encodeURIComponent(transformerId)}/imports`,
    {
      method: 'POST',
      body,
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    },
  )
  if (!response.ok) {
    let code = 'http_error'
    let message = `No se pudo importar el libro (HTTP ${response.status}).`
    try {
      const envelope = (await response.json()) as { error?: { code?: string; message?: string } }
      code = envelope.error?.code ?? code
      message = envelope.error?.message ?? message
    } catch {
      // Respuesta sin sobre de error.
    }
    throw new ApiRequestError(response.status, code, message)
  }
  return (await response.json()) as TransformerImport
}

/** Alcance del informe del aceite: variables (vacío = informe completo) y años. */
export interface TransformerReportBody {
  parameters?: string[]
  year_from?: number
  year_to?: number
}

// Un informe completo con veinte gráficas tarda unos segundos en armarse.
const REPORT_TIMEOUT_MS = 180_000

export const transformersApi = {
  /** Genera el informe en PowerPoint y devuelve el archivo con el nombre del servidor. */
  async report(id: string, body: TransformerReportBody) {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/transformers/${encodeURIComponent(id)}/report`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REPORT_TIMEOUT_MS),
      },
    )
    if (!response.ok) {
      let code = 'http_error'
      let message = `No se pudo generar el informe (HTTP ${response.status}).`
      try {
        const envelope = (await response.json()) as { error?: { code?: string; message?: string } }
        code = envelope.error?.code ?? code
        message = envelope.error?.message ?? message
      } catch {
        // Respuesta sin sobre de error.
      }
      throw new ApiRequestError(response.status, code, message)
    }
    return {
      blob: await response.blob(),
      filename: filenameFrom(response.headers.get('Content-Disposition'), 'informe.pptx'),
    }
  },
  list: (signal?: AbortSignal) =>
    request<{ items: TransformerSummary[]; total: number }>('/api/v1/transformers', {}, signal),
  get: (id: string, signal?: AbortSignal) =>
    request<TransformerDetail>(`/api/v1/transformers/${encodeURIComponent(id)}`, {}, signal).then(
      withVisibleParameters,
    ),
  samples: (id: string, signal?: AbortSignal) =>
    request<{ items: Sample[]; total: number }>(
      `/api/v1/transformers/${encodeURIComponent(id)}/samples`,
      {},
      signal,
    ),
  createSample: (id: string, payload: SampleInput) =>
    request<Sample>(`/api/v1/transformers/${encodeURIComponent(id)}/samples`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteSample: (sampleId: string) =>
    remove(
      `/api/v1/transformer-samples/${encodeURIComponent(sampleId)}`,
      'No se pudo eliminar la prueba',
    ),
  comments: (id: string, signal?: AbortSignal) =>
    request<{ items: TransformerComment[]; total: number }>(
      `/api/v1/transformers/${encodeURIComponent(id)}/comments`,
      {},
      signal,
    ),
  createComment: (id: string, payload: CommentInput) =>
    request<TransformerComment>(`/api/v1/transformers/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteComment: (commentId: string) =>
    remove(
      `/api/v1/transformer-comments/${encodeURIComponent(commentId)}`,
      'No se pudo eliminar el comentario',
    ),
  importWorkbook,
  importFileUrl: (importId: string) =>
    `${API_BASE_URL}/api/v1/transformer-imports/${encodeURIComponent(importId)}/file`,
}
