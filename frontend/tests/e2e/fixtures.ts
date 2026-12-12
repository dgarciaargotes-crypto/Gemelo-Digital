import { test as base, expect, type Page } from '@playwright/test'

import type { Asset } from '../../src/features/assets/types'
import type { HealthResponse, Unit } from '../../src/types/api'

export const HEALTH_OK: HealthResponse = {
  status: 'ok',
  service: 'gemelo-digital-api',
  version: '0.1.0',
  environment: 'test',
  database: 'ok',
  timestamp: '2026-11-01T12:00:00Z',
}

export const HEALTH_DEGRADED: HealthResponse = {
  ...HEALTH_OK,
  status: 'degraded',
  database: 'error',
}

export const UNITS: Unit[] = [
  {
    id: 1,
    code: 'U1',
    name: 'Unidad 1',
    description: 'Unidad generadora 1 de la Central Termoguajira.',
  },
  {
    id: 2,
    code: 'U2',
    name: 'Unidad 2',
    description: 'Unidad generadora 2 de la Central Termoguajira.',
  },
]

const UNITS_ERROR = {
  error: {
    code: 'database_error',
    message: 'No fue posible consultar las unidades.',
  },
}

interface MockApiOptions {
  health?: HealthResponse
  healthHttpStatus?: number
  healthNetworkError?: boolean
  healthFailuresBeforeSuccess?: number
  units?: Unit[]
  unitsHttpStatus?: number
  unitsNetworkError?: boolean
  unitsFailuresBeforeSuccess?: number
  assets?: Asset[]
}

export interface MockApiHandle {
  healthRequests: () => number
  unitRequests: () => number
}

/**
 * Sustituye las llamadas reales al backend para que las pruebas E2E sean
 * deterministas y no dependan de una instancia de FastAPI en ejecución.
 */
export async function mockApi(
  page: Page,
  {
    health = HEALTH_OK,
    healthHttpStatus = 200,
    healthNetworkError = false,
    healthFailuresBeforeSuccess = 0,
    units = UNITS,
    unitsHttpStatus = 200,
    unitsNetworkError = false,
    unitsFailuresBeforeSuccess = 0,
    assets = [],
  }: MockApiOptions = {},
): Promise<MockApiHandle> {
  let healthRequests = 0
  let unitRequests = 0

  await page.route('**/health', async (route) => {
    healthRequests += 1

    if (healthNetworkError || healthRequests <= healthFailuresBeforeSuccess) {
      await route.abort('connectionrefused')
      return
    }

    await route.fulfill({
      status: healthHttpStatus,
      contentType: 'application/json',
      body: JSON.stringify(health),
    })
  })

  await page.route('**/api/v1/units', async (route) => {
    unitRequests += 1

    if (unitsNetworkError) {
      await route.abort('connectionrefused')
      return
    }

    if (unitRequests <= unitsFailuresBeforeSuccess) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify(UNITS_ERROR),
      })
      return
    }

    await route.fulfill({
      status: unitsHttpStatus,
      contentType: 'application/json',
      body: JSON.stringify(units),
    })
  })

  // Inventario simulado: por defecto vacío, sin motores inventados.
  await page.route(/\/api\/v1\/assets(\/|\?|$)/, async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    let body: unknown
    if (path.endsWith('/assets/summary')) {
      body = {
        total: assets.length,
        by_unit: units.map((unit) => ({
          code: unit.code,
          name: unit.name,
          count: assets.filter((asset) => asset.unit.code === unit.code).length,
        })),
        by_status: [],
      }
    } else if (path.endsWith('/assets')) {
      const q = url.searchParams.get('q')?.toLowerCase()
      const unit = url.searchParams.get('unit')
      const items = assets.filter(
        (asset) =>
          (!unit || asset.unit.code === unit) && (!q || asset.name.toLowerCase().includes(q)),
      )
      body = { items, page: 1, page_size: 20, total: items.length, pages: items.length ? 1 : 0 }
    } else if (path.endsWith('/audit')) {
      body = { items: [], total: 0 }
    } else if (path.endsWith('/test-evaluations') || path.endsWith('/test-timeline')) {
      // Historial técnico vacío: no se simulan pruebas ni evaluaciones inventadas.
      body = { items: [], total: 0, page: 1, page_size: 200 }
    } else if (path.endsWith('/test-executions')) {
      body = { items: [], total: 0, page: 1, page_size: 50 }
    } else {
      const asset = assets.find((item) => path.endsWith(`/assets/${item.id}`))
      if (!asset) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({
            error: { code: 'asset_not_found', message: 'El motor solicitado no existe.' },
          }),
        })
        return
      }
      body = { ...asset, aliases: [], predecessor: null, successor: null }
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    })
  })

  // FR-14: sin informes cargados ni resultados eléctricos en el entorno simulado.
  await page.route(/\/api\/v1\/units\/[^/]+\/electrical-reports(\?|$)/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], total: 0 }),
    })
  })
  await page.route(/\/api\/v1\/assets\/[^/]+\/electrical-report-results(\?|$)/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], total: 0 }),
    })
  })

  // Sin motores para los informes generados en el entorno simulado.
  await page.route(
    /\/api\/v1\/units\/[^/]+\/generated-reports\/candidates(\?|$)/,
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], campaigns: [] }),
      })
    },
  )

  // Sin informes de vibraciones ni placa en el entorno simulado.
  await page.route(/\/api\/v1\/assets\/[^/]+\/vibration-context(\?|$)/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        placa: null,
        fuente: null,
        hallazgos: [],
        frecuencias: [],
        norma: { referencia: 'ISO 20816-3:2022', estado: 'sin_criterio', motivo: '' },
        cimentacion: null,
      }),
    })
  })
  await page.route(/\/api\/v1\/assets\/[^/]+\/vibration-results(\?|$)/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], total: 0 }),
    })
  })

  // Sin evaluaciones de vibraciones ni termografía en el entorno simulado.
  await page.route(/\/api\/v1\/units\/[^/]+\/test-conditions(\?|$)/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    })
  })

  // Catálogos vacíos: las pantallas deben funcionar sin datos de ejemplo.
  await page.route(
    /\/api\/v1\/(test-types|normative-references|evaluation-classifications)(\?|$)/,
    async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    },
  )

  return { healthRequests: () => healthRequests, unitRequests: () => unitRequests }
}

export const test = base.extend<{ api: MockApiHandle }>({
  // Automática: ninguna prueba E2E depende de un backend real en ejecución.
  api: [
    async ({ page }, provide) => {
      const handle = await mockApi(page)
      await provide(handle)
    },
    { auto: true },
  ],
})

export { expect }
