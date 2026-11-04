import { expect, test } from './fixtures'

test.describe('Inicio', () => {
  test('presenta el contexto de las unidades y el estado real del sistema', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveTitle('Inicio · Gemelo Digital · Termoguajira')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Gemelo Digital Inteligente' }),
    ).toBeVisible()

    const main = page.getByRole('main')
    await expect(main.getByRole('link', { name: /^Unidad 1/ })).toBeVisible()
    await expect(main.getByRole('link', { name: /^Unidad 2/ })).toBeVisible()
    await expect(main.getByText('Unidad generadora 1 de la Central Termoguajira.')).toBeVisible()

    await expect(main.getByText('Operativo', { exact: true })).toBeVisible()
    await expect(main.getByText('La API y la base de datos responden correctamente.')).toBeVisible()
    await expect(main.getByText('gemelo-digital-api')).toBeVisible()
    await expect(main.getByText('Conectada')).toBeVisible()
  })

  test('declara pendientes sin inventar motores ni mediciones', async ({ page }) => {
    await page.goto('/')

    const main = page.getByRole('main')
    for (const moduleName of ['Documentos', 'DATA_MOTOR', 'PRUEBA_MOTOR']) {
      await expect(main.getByText(moduleName, { exact: true }).first()).toBeVisible()
    }
    await expect(main.getByText('Inventario de motores', { exact: true }).first()).toBeVisible()
    // Sin registros en la API simulada, las tarjetas no muestran motores ficticios.
    await expect(main.getByText('Sin motores registrados').first()).toBeVisible()
  })

  test('permite saltar al contenido principal con teclado', async ({ page }) => {
    await page.goto('/')

    await page.keyboard.press('Tab')
    const skipLink = page.getByRole('link', { name: 'Saltar al contenido principal' })
    await expect(skipLink).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
  })

  test('navega a la Unidad 1 desde el acceso principal', async ({ page }) => {
    await page.goto('/')

    await page.getByRole('main').getByRole('link', { name: 'Explorar Unidad 1' }).click()

    await expect(page).toHaveURL(/\/unidades\/u1$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Unidad 1' })).toBeVisible()
    await expect(page.getByText('Listado preliminar', { exact: true })).toBeVisible()
  })
})
