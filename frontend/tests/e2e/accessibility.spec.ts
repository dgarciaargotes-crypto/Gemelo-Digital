import AxeBuilder from '@axe-core/playwright'

import { expect, test } from './fixtures'

const ROUTES = [
  { path: '/', name: 'Inicio' },
  { path: '/unidades/u1', name: 'Unidad 1' },
  { path: '/unidades/u2', name: 'Unidad 2' },
  { path: '/inventario', name: 'Inventario' },
  { path: '/documentacion', name: 'Documentación' },
  { path: '/configuracion', name: 'Configuración' },
  { path: '/ruta-inexistente', name: '404' },
]

test.describe('Accesibilidad', () => {
  test('permite recorrer la navegación principal con teclado', async ({ page }) => {
    await page.goto('/')
    await expect(
      page.getByRole('main').getByRole('link', { name: /Motores de media tensión/ }),
    ).toBeVisible()

    const skipLink = page.getByRole('link', { name: 'Saltar al contenido principal' })
    let reachedSkipLink = false
    for (let index = 0; index < 5; index += 1) {
      await page.keyboard.press('Tab')
      if (await skipLink.evaluate((element) => element === document.activeElement)) {
        reachedSkipLink = true
        break
      }
    }
    expect(reachedSkipLink).toBe(true)

    const themeToggle = page.getByRole('button', { name: /Tema:/ })
    await themeToggle.focus()
    await expect(themeToggle).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  for (const route of ROUTES) {
    test(`no presenta violaciones WCAG A/AA en ${route.name}`, async ({ page }) => {
      await page.goto(route.path)
      await page.waitForLoadState('networkidle')
      await page.evaluate(() => document.fonts.ready)

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()

      expect(results.violations).toEqual([])
    })
  }

  test('no presenta violaciones WCAG A/AA en tema oscuro', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('gemelo.theme', 'dark')
    })
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()

    expect(results.violations).toEqual([])
  })
})
