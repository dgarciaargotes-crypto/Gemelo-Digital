import { readFile } from 'node:fs/promises'

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { PNG_1PX, createMotor, darkPixels, sha256, syntheticPdf, uploadDocument } from './helpers'

const PDF = {
  name: 'hoja técnica sintética.pdf',
  mimeType: 'application/pdf',
  buffer: syntheticPdf(['Hoja de datos sintetica', 'Carcasa de referencia', 'Carcasa final']),
}

async function checkAxe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.map((item) => `${item.id}: ${item.nodes[0]?.html}`)).toEqual([])
}

function expectNoOverflow(page: Page) {
  return expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(1)
}

test.describe('Stack real: inventario y documentos', () => {
  const errors: string[] = []

  test.beforeEach(({ page }) => {
    errors.length = 0
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
  })

  test.afterEach(() => {
    // Los 4xx provocados a propósito los registra el navegador como error de recurso.
    expect(errors.filter((text) => !text.includes('Failed to load resource'))).toEqual([])
  })

  test('inventario semilla con datos reales y sin violaciones de accesibilidad', async ({
    page,
  }) => {
    await page.goto('/inventario?unit=U1')
    await expect(page.getByText(/de 23 motores/)).toBeVisible({ timeout: 30_000 })
    await checkAxe(page)
  })

  test('carga un PDF, lo muestra con PDF.js y entrega el original exacto', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor sintético PDF')
    await page.goto(`/inventario/${id}?tab=documentos`)
    await expect(page.getByText('Este motor aún no tiene documentos')).toBeVisible()

    await uploadDocument(page, PDF, { category: 'Datasheet', title: 'Datasheet sintético' })
    const link = page.getByRole('link', { name: 'Datasheet sintético', exact: true })
    await expect(link).toBeVisible()
    await checkAxe(page)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'Descargar Datasheet sintético' }).click(),
    ])
    expect(sha256(await readFile(await download.path()))).toBe(sha256(PDF.buffer))
    expect(download.suggestedFilename()).toBe(PDF.name)

    await link.click()
    await expect(page.getByRole('heading', { level: 1, name: 'Datasheet sintético' })).toBeVisible()
    await expect(page.getByText(sha256(PDF.buffer))).toBeVisible()
    await expect(page.getByLabel('Número de página')).toHaveValue('1')
    await expect(page.getByText('de 3')).toBeVisible()
    await expect.poll(() => darkPixels(page), { timeout: 20_000 }).toBeGreaterThan(50)

    const canvas = page.getByRole('img', { name: /^Página/ })
    await page.getByRole('button', { name: 'Página siguiente' }).click()
    await expect(page.getByLabel('Número de página')).toHaveValue('2')
    await expect(canvas).toHaveAttribute('aria-label', /Página 2/)

    await page.getByRole('button', { name: 'Ajustar a página' }).click()
    await expect.poll(async () => (await canvas.boundingBox())!.height).toBeGreaterThan(100)
    const before = (await canvas.boundingBox())!.width
    await page.getByRole('button', { name: 'Aumentar zoom' }).click()
    await expect.poll(async () => (await canvas.boundingBox())!.width).not.toBe(before)

    const portrait = (await canvas.boundingBox())!
    expect(portrait.height).toBeGreaterThan(portrait.width)
    await page.getByRole('button', { name: 'Rotar 90°' }).click()
    await expect
      .poll(async () => {
        const box = (await canvas.boundingBox())!
        return box.width > box.height
      })
      .toBe(true)

    await page.getByLabel('Buscar texto en el PDF').fill('carcasa')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await expect(page.getByText(/2 coincidencias en 2 páginas/)).toBeVisible()
    await page.getByRole('button', { name: 'Resultado siguiente' }).click()
    await expect(page.getByLabel('Número de página')).toHaveValue('3')

    await checkAxe(page)
  })

  test('una versión nueva conserva la anterior', async ({ page, request }) => {
    const id = await createMotor(request, 'Motor sintético versiones')
    await page.goto(`/inventario/${id}?tab=documentos`)
    await uploadDocument(page, PDF, { category: 'Manual del fabricante', title: 'Manual' })
    await page.getByRole('button', { name: 'Nueva versión de Manual' }).click()

    const second = syntheticPdf(['Revision B sintetica'])
    await page
      .getByLabel(/Archivo original/)
      .setInputFiles({ name: 'manual_b.pdf', mimeType: 'application/pdf', buffer: second })
    await page.getByRole('dialog').getByRole('button', { name: 'Cargar versión' }).click()
    await expect(page.getByRole('cell', { name: 'v2' })).toBeVisible()

    await page.getByRole('link', { name: 'Manual', exact: true }).click()
    await expect(page.getByText(sha256(second))).toBeVisible()
    await expect(page.getByLabel('Número de página')).toHaveValue('1')
    await page.getByRole('link', { name: 'Versión 1' }).click()
    await expect(page.getByText('Versión anterior')).toBeVisible()
    await expect(page.getByText(sha256(PDF.buffer))).toBeVisible()
  })

  test('muestra imágenes y rechaza archivos falsificados', async ({ page, request }) => {
    const id = await createMotor(request, 'Motor sintético imagen')
    await page.goto(`/inventario/${id}?tab=documentos`)

    await uploadDocument(
      page,
      { name: 'falso.pdf', mimeType: 'application/pdf', buffer: Buffer.from('MZ no es un pdf') },
      { category: 'Otro' },
    )
    await expect(page.getByRole('dialog').getByText(/no corresponde a la extensión/)).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()

    await uploadDocument(
      page,
      { name: 'placa.png', mimeType: 'image/png', buffer: PNG_1PX },
      { category: 'Fotografía', title: 'Foto de placa' },
    )
    await page.getByRole('link', { name: 'Foto de placa', exact: true }).click()
    const image = page.getByRole('img', { name: 'placa.png' })
    await expect(image).toBeVisible()
    await expect
      .poll(() => image.evaluate((node) => (node as HTMLImageElement).naturalWidth))
      .toBe(1)
  })

  test('el visor mantiene los colores del PDF en tema oscuro y en móvil no desborda', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor sintético oscuro')
    await page.goto(`/inventario/${id}?tab=documentos`)
    await uploadDocument(page, PDF, { category: 'Datasheet', title: 'Datasheet' })
    await page.getByRole('link', { name: 'Datasheet', exact: true }).click()
    await expect.poll(() => darkPixels(page), { timeout: 20_000 }).toBeGreaterThan(50)

    const light = await darkPixels(page)
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    expect(await darkPixels(page)).toBe(light)
    await checkAxe(page)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect.poll(() => darkPixels(page), { timeout: 20_000 }).toBeGreaterThan(20)
    await expectNoOverflow(page)
    await page.goto(`/motores/${id}/pruebas/electricas`)
    await expect(page.getByRole('button', { name: 'Registrar prueba' })).toBeVisible()
    await expectNoOverflow(page)
  })

  test('muestra la hora local correcta en Colombia', async ({ page, request }) => {
    const id = await createMotor(request, 'Motor sintético hora')
    await page.goto(`/inventario/${id}`)
    const expected = await page.evaluate(() =>
      new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date()),
    )
    const registered = page.getByText('Registrado', { exact: true }).locator('..')
    await expect(registered.locator('dd')).toContainText(expected)
  })
})
