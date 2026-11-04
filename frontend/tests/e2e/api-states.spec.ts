import { expect, test } from '@playwright/test'

import { HEALTH_DEGRADED, HEALTH_OK, mockApi, UNITS } from './fixtures'

test.describe('Estados de la API', () => {
  test('muestra el sistema degradado cuando la base de datos falla', async ({ page }) => {
    await mockApi(page, { health: HEALTH_DEGRADED, healthHttpStatus: 503 })
    await page.goto('/')

    const main = page.getByRole('main')
    await expect(main.getByText('Degradado', { exact: true })).toBeVisible()
    await expect(
      main.getByText('La API responde, pero la base de datos presenta un error.'),
    ).toBeVisible()
    await expect(main.getByText('Error', { exact: true })).toBeVisible()
    await expect(page.getByText('Sistema: Degradado')).toBeVisible()
  })

  test('informa la falta de conexión y permite reintentar', async ({ page }) => {
    const api = await mockApi(page, { healthFailuresBeforeSuccess: 1 })
    await page.goto('/')

    const main = page.getByRole('main')
    await expect(main.getByText('Sin conexión', { exact: true })).toBeVisible()
    await expect(
      main.getByText(
        'No fue posible contactar la API. Verifique que el backend esté en ejecución.',
      ),
    ).toBeVisible()
    await expect(page.getByText('Sistema: Sin conexión')).toBeVisible()

    await main.getByRole('button', { name: 'Actualizar estado' }).click()

    await expect(main.getByText('Operativo', { exact: true })).toBeVisible()
    await expect(main.getByText('La API y la base de datos responden correctamente.')).toBeVisible()
    expect(api.healthRequests()).toBeGreaterThanOrEqual(2)
  })

  test('muestra el estado vacío cuando no hay unidades registradas', async ({ page }) => {
    await mockApi(page, { units: [] })
    await page.goto('/')

    const main = page.getByRole('main')
    await expect(main.getByText('Catálogo vacío')).toBeVisible()
    await expect(main.getByText('No hay unidades registradas en esta instalación.')).toBeVisible()
  })

  test('muestra el error de unidades y recupera el catálogo al reintentar', async ({ page }) => {
    const api = await mockApi(page, { units: UNITS, unitsFailuresBeforeSuccess: 1 })
    await page.goto('/')

    const main = page.getByRole('main')
    const alert = main.getByText('No fue posible cargar las unidades')
    await expect(alert).toBeVisible()
    await expect(main.getByText('No fue posible consultar las unidades.')).toBeVisible()

    await main.getByRole('button', { name: 'Reintentar' }).click()

    await expect(main.getByRole('link', { name: /^Unidad 1/ })).toBeVisible()
    await expect(main.getByRole('link', { name: /^Unidad 2/ })).toBeVisible()
    expect(api.unitRequests()).toBe(2)
  })

  test('mantiene el estado saludable cuando la API responde correctamente', async ({ page }) => {
    const api = await mockApi(page, { health: HEALTH_OK, units: UNITS })
    await page.goto('/')

    await expect(page.getByRole('main').getByText('Operativo', { exact: true })).toBeVisible()
    expect(api.healthRequests()).toBeGreaterThanOrEqual(1)
    expect(api.unitRequests()).toBeGreaterThanOrEqual(1)
  })
})
