import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { createMotor, syntheticElectricalReport, syntheticRadiometricJpeg } from './helpers'

// Datos sintéticos de DEMOSTRACIÓN contra el backend real con base temporal.
const API = 'http://127.0.0.1:8766/api/v1'

async function checkAxe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  if (results.violations.length) console.log(JSON.stringify(results.violations, null, 2))
  expect(results.violations.map((item) => `${item.id}: ${item.nodes[0]?.html}`)).toEqual([])
}

async function registerTest(page: Page, assetId: string, typeLabel: string, responsible: string) {
  const slug = /vibraciones/i.test(typeLabel)
    ? 'vibraciones'
    : /termogr/i.test(typeLabel)
      ? 'termograficas'
      : 'electricas'
  // Recorrido de la especificación: motor → categoría de prueba.
  await page.goto(`/motores/${assetId}/pruebas/${slug}`)
  await expect(page.getByText('Sin pruebas registradas')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Registrar prueba' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Tipo de prueba/).selectOption({ label: typeLabel })
  await dialog.getByLabel(/^Responsable de la prueba/).fill(responsible)
  await dialog.getByRole('button', { name: 'Registrar y continuar' }).click()
  await expect(page).toHaveURL(/\/pruebas\//, { timeout: 30_000 })
}

async function addReading(
  page: Page,
  code: string,
  value: string,
  extra: Record<string, string> = {},
) {
  const form = page.getByRole('form', { name: new RegExp(`Registrar .*\\(${code}\\)`) })
  await form.getByLabel(`Valor de ${code}`).fill(value)
  for (const [label, text] of Object.entries(extra)) {
    const field = form.getByLabel(label, { exact: false })
    if ((await field.evaluate((node) => node.tagName)) === 'SELECT') await field.selectOption(text)
    else await field.fill(text)
  }
  await form.getByRole('button', { name: `Agregar ${code}` }).click()
  // Cada cambio exige la versión vigente: se espera a que el backend confirme
  // antes de la acción siguiente, como haría un usuario.
  // Si el parámetro admite una sola lectura, su formulario desaparece.
  await expect
    .poll(
      async () =>
        (await form.count()) === 0 ||
        (await form.getByLabel(`Valor de ${code}`).inputValue()) === '',
      { timeout: 20_000 },
    )
    .toBe(true)
}

test.describe('Stack real: PRUEBA_MOTOR', () => {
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

  test('el catálogo eléctrico inicial aparece completo y pendiente de validación', async ({
    page,
  }) => {
    await page.goto('/configuracion/pruebas')
    await expect(page.getByRole('heading', { level: 1, name: 'Catálogo de pruebas' })).toBeVisible()
    for (const name of [
      'Resistencia de aislamiento (IR)',
      'Índice de polarización (PI)',
      'Escalón de tensión (Step Voltage)',
      'Factor de potencia, tan delta y capacitancia',
      'Descargas parciales ONLINE',
      'Análisis de firma de corriente del motor (MCSA)',
    ]) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    }
    await expect(page.getByText('Validación pendiente', { exact: true })).toHaveCount(13)
    await checkAxe(page)
  })

  test('las pruebas eléctricas se alimentan solo del informe consolidado', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO sin informe')
    await page.goto(`/motores/${id}/pruebas/electricas`)
    await expect(
      page.getByRole('heading', { level: 2, name: 'Sin informe de pruebas eléctricas' }),
    ).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('button', { name: 'Registrar prueba' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Ir a Unidad 2 y subir el informe/ })).toBeVisible()
    await checkAxe(page)
  })

  test('el informe consolidado de la unidad asigna el motor y se corrige con candado', async ({
    page,
  }) => {
    await page.goto('/unidades/u1')
    await page.getByRole('button', { name: 'Subir informe de pruebas eléctricas' }).click()
    const dialog = page.getByRole('dialog', { name: 'Subir informe' })
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'informe-sintetico-u1.pdf',
      mimeType: 'application/pdf',
      buffer: syntheticElectricalReport(),
    })
    await expect(dialog.getByText('Informe cargado y distribuido')).toBeVisible({
      timeout: 60_000,
    })
    await expect(dialog.getByText(/Informe año 2026/)).toBeVisible()
    const motor = dialog.getByRole('link', {
      name: 'Motor pulverizador de carbón A – U1',
    })
    await expect(motor).toBeVisible()
    const href = await motor.getAttribute('href')
    expect(href).toBeTruthy()
    await dialog.getByRole('button', { name: 'Listo' }).click()

    await page.goto(href!)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Motor pulverizador de carbón A – U1' }),
    ).toBeVisible()
    await expect(page.getByRole('cell', { name: 'MITSUBISHI', exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Datos bloqueados' }).click()
    const manufacturer = page.getByLabel('placa.fabricante')
    await expect(manufacturer).toHaveValue('MITSUBISHI')
    await manufacturer.fill('MITSUBISHI ELECTRIC')
    await page
      .getByPlaceholder('Motivo de la corrección (opcional)')
      .fill('Corrección DEMO frente al PDF sintético')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText('Datos corregidos', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Ver correcciones' }).click()
    await expect(page.getByRole('cell', { name: 'placa.fabricante', exact: true })).toBeVisible()
    await expect(
      page.getByRole('cell', { name: 'Corrección DEMO frente al PDF sintético', exact: true }),
    ).toBeVisible()

    page.once('dialog', (confirmation) => void confirmation.accept())
    await page.getByRole('button', { name: 'Restaurar datos del informe' }).click()
    await expect(page.getByText('Se restauraron los datos originales del informe.')).toBeVisible()
    await expect(page.getByRole('cell', { name: 'MITSUBISHI', exact: true })).toBeVisible()
    await checkAxe(page)
  })

  test('muestra la hora de ejecución en hora de Colombia', async ({ page, request }) => {
    const id = await createMotor(request, 'Motor DEMO hora')
    const types = (await (await request.get(`${API}/test-types`)).json()) as {
      id: string
      code: string
    }[]
    // Termografía: la página de vibraciones ya no lista pruebas (2026-12-30).
    const thermal = types.find((type) => type.code === 'THERMOGRAPHY')!
    const created = await request.post(`${API}/assets/${id}/test-executions`, {
      data: {
        test_type_id: thermal.id,
        executed_at: '2026-01-10T23:30:00-05:00',
        responsible_name: 'DEMO',
      },
    })
    expect(created.status()).toBe(201)
    await page.goto(`/motores/${id}/pruebas/termograficas`)
    const expected = await page.evaluate(() =>
      new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date('2026-01-11T04:30:00Z'),
      ),
    )
    await expect(page.getByRole('cell', { name: expected })).toBeVisible()
    expect(expected).toContain('10')
  })

  // Sin «Registrar prueba» en vibraciones desde el 2026-12-30 (pedido del usuario): las
  // vibraciones salen solo del informe.
  test.skip('registra vibraciones por punto y dirección e importa un espectro desde CSV', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO vibración')
    await registerTest(page, id, 'Análisis de vibraciones · ONLINE', 'Analista DEMO')
    await addReading(page, 'VELOCITY_RMS', '2.1', {
      'Punto de medición': 'Lado acople',
      Dirección: 'horizontal',
    })
    await addReading(page, 'VELOCITY_RMS', '1.8', {
      'Punto de medición': 'Lado acople',
      Dirección: 'vertical',
    })
    await expect(page.getByRole('cell', { name: 'Punto Lado acople · Vertical' })).toBeVisible()

    const evidence = page.getByRole('region', { name: 'Evidencias' })
    await evidence.getByLabel('Tipo de evidencia').selectOption('data')
    await evidence.getByLabel(/Archivo original/).setInputFiles({
      name: 'espectro-demo.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        ['frecuencia_hz;velocidad_mm_s', '10;0,05', '29,75;2,10', '59,5;0,40', ''].join('\n'),
      ),
    })
    await evidence.getByRole('button', { name: 'Cargar y citar' }).click()
    await expect(evidence.getByRole('link', { name: 'espectro-demo.csv' })).toBeVisible()

    const block = page.getByRole('region', { name: 'Espectro de velocidad' })
    await block.getByRole('button', { name: 'Importar desde CSV' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Columna de Frecuencia/).fill('frecuencia_hz')
    await dialog.getByLabel(/^Columna de Espectro/).fill('velocidad_mm_s')
    await dialog.getByLabel('Punto de medición').fill('Lado acople')
    await dialog.getByLabel('Dirección').selectOption('horizontal')
    await dialog.getByRole('button', { name: 'Importar serie' }).click()
    await expect(block.getByText('Lado acople · Horizontal · 3 puntos')).toBeVisible()
    await expect(block.getByText('Extraído de archivo')).toBeVisible()
    await expect(page.getByRole('img', { name: /Espectro de velocidad: 3 puntos/ })).toBeVisible()
    await checkAxe(page)
  })

  test('lee una termografía radiométrica sintética sin inventar temperaturas', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO termografía')
    await registerTest(page, id, 'Inspección termográfica · ONLINE', 'Termógrafo DEMO')
    const evidence = page.getByRole('region', { name: 'Evidencias' })
    await expect(evidence.getByLabel('Tipo de evidencia')).toHaveValue('thermogram')
    await evidence.getByLabel(/Archivo original/).setInputFiles({
      name: 'termograma-demo.jpg',
      mimeType: 'image/jpeg',
      buffer: syntheticRadiometricJpeg(),
    })
    await evidence.getByLabel('Título').fill('Caja de bornes DEMO')
    await evidence.getByRole('button', { name: 'Cargar y citar' }).click()

    const thermal = page.getByRole('region', { name: 'Termografía' })
    await expect(thermal.getByText('Radiométrica detectada · no decodificada')).toBeVisible()
    await expect(thermal.getByText('DEMO-SINTETICO-01', { exact: true }).first()).toBeVisible()
    await expect(thermal.getByText(/no se calculan temperaturas por píxel/)).toBeVisible()

    const emissivity = thermal.getByRole('row').filter({ hasText: 'Emisividad configurada' })
    await emissivity.getByRole('button', { name: 'Aceptar' }).click()
    await page
      .getByRole('dialog')
      .getByLabel(/Nombre de quien revisa/)
      .fill('Termógrafo DEMO')
    await page.getByRole('dialog').getByRole('button', { name: 'Aceptar' }).click()
    await expect(emissivity.getByText('Aceptado')).toBeVisible()
    const measurement = page.getByRole('region', { name: 'Emisividad' })
    await expect(measurement.getByText('Extraído de metadatos')).toBeVisible()

    await thermal.getByRole('button', { name: 'Clic en la imagen para marcar un punto' }).click({
      position: { x: 10, y: 10 },
    })
    await page
      .getByRole('dialog')
      .getByLabel(/Descripción del punto/)
      .fill('Borne fase U')
    await page.getByRole('dialog').getByRole('button', { name: 'Marcar punto' }).click()
    await expect(thermal.getByText('Borne fase U')).toBeVisible()
    await expect(thermal.getByRole('button', { name: 'Retirar T1' })).toBeVisible()
    await checkAxe(page)
  })
})
