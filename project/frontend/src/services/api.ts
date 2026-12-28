import type { ApiErrorEnvelope, HealthResponse, Unit } from '../types/api'

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() ?? ''
export const API_BASE_URL = configuredBaseUrl.replace(/\/+$/, '')

const configuredDocsUrl = import.meta.env.VITE_API_DOCS_URL?.trim()
export const API_DOCS_URL =
  configuredDocsUrl || (API_BASE_URL ? `${API_BASE_URL}/docs` : 'http://127.0.0.1:8000/docs')

export const API_BASE_LABEL = API_BASE_URL || 'Ruta relativa (/health, /api)'
export const HEALTH_ENDPOINT = '/health'
export const UNITS_ENDPOINT = '/api/v1/units'

const REQUEST_TIMEOUT_MS = 8_000

function toUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as Partial<ApiErrorEnvelope>
    const message = body?.error?.message
    if (typeof message === 'string' && message.trim()) return message
  } catch {
    // La respuesta no contiene un sobre de error válido.
  }
  return `La API respondió con estado ${response.status}.`
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(toUrl(HEALTH_ENDPOINT), {
    headers: { Accept: 'application/json' },
    signal: withTimeout(signal),
  })

  if (response.status === 200 || response.status === 503) {
    return (await response.json()) as HealthResponse
  }

  throw new Error(await readErrorMessage(response))
}

export async function getUnits(signal?: AbortSignal): Promise<Unit[]> {
  const response = await fetch(toUrl(UNITS_ENDPOINT), {
    headers: { Accept: 'application/json' },
    signal: withTimeout(signal),
  })

  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }

  const data: unknown = await response.json()
  if (!Array.isArray(data)) {
    throw new Error('La API devolvió un formato inesperado para las unidades.')
  }

  return data as Unit[]
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  )
}

export function getErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const name = 'name' in error && typeof error.name === 'string' ? error.name : ''
    const message = 'message' in error && typeof error.message === 'string' ? error.message : ''

    if (name === 'TimeoutError') {
      return 'La API no respondió dentro del tiempo esperado (8 s).'
    }
    if (name === 'TypeError') {
      return 'No fue posible contactar la API. Verifique que el backend esté en ejecución.'
    }
    if (message.trim()) return message
  }
  return 'Ocurrió un error inesperado al consultar la API.'
}
