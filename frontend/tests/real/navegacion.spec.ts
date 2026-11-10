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
  const zone = page.getByTestId('dropzone').first()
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

  test('motor → documentación: datos de placa, carga por arrastre y vista en tabla', async ({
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
    await expect(menu.getByRole('link', { name: /Consultar pruebas realizadas/ })).toBeVisible()
    await menu.getByRole('link', { name: /Consultar documentación/ }).click()

    await expect(page.getByRole('heading', { name: 'Datos de placa' })).toBeVisible()
    await expect(page.getByRole('rowheader', { name: 'Potencia nominal' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Biblioteca documental' })).toBeVisible()

    await dropFile(
      page,
      'placa-demo.pdf',
      'application/pdf',
      syntheticPdf(['Placa DEMO sintetica']),
    )
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('placa-demo.pdf')).toBeVisible()
    await expect(dialog.getByLabel('Categoría')).toHaveValue('nameplate')
    await dialog.getByRole('button', { name: 'Cargar a la biblioteca' }).click()
    await expect(dialog.getByText('1 de 1 archivos cargados')).toBeVisible()
    await dialog.getByRole('button', { name: 'Listo' }).click()

    const link = page.getByRole('link', { name: 'placa-demo', exact: true })
    await expect(link).toBeVisible()
    await link.click()
    await expect(page.getByRole('img', { name: /^Página/ })).toBeVisible({ timeout: 20_000 })
    await page.getByRole('tab', { name: 'Datos en tabla' }).click()
    await expect(
      page.getByText(/Ningún dato de la ficha técnica cita todavía este documento/),
    ).toBeVisible()
    await expect(page.getByText('No hay mediciones transcritas de este documento.')).toBeVisible()
    await checkAxe(page)

    await page.getByRole('tab', { name: 'Documento original' }).click()
    await expect(page.getByRole('img', { name: /^Página/ })).toBeVisible()
  })

  test('las pruebas se consultan por categoría', async ({ page, request }) => {
    const id = await createMotor(request, 'Motor DEMO categorías')
    await page.goto(`/motores/${id}/pruebas`)
    const categories = page.getByRole('navigation', { name: 'Categorías de pruebas' })
    await expect(categories.getByRole('link')).toHaveCount(3)
    await expect(categories.getByText('Sin pruebas registradas')).toHaveCount(3)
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

  test('un dato técnico citado desde un documento aparece en su vista en tabla', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO ficha')
    await page.goto(`/motores/${id}/documentacion`)
    await dropFile(page, 'datasheet-demo.pdf', 'application/pdf', syntheticPdf(['Datasheet DEMO']))
    const upload = page.getByRole('dialog')
    await expect(upload.getByLabel('Categoría')).toHaveValue('datasheet')
    await upload.getByRole('button', { name: 'Cargar a la biblioteca' }).click()
    await upload.getByRole('button', { name: 'Listo' }).click()

    await page.getByRole('button', { name: 'Registrar Grado IP' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Valor \*/).fill('IP55')
    await dialog.getByLabel(/Referencia de la fuente/).fill('Página 1, tabla de características')
    await dialog
      .getByLabel(/Documento del motor que lo respalda/)
      .selectOption({ label: 'datasheet-demo' })
    await dialog.getByRole('button', { name: 'Guardar valor' }).click()
    const row = page.getByRole('listitem').filter({ hasText: 'Grado IP' })
    await expect(row.getByText('IP55')).toBeVisible()

    await page.getByRole('link', { name: 'datasheet-demo', exact: true }).first().click()
    await page.getByRole('tab', { name: 'Datos en tabla' }).click()
    const table = page.getByRole('table').first()
    await expect(table.getByRole('rowheader', { name: 'Grado IP' })).toBeVisible()
    await expect(table.getByText('IP55')).toBeVisible()
    await expect(table.getByText('Página 1, tabla de características')).toBeVisible()
    await checkAxe(page)
  })
})
