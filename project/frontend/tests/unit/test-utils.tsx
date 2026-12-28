import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import type { ReactElement } from 'react'

import { App } from '../../src/App'
import { SystemStatusProvider } from '../../src/features/system/SystemStatusProvider'
import { ThemeProvider } from '../../src/features/theme/ThemeProvider'
import type { Asset } from '../../src/features/assets/types'
import type {
  Classification,
  Evaluation,
  NormativeReference,
  TimelineEvent,
  UnitTestCondition,
} from '../../src/features/evaluations/types'
import type { HealthResponse, Unit } from '../../src/types/api'
import type { ReportCandidate } from '../../src/features/generatedReports/api'
import type { VibrationContext, VibrationResult } from '../../src/features/vibrationReports/types'

export const HEALTH_OK: HealthResponse = {
  status: 'ok',
  service: 'gemelo-digital-api',
  version: '0.1.0',
  environment: 'test',
  database: 'ok',
  timestamp: '2026-11-01T12:00:00Z',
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

interface MockApiOptions {
  health?: HealthResponse
  units?: Unit[]
  assets?: Asset[]
  evaluations?: Evaluation[]
  timeline?: TimelineEvent[]
  references?: NormativeReference[]
  classifications?: Classification[]
  conditions?: UnitTestCondition[]
  vibration?: VibrationResult[]
  vibrationContext?: VibrationContext
  vibrationCandidates?: ReportCandidate[]
  failHealth?: boolean
  failUnits?: boolean
}

export function makeAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    unit: UNITS[0],
    name: 'Motor de prueba A',
    equipment_family: null,
    plant_tag: null,
    import_key: null,
    manufacturer: null,
    model: null,
    serial_number: null,
    manufacturing_year: null,
    location: null,
    description: null,
    notes: null,
    rated_power_kw: null,
    rated_voltage_v: null,
    rated_current_a: null,
    frequency_hz: null,
    rated_speed_rpm: null,
    power_factor: null,
    status: null,
    verification_status: 'pending',
    retired_at: null,
    retirement_reason: null,
    row_version: 1,
    created_at: '2026-11-02T12:00:00Z',
    updated_at: '2026-11-02T12:00:00Z',
    ...overrides,
  }
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve({ ok: status < 400, status, json: async () => body } as Response)
}

/** Simulación mínima de la API de inventario, suficiente para las pruebas de interfaz. */
function assetsResponse(
  url: URL,
  assets: Asset[],
  history: Pick<
    MockApiOptions,
    | 'evaluations'
    | 'timeline'
    | 'references'
    | 'classifications'
    | 'conditions'
    | 'vibration'
    | 'vibrationContext'
    | 'vibrationCandidates'
  >,
): Promise<Response> | null {
  const path = url.pathname
  if (/^\/api\/v1\/units\/[^/]+\/generated-reports\/candidates$/.test(path)) {
    const kind = url.searchParams.get('kind')
    return json({
      items: kind === 'vibration' ? (history.vibrationCandidates ?? []) : [],
      campaigns: [],
    })
  }
  if (/^\/api\/v1\/assets\/[^/]+\/vibration-results$/.test(path)) {
    // La lista no lleva los espectros; el detalle sí.
    const items = (history.vibration ?? []).map((item) => {
      const { espectros: _omit, ...data } = item.data
      void _omit
      return { ...item, data }
    })
    return json({ items, total: items.length })
  }
  const vibrationDetail = /^\/api\/v1\/vibration-results\/([^/]+)$/.exec(path)
  if (vibrationDetail) {
    const item = (history.vibration ?? []).find((entry) => entry.id === vibrationDetail[1])
    return item ? json(item) : json({ error: { code: 'not_found', message: 'No existe' } }, 404)
  }
  if (/^\/api\/v1\/assets\/[^/]+\/vibration-context$/.test(path)) {
    return json(
      history.vibrationContext ?? {
        placa: null,
        fuente: null,
        hallazgos: [],
        frecuencias: [],
        norma: {
          referencia: 'ISO 20816-3:2022',
          estado: 'sin_criterio',
          motivo: 'Falta la norma.',
        },
        cimentacion: null,
      },
    )
  }
  if (/^\/api\/v1\/units\/[^/]+\/test-conditions$/.test(path)) {
    return json({ items: history.conditions ?? [] })
  }
  if (/^\/api\/v1\/assets\/[^/]+\/test-evaluations$/.test(path)) {
    const items = history.evaluations ?? []
    return json({ items, total: items.length, page: 1, page_size: 200 })
  }
  if (/^\/api\/v1\/assets\/[^/]+\/test-timeline$/.test(path)) {
    const kinds = url.searchParams.getAll('kind')
    const items = (history.timeline ?? []).filter(
      (item) => !kinds.length || kinds.includes(item.kind),
    )
    return json({ items, total: items.length, page: 1, page_size: 500 })
  }
  if (path === '/api/v1/normative-references') return json(history.references ?? [])
  if (path === '/api/v1/evaluation-classifications') return json(history.classifications ?? [])
  if (path === '/api/v1/assets/summary') {
    return json({
      total: assets.length,
      by_unit: UNITS.map((unit) => ({
        code: unit.code,
        name: unit.name,
        count: assets.filter((asset) => asset.unit.code === unit.code).length,
      })),
      by_status: [],
    })
  }
  if (path === '/api/v1/assets') {
    const q = url.searchParams.get('q')?.toLowerCase()
    const unit = url.searchParams.get('unit')
    const items = assets.filter(
      (asset) =>
        (!unit || asset.unit.code === unit) && (!q || asset.name.toLowerCase().includes(q)),
    )
    return json({ items, page: 1, page_size: 20, total: items.length, pages: items.length ? 1 : 0 })
  }
  const detail = /^\/api\/v1\/assets\/([^/]+)$/.exec(path)
  if (detail) {
    const asset = assets.find((item) => item.id === detail[1])
    return asset
      ? json({ ...asset, aliases: [], predecessor: null, successor: null })
      : json({ error: { code: 'asset_not_found', message: 'El motor solicitado no existe.' } }, 404)
  }
  if (/^\/api\/v1\/assets\/[^/]+\/audit$/.test(path)) return json({ items: [], total: 0 })
  if (/^\/api\/v1\/assets\/[^/]+\/test-executions$/.test(path)) {
    return json({ items: [], total: 0, page: 1, page_size: 50 })
  }
  if (/^\/api\/v1\/assets\/[^/]+\/attributes$/.test(path)) return json({ items: [] })
  if (/^\/api\/v1\/assets\/[^/]+\/documents$/.test(path)) return json({ items: [], total: 0 })
  if (path === '/api/v1/test-types') return json([])
  return null
}

function getUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.toString()
  return input.url
}

export function mockApi({
  health = HEALTH_OK,
  units = UNITS,
  assets = [],
  evaluations,
  timeline,
  references,
  classifications,
  conditions,
  vibration,
  vibrationContext,
  vibrationCandidates,
  failHealth = false,
  failUnits = false,
}: MockApiOptions = {}) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = getUrl(input)

    if (url.endsWith('/health')) {
      if (failHealth) return Promise.reject(new TypeError('Failed to fetch'))
      return Promise.resolve({
        ok: health.status === 'ok',
        status: health.status === 'ok' ? 200 : 503,
        json: async () => health,
      } as Response)
    }

    if (url.endsWith('/api/v1/units')) {
      if (failUnits) return Promise.reject(new TypeError('Failed to fetch'))
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => units,
      } as Response)
    }

    const assetResponse = assetsResponse(new URL(url, 'http://localhost'), assets, {
      evaluations,
      timeline,
      references,
      classifications,
      conditions,
      vibration,
      vibrationContext,
      vibrationCandidates,
    })
    if (assetResponse) return assetResponse

    return Promise.reject(new Error(`URL no simulada: ${url}`))
  })

  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function renderWithProviders(ui: ReactElement, initialRoute = '/') {
  return render(
    <ThemeProvider>
      <SystemStatusProvider>
        <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
      </SystemStatusProvider>
    </ThemeProvider>,
  )
}

export function renderApp(initialRoute = '/') {
  return renderWithProviders(<App />, initialRoute)
}
