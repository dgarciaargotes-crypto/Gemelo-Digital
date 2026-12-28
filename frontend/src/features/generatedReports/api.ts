import { API_BASE_URL } from '../../services/api'
import { ApiRequestError, request } from '../assets/api'

export type ReportKind = 'electrical' | 'vibration'

export interface ReportCandidate {
  asset_id: string
  name: string
  /** Eléctricas: condición global declarada. Vibraciones: alarma máxima del software. */
  level: string | null
  /** Eléctricas: condición del listado 7.1 cuando contradice la de la sección 8. */
  conflict_level?: string | null
  test_date: string | null
  source: string | null
}

export interface ReportCampaign {
  report_id: string
  name: string | null
  test_date: string | null
}

export interface CandidateList {
  items: ReportCandidate[]
  campaigns: ReportCampaign[]
}

export interface GenerateBody {
  /** Vacío o ausente: toda la unidad. */
  asset_ids?: string[]
  levels: string[]
  /** Solo eléctricas: campaña concreta; ausente = prueba más reciente de cada motor. */
  report_id?: string
  /** «Observaciones y análisis»: recuadro en blanco (own) o texto de la contratista. */
  comments?: 'own' | 'contractor'
}

// Un informe con decenas de espectros tarda unos segundos en armarse.
const GENERATE_TIMEOUT_MS = 180_000

export function filenameFrom(header: string | null, fallback: string): string {
  if (!header) return fallback
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (utf8) return decodeURIComponent(utf8[1])
  const plain = /filename="([^"]+)"/i.exec(header)
  return plain ? plain[1] : fallback
}

export const generatedReportsApi = {
  candidates: (unitCode: string, kind: ReportKind, reportId?: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ kind })
    if (reportId) params.set('report_id', reportId)
    return request<CandidateList>(
      `/api/v1/units/${encodeURIComponent(unitCode)}/generated-reports/candidates?${params}`,
      {},
      signal,
    )
  },

  /** Genera el PowerPoint y devuelve el archivo con el nombre que propone el servidor. */
  async generate(unitCode: string, kind: ReportKind, body: GenerateBody) {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/units/${encodeURIComponent(unitCode)}/generated-reports/${kind}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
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
    const blob = await response.blob()
    return {
      blob,
      filename: filenameFrom(response.headers.get('Content-Disposition'), 'informe.pptx'),
    }
  },
}

/** Descarga un archivo generado en el navegador. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
