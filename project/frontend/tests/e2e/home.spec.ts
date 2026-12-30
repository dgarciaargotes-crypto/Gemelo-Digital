import { expect, test } from './fixtures'

test.describe('Inicio', () => {
  test('inicia con la selección de unidad y el estado real del sistema', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveTitle('Inicio · Gemelo Digital · Central Termoguajira')
    await expect(
      page.getByRole('heading', { level: 1, name: '¿Qué equipos quiere consultar?' }),
    ).toBeVisible()

    await page.getByRole('link', { name: /Motores de media tensión/ }).click()
    const units = page.getByRole('navigation', { name: 'Unidades de generación' })
    await expect(units.getByText('U1', { exact: true })).toBeVisible()
    await expect(units.getByText('U2', { exact: true })).toBeVisible()
    await expect(units.getByRole('link', { name: /U1.*Unidad 1/ })).toBeVisible()
    await expect(units.getByRole('link', { name: /U2.*Unidad 2/ })).toBeVisible()

    // El estado del sistema está en Configuración, no en el inicio (2026-12-30).
    await page.goto('/configuracion')
    const main = page.getByRole('main')
    await expect(main.getByText('Operativo', { exact: true })).toBeVisible()
    await expect(main.getByText('gemelo-digital-api')).toBeVisible()
    await expect(main.getByText('Conectada')).toBeVisible()
  })

  test('no inventa motores cuando el inventario está vacío', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: /Motores de media tensión/ }).click()
    const units = page.getByRole('navigation', { name: 'Unidades de generación' })
    await expect(units.getByText('Sin motores registrados')).toHaveCount(2)
  })

  test('permite saltar al contenido principal con teclado', async ({ page }) => {
    await page.goto('/')

    await page.keyboard.press('Tab')
    const skipLink = page.getByRole('link', { name: 'Saltar al contenido principal' })
    await expect(skipLink).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
  })

  test('navega a la Unidad 1 desde «Motores de media tensión»', async ({ page }) => {
    await page.goto('/')

    await page.getByRole('link', { name: /Motores de media tensión/ }).click()
    await page
      .getByRole('navigation', { name: 'Unidades de generación' })
      .getByRole('link', { name: /U1.*Unidad 1/ })
      .click()

    await expect(page).toHaveURL(/\/unidades\/u1$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Unidad 1' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Sin motores registrados' })).toBeVisible()
  })
})
