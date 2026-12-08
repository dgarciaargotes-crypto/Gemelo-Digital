import { API_BASE_URL } from '../../services/api'
import { ApiRequestError } from '../assets/api'
import type { NormativeFile, NormativeFileKind } from '../evaluations/types'

const API = `${API_BASE_URL}/api/v1`
const UPLOAD_TIMEOUT_MS = 600_000

async function failure(response: Response, fallback: string): Promise<never> {
  let code = 'http_error'
  let message = fallback
  try {
    const envelope = (await response.json()) as { error?: { code?: string; message?: string } }
    code = envelope.error?.code ?? code
    message = envelope.error?.message ?? message
  } catch {
    // Respuesta sin sobre de error.
  }
  throw new ApiRequestError(response.status, code, message)
}

/** PDF de las normas (sección «Normativas»). */
export const normativesApi = {
  async attach(
    referenceId: string,
    file: File,
    kind: NormativeFileKind,
    title?: string,
  ): Promise<NormativeFile> {
    const body = new FormData()
    body.append('file', file)
    body.append('kind', kind)
    if (title?.trim()) body.append('title', title.trim())
    const response = await fetch(
      `${API}/normative-references/${encodeURIComponent(referenceId)}/files`,
      {
        method: 'POST',
        body,
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      },
    )
    if (!response.ok)
      await failure(response, `No se pudo adjuntar el PDF (HTTP ${response.status}).`)
    return (await response.json()) as NormativeFile
  },

  async remove(fileId: string): Promise<void> {
    const response = await fetch(`${API}/normative-files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    })
    if (!response.ok) await failure(response, 'No se pudo quitar el PDF.')
  },

  contentUrl: (fileId: string, download = false) =>
    `${API}/normative-files/${encodeURIComponent(fileId)}/content${download ? '?download=true' : ''}`,
}
