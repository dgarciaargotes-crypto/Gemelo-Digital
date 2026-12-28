export interface HealthResponse {
  status: 'ok' | 'degraded'
  service: string
  version: string
  environment: string
  database: 'ok' | 'error'
  timestamp: string
}

export interface Unit {
  id: number
  code: string
  name: string
  description: string | null
}

export interface ApiErrorEnvelope {
  error: {
    code: string
    message: string
    details?: unknown
  }
}
