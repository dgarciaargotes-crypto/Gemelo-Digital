import { expect, test } from './fixtures'

test.describe('Navegación', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('recorre las secciones desde el menú lateral y marca la sección activa', async ({
    page,
  }) => {
    const nav = page.getByRole('navigation', { name: 'Navegación principal' })

    const motors = nav.getByRole('link', { name: 'Motores', exact: true })
    await motors.click()
    await expect(page).toHaveURL(/\/motores$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Motores de media tensión' }),
    ).toBeVisible()
    await expect(motors).toHaveAttribute('aria-current', 'page')

    await page
      .getByRole('link', { name: /Unidad 1/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/unidades\/u1$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Unidad 1' })).toBeVisible()
    await expect(motors).toHaveAttribute('aria-current', 'page')

    await page.goto('/unidades/u2')
    await expect(page).toHaveURL(/\/unidades\/u2$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Unidad 2' })).toBeVisible()
    await expect(page.getByText(/No se muestran registros inventados/)).toBeVisible()

    await nav.getByRole('link', { name: 'Inventario' }).click()
    await expect(page).toHaveURL(/\/inventario$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Inventario de motores' }),
    ).toBeVisible()
    await expect(page.getByRole('heading', { name: 'No hay motores registrados' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Inventario' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await nav.getByRole('link', { name: 'Documentación' }).click()
    await expect(page).toHaveURL(/\/documentacion$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Documentación' })).toBeVisible()
    await expect(page.getByText('Módulo documental pendiente')).toBeVisible()

    await nav.getByRole('link', { name: 'Configuración' }).click()
    await expect(page).toHaveURL(/\/configuracion$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Configuración' })).toBeVisible()
    await expect(page.getByRole('radio', { name: /^Automático/ })).toBeChecked()

    await nav.getByRole('link', { name: 'Inicio' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(
      page.getByRole('heading', { level: 1, name: '¿Qué equipos quiere consultar?' }),
    ).toBeVisible()
  })

  test('muestra migas de pan coherentes y permite regresar al inicio', async ({ page }) => {
    await page.goto('/unidades/u1')

    const breadcrumbs = page.getByRole('navigation', { name: 'Ruta de navegación' })
    await expect(breadcrumbs.getByRole('link', { name: 'Inicio' })).toBeVisible()
    await expect(breadcrumbs.getByText('Unidad 1')).toHaveAttribute('aria-current', 'page')

    await breadcrumbs.getByRole('link', { name: 'Inicio' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('presenta una página 404 para rutas desconocidas', async ({ page }) => {
    await page.goto('/ruta-inexistente')

    await expect(page).toHaveTitle('Página no encontrada · Gemelo Digital · Central Termoguajira')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Página no encontrada' }),
    ).toBeVisible()
    await expect(page.getByText('No encontramos esta página')).toBeVisible()

    await page.getByRole('link', { name: 'Volver al inicio' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('trata una unidad desconocida como página no encontrada', async ({ page }) => {
    await page.goto('/unidades/u9')

    await expect(
      page.getByRole('heading', { level: 1, name: 'Página no encontrada' }),
    ).toBeVisible()
  })
})
