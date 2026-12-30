import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { createMotor, syntheticPdf } from './helpers'

// Recorrido de la especificación (spec §5.0, FR-12 y FR-13) contra el backend real
// con base temporal. Datos sintéticos de DEMOSTRACIÓN.

async function checkAxe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.map((item) => `${item.id}: ${item.nodes[0]?.html}`)).toEqual([])
}

/** Suelta un archivo sobre la zona como lo haría el explorador del sistema. */
async function dropFile(page: Page, name: string, mimeType: string, content: Buffer) {
  const dataTransfer = await page.evaluateHandle(
    ({ base64, fileName, type }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([bytes], fileName, { type }))
      return transfer
    },
    { base64: content.toString('base64'), fileName: name, type: mimeType },
  )
  const zone = page.getByTestId('document-folder').first()
  await zone.dispatchEvent('dragenter', { dataTransfer })
  await zone.dispatchEvent('dragover', { dataTransfer })
  await zone.dispatchEvent('drop', { dataTransfer })
}

test.describe('Stack real: navegación por unidad y motor', () => {
  test('la unidad muestra sus motores en una cuadrícula de tres columnas', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 })
    await page.goto('/')
    const units = page.getByRole('navigation', { name: 'Unidades de generación' })
    await expect(units.getByText('U1', { exact: true })).toBeVisible()
    await expect(units.getByText('23 motores')).toBeVisible({ timeout: 30_000 })
    await checkAxe(page)

    await units.getByRole('link', { name: /U1.*Unidad 1/ }).click()
    const grid = page.getByRole('list', { name: 'Motores de la Unidad 1' })
    await expect(grid.getByRole('link')).toHaveCount(23)
    const columns = await grid.evaluate(
      (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
    )
    expect(columns).toBe(3)
    await checkAxe(page)
  })

  test('motor → documentación: carpeta con carga por arrastre y visor', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO navegación')
    await page.goto('/')
    await page
      .getByRole('navigation', { name: 'Unidades de generación' })
      .getByRole('link', { name: /U2.*Unidad 2/ })
      .click()
    await page.getByRole('link', { name: /^Motor DEMO navegación/ }).click()
    await expect(page).toHaveURL(new RegExp(`/motores/${id}$`))

    const menu = page.getByRole('navigation', { name: /^Opciones del motor/ })
    await expect(
      page.getByRole('navigation', { name: 'Categorías de pruebas' }).getByRole('link'),
    ).toHaveCount(3)
    await menu.getByRole('link', { name: /Consultar documentación/ }).click()

    await expect(page.getByText('Esta carpeta está vacía')).toBeVisible()

    await dropFile(
      page,
      'placa-demo.pdf',
      'application/pdf',
      syntheticPdf(['Placa DEMO sintetica']),
    )
    await expect(page.getByText('1 de 1 archivos subidos')).toBeVisible()
    const item = page.getByRole('option', { name: 'placa-demo.pdf', exact: true })
    await expect(item).toBeVisible()
    await item.dblclick()
    await expect(page.getByRole('img', { name: /^Página 1 / })).toBeVisible({ timeout: 20_000 })
    await checkAxe(page)
  })

  test('las pruebas se consultan por categoría', async ({ page, request }) => {
    const id = await createMotor(request, 'Motor DEMO categorías')
    await page.goto(`/motores/${id}`)
    const categories = page.getByRole('navigation', { name: 'Categorías de pruebas' })
    await expect(categories.getByRole('link')).toHaveCount(3)
    await expect(categories.getByText('Sin pruebas registradas')).toHaveCount(1)
    await expect(categories.getByText('Sin informe de vibraciones')).toHaveCount(1)
    await expect(categories.getByText('Sin informe cargado')).toHaveCount(1)
    await categories.getByRole('link', { name: /Pruebas termográficas/ }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Motor DEMO categorías' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Registrar prueba' }).click()
    const options = await page
      .getByRole('dialog')
      .getByLabel(/^Tipo de prueba/)
      .locator('option')
      .allTextContents()
    expect(options).toEqual(['Seleccione…', 'Inspección termográfica · ONLINE'])
    await checkAxe(page)
  })
})
