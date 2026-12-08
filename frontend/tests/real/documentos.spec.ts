import { readFile } from 'node:fs/promises'

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import {
  PNG_1PX,
  createMotor,
  darkPixels,
  openInFolder,
  sha256,
  syntheticPdf,
  uploadDocument,
} from './helpers'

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

  test('carpeta: sube un PDF sin formularios, lo abre con PDF.js y entrega el original exacto', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor sintético PDF')
    await page.goto(`/motores/${id}/documentacion`)
    await expect(page.getByText('Esta carpeta está vacía')).toBeVisible()

    await uploadDocument(page, PDF)
    const item = page.getByRole('option', { name: PDF.name, exact: true })
    await expect(item).toBeVisible()
    await checkAxe(page)

    await item.click()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Descargar', exact: true }).first().click(),
    ])
    expect(sha256(await readFile(await download.path()))).toBe(sha256(PDF.buffer))
    expect(download.suggestedFilename()).toBe(PDF.name)

    await openInFolder(page, PDF.name)
    await expect(
      page.getByRole('navigation', { name: 'Archivos abiertos' }).getByRole('button', { name: PDF.name, exact: true }),
    ).toBeVisible()
    await expect(page.getByLabel('Número de página')).toHaveValue('1')
    await expect(page.getByText('/ 3')).toBeVisible()
    await expect.poll(() => darkPixels(page), { timeout: 20_000 }).toBeGreaterThan(50)

    // Visor continuo: las tres páginas están en la misma vista y se recorren desplazando.
    await expect(page.getByRole('img', { name: /^Página \d/ })).toHaveCount(3)
    const canvas = page.getByRole('img', { name: /^Página 1 / })
    await page.getByRole('button', { name: 'Página siguiente' }).click()
    await expect(page.getByLabel('Número de página')).toHaveValue('2')
    await page.getByLabel(/^Vista de/).hover()
    await page.mouse.wheel(0, -4000)
    await expect(page.getByLabel('Número de página')).toHaveValue('1')

    await page.getByRole('button', { name: 'Ajustar a página' }).click()
    await expect.poll(async () => (await canvas.boundingBox())!.height).toBeGreaterThan(100)
    const before = (await canvas.boundingBox())!.width
    await page.getByRole('button', { name: 'Aumentar zoom' }).click()
    await expect.poll(async () => (await canvas.boundingBox())!.width).not.toBe(before)

    await page.getByRole('button', { name: 'Rotar 90°' }).click()
    await expect
      .poll(async () => {
        const box = (await canvas.boundingBox())!
        return box.width > box.height
      })
      .toBe(true)

    await page.getByRole('button', { name: 'Buscar en el documento' }).click()
    await page.getByLabel('Buscar texto en el PDF').fill('carcasa')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await expect(page.getByText(/2 coincidencias en 2 páginas/)).toBeVisible()

    await page.getByRole('link', { name: 'Detalles y versiones', exact: true }).click()
    await expect(page.getByText(sha256(PDF.buffer))).toBeVisible()
    await checkAxe(page)
  })

  test('subir un archivo con el mismo nombre crea una versión y conserva la anterior', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor sintético versiones')
    await page.goto(`/motores/${id}/documentacion`)
    await uploadDocument(page, { ...PDF, name: 'manual.pdf' })
    await page.getByRole('button', { name: 'Ocultar' }).click()

    const second = syntheticPdf(['Revision B sintetica'])
    await uploadDocument(page, { name: 'manual.pdf', mimeType: 'application/pdf', buffer: second })
    await expect(page.getByText(/versión 2; la anterior se conserva/)).toBeVisible()
    await expect(page.getByRole('option', { name: 'manual.pdf', exact: true })).toHaveCount(1)

    // El mismo archivo otra vez no se duplica.
    await page.getByRole('button', { name: 'Ocultar' }).click()
    await uploadDocument(page, { name: 'manual.pdf', mimeType: 'application/pdf', buffer: second })
    await expect(page.getByText(/Ya está en la carpeta/)).toBeVisible()

    await openInFolder(page, 'manual.pdf')
    await page.getByRole('link', { name: 'Detalles y versiones', exact: true }).click()
    await expect(page.getByText(sha256(second))).toBeVisible()
    await page.getByRole('link', { name: 'Versión 1' }).click()
    await expect(page.getByText('Versión anterior')).toBeVisible()
    await expect(page.getByText(sha256(PDF.buffer))).toBeVisible()
  })

  test('muestra imágenes, rechaza archivos falsificados y la papelera restaura', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor sintético imagen')
    await page.goto(`/motores/${id}/documentacion`)

    await uploadDocument(page, {
      name: 'falso.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('MZ no es un pdf'),
    })
    await expect(page.getByText(/no corresponde a la extensión/)).toBeVisible()

    await uploadDocument(page, { name: 'placa.png', mimeType: 'image/png', buffer: PNG_1PX })
    await openInFolder(page, 'placa.png')
    const image = page.getByRole('img', { name: 'placa.png' })
    await expect(image).toBeVisible()
    await expect
      .poll(() => image.evaluate((node) => (node as HTMLImageElement).naturalWidth))
      .toBe(1)

    // Cambiar el nombre con F2: la extensión se conserva y la descarga usa el nombre nuevo.
    await page.getByRole('option', { name: 'placa.png', exact: true }).click()
    await page.keyboard.press('F2')
    const field = page.getByLabel('Nombre nuevo para placa.png')
    await field.fill('Placa motor A')
    await field.press('Enter')
    const renamed = page.getByRole('option', { name: 'Placa motor A.png', exact: true })
    await expect(renamed).toBeVisible()

    await renamed.click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Eliminar' }).click()
    await page.getByRole('button', { name: 'Mover a la papelera' }).click()
    await expect(renamed).toHaveCount(0)
    await page.getByRole('button', { name: 'Papelera (1)' }).click()
    await page.getByRole('option', { name: 'Placa motor A.png', exact: true }).click()
    await page.getByRole('button', { name: 'Restaurar' }).click()
    await page.getByRole('button', { name: /^Papelera/ }).click()
    await expect(renamed).toBeVisible()
  })

  test('el visor mantiene los colores del PDF en tema oscuro y en móvil no desborda', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor sintético oscuro')
    await page.goto(`/motores/${id}/documentacion`)
    await uploadDocument(page, PDF)
    await openInFolder(page, PDF.name)
    await expect.poll(() => darkPixels(page), { timeout: 20_000 }).toBeGreaterThan(50)

    const light = await darkPixels(page)
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    expect(await darkPixels(page)).toBe(light)
    await checkAxe(page)

    await page.setViewportSize({ width: 390, height: 844 })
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
