import { describe, expect, it, vi } from 'vitest'

import { getErrorMessage, getHealth, getUnits, isAbortError } from '../../src/services/api'
import type { HealthResponse, Unit } from '../../src/types/api'

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

const HEALTH: HealthResponse = {
  status: 'ok',
  service: 'gemelo-digital-api',
  version: '0.1.0',
  environment: 'test',
  database: 'ok',
  timestamp: '2026-11-01T12:00:00Z',
}

const UNITS: Unit[] = [
  { id: 1, code: 'U1', name: 'Unidad 1', description: 'Contexto U1.' },
  { id: 2, code: 'U2', name: 'Unidad 2', description: null },
]

describe('servicio de API', () => {
  it('consulta el estado y el catálogo de unidades', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(HEALTH))
      .mockResolvedValueOnce(jsonResponse(UNITS))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getHealth()).resolves.toEqual(HEALTH)
    await expect(getUnits()).resolves.toEqual(UNITS)
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/health',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    )
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/units',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    )
  })

  it('acepta la respuesta 503 como estado degradado con cuerpo válido', async () => {
    const degraded: HealthResponse = {
      ...HEALTH,
      status: 'degraded',
      database: 'error',
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(degraded, 503)))

    await expect(getHealth()).resolves.toEqual(degraded)
  })

  it('propaga el mensaje del sobre de error', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            { error: { code: 'database_error', message: 'Base de datos no disponible' } },
            500,
          ),
        ),
    )

    await expect(getUnits()).rejects.toThrow('Base de datos no disponible')
  })

  it('rechaza una respuesta de unidades con formato inesperado', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ units: [] })))

    await expect(getUnits()).rejects.toThrow('formato inesperado')
  })

  it('traduce errores de red y tiempo de espera', () => {
    const networkError = new TypeError('Failed to fetch')
    expect(getErrorMessage(networkError)).toContain('No fue posible contactar la API')

    const timeoutError = new Error('timeout')
    timeoutError.name = 'TimeoutError'
    expect(getErrorMessage(timeoutError)).toContain('no respondió')

    expect(getErrorMessage(new Error('Error controlado'))).toBe('Error controlado')
    expect(getErrorMessage('desconocido')).toContain('error inesperado')
  })

  it('identifica correctamente las cancelaciones', () => {
    expect(isAbortError(new DOMException('cancelado', 'AbortError'))).toBe(true)
    expect(isAbortError(new TypeError('Failed to fetch'))).toBe(false)
  })
})
