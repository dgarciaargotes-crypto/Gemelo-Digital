import type { Asset } from '../../src/features/assets/types'
import { UNITS, expect, mockApi, test } from './fixtures'

function asset(index: number, overrides: Partial<Asset> = {}): Asset {
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    unit: UNITS[0],
    name: `Motor sintético ${String(index).padStart(2, '0')}`,
    equipment_family: null,
    plant_tag: null,
    import_key: `SINT-${index}`,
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

const ASSETS = [
  asset(1, { name: 'Motor bomba sintética A' }),
  asset(2, { name: 'Motor ventilador sintético B', unit: UNITS[1], plant_tag: 'TAG-02' }),
]

test.describe('Inventario', () => {
  test.beforeEach(async ({ page }) => {
    await page.unrouteAll()
    await mockApi(page, { assets: ASSETS })
  })

  test('muestra indicadores reales, tabla y acciones principales', async ({ page }) => {
    await page.goto('/inventario')
    const indicators = page.getByRole('region', { name: 'Indicadores del inventario' })
    await expect(indicators.getByText('Total de motores')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Agregar motor' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Importar motores' })).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Motor bomba sintética A', exact: true }),
    ).toBeVisible()
  })

  test('busca desde el buscador global y abre la ficha', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 })
    await page.goto('/')
    const search = page.getByRole('searchbox', { name: 'Buscar motores en el inventario' })
    await search.fill('ventilador')
    await search.press('Enter')

    await expect(page).toHaveURL(/\/inventario\?q=ventilador/)
    await expect(page.getByText('Mostrando 1–1 de 1 motor')).toBeVisible()
    await page.getByRole('link', { name: 'Motor ventilador sintético B', exact: true }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Motor ventilador sintético B' }),
    ).toBeVisible()
    await expect(page.getByText('TAG-02')).toBeVisible()
  })

  test('la tabla no desborda la página en móvil', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/inventario')
    await expect(page.getByRole('table')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  })
})
