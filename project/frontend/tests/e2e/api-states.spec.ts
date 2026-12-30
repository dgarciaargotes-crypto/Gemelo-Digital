import { expect, test } from '@playwright/test'

import { HEALTH_DEGRADED, HEALTH_OK, mockApi, UNITS } from './fixtures'

test.describe('Estados de la API', () => {
  test('muestra el sistema degradado cuando la base de datos falla', async ({ page }) => {
    await mockApi(page, { health: HEALTH_DEGRADED, healthHttpStatus: 503 })
    await page.goto('/configuracion')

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
    await page.goto('/configuracion')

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

  test('mantiene el estado saludable cuando la API responde correctamente', async ({ page }) => {
    const api = await mockApi(page, { health: HEALTH_OK, units: UNITS })
    await page.goto('/configuracion')

    await expect(page.getByRole('main').getByText('Operativo', { exact: true })).toBeVisible()
    expect(api.healthRequests()).toBeGreaterThanOrEqual(1)
  })
})
