import { expect, test } from './fixtures'

test.describe('Diseño adaptable', () => {
  test('mantiene la barra lateral de 264 px y sin desbordamiento horizontal en escritorio', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(
      page.getByRole('main').getByRole('link', { name: /Motores de media tensión/ }),
    ).toBeVisible()

    const sidebar = page.locator('aside')
    await expect(sidebar).toBeVisible()
    const box = await sidebar.boundingBox()
    expect(box?.width).toBeCloseTo(264, 0)

    await expect(page.getByRole('button', { name: 'Abrir menú de navegación' })).toBeHidden()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)

    const toggleBox = await page.getByRole('button', { name: /Tema:/ }).boundingBox()
    expect(toggleBox?.width).toBeGreaterThanOrEqual(44)
    expect(toggleBox?.height).toBeGreaterThanOrEqual(44)
  })

  test('usa menú desplegable accesible en móvil', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')

    const sidebar = page.locator('aside')
    await expect(sidebar).toBeHidden()

    const menuButton = page.getByRole('button', { name: 'Abrir menú de navegación' })
    await expect(menuButton).toBeVisible()
    const buttonBox = await menuButton.boundingBox()
    expect(buttonBox?.width).toBeGreaterThanOrEqual(44)
    expect(buttonBox?.height).toBeGreaterThanOrEqual(44)

    await menuButton.click()
    const drawer = page.getByRole('dialog', { name: 'Menú de navegación' })
    await expect(drawer).toBeVisible()
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true')

    const closeButton = drawer.getByRole('button', { name: 'Cerrar menú' })
    await expect(closeButton).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(menuButton).toBeFocused()

    await menuButton.click()
    await expect(drawer).toBeVisible()
    await drawer.getByRole('link', { name: 'Motores', exact: true }).click()
    await expect(page).toHaveURL(/\/motores$/)
    await expect(drawer).toBeHidden()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Motores de media tensión' }),
    ).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  })

  test('cierra el menú móvil al tocar el fondo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')

    await page.getByRole('button', { name: 'Abrir menú de navegación' }).click()
    const drawer = page.getByRole('dialog', { name: 'Menú de navegación' })
    await expect(drawer).toBeVisible()

    await page.mouse.click(370, 800)
    await expect(drawer).toBeHidden()
  })
})
