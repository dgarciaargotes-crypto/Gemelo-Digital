import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { createMotor, syntheticPdf, syntheticRadiometricJpeg } from './helpers'

// Datos sintéticos de DEMOSTRACIÓN contra el backend real con base temporal.
const API = 'http://127.0.0.1:8766/api/v1'
const REPORT = {
  name: 'informe-demo-pi.pdf',
  mimeType: 'application/pdf',
  buffer: syntheticPdf(['Informe DEMO de indice de polarizacion']),
}

async function checkAxe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.map((item) => `${item.id}: ${item.nodes[0]?.html}`)).toEqual([])
}

async function registerTest(page: Page, assetId: string, typeLabel: string, responsible: string) {
  const slug = /vibraciones/i.test(typeLabel)
    ? 'vibraciones'
    : /termogr/i.test(typeLabel)
      ? 'termograficas'
      : 'electricas'
  // Recorrido de la especificación: motor → pruebas realizadas → categoría.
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

  test('registra un PI, lo calcula, adjunta el informe y lo aprueba con autorrevisión marcada', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO PI')
    await registerTest(page, id, 'Índice de polarización (PI) · OFFLINE', 'Técnico DEMO')
    await expect(page.getByText('Borrador', { exact: true })).toBeVisible()
    await expect(page.getByText('IR, TEST_VOLTAGE')).toBeVisible()

    await addReading(page, 'IR', '1500', { 'Fase o devanado': 'U', 'Tiempo de lectura (s)': '60' })
    await expect(page.getByRole('cell', { name: /Fase U · 1 min/ })).toBeVisible()
    await addReading(page, 'IR', '3.1', {
      [`Unidad de IR`]: 'GΩ',
      'Fase o devanado': 'U',
      'Tiempo de lectura (s)': '600',
    })
    await addReading(page, 'TEST_VOLTAGE', '5', { 'Unidad de TEST_VOLTAGE': 'kV' })

    await page.getByRole('region', { name: 'Calcular PI' }).getByLabel('Fase o devanado').fill('U')
    await page.getByRole('button', { name: 'Calcular PI', exact: true }).click()
    await expect(
      page.getByText('PI = IR(600 s) / IR(60 s) = 3.1 GΩ / 1500 MΩ = 2.066667'),
    ).toBeVisible()

    const evidence = page.getByRole('region', { name: 'Evidencias' })
    await evidence.getByLabel(/Archivo original/).setInputFiles(REPORT)
    await evidence.getByLabel('Título').fill('Informe DEMO de PI')
    await evidence.getByRole('button', { name: 'Cargar y citar' }).click()
    await expect(evidence.getByRole('link', { name: 'Informe DEMO de PI' })).toBeVisible()
    await evidence.getByRole('button', { name: 'Verificar integridad' }).click()
    await expect(page.getByText('El original conserva su hash registrado.')).toBeVisible()
    await checkAxe(page)

    await page.getByRole('button', { name: 'Enviar a revisión' }).click()
    await expect(page.getByText('Pendiente de revisión', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Aprobar', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByLabel(/Nombre del revisor/)
      .fill('tecnico demo')
    await page.getByRole('dialog').getByRole('button', { name: 'Aprobar' }).click()
    await expect(page.getByText('Aprobada', { exact: true })).toBeVisible()
    await expect(page.getByText('Autorrevisión', { exact: true })).toBeVisible()
    await expect(page.getByText('Dato oficial', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Anular/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Cargar y citar' })).toHaveCount(0)

    await page.goto(`/motores/${id}/pruebas/electricas`)
    const row = page.getByRole('row').filter({ hasText: 'Índice de polarización (PI)' })
    await expect(row.getByText('Aprobada')).toBeVisible()
    await expect(row.getByText('Autorrevisión')).toBeVisible()
  })

  test('una corrección conserva el valor anterior y una prueba aprobada se corrige con revisión', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO corrección')
    await registerTest(page, id, 'Resistencia de aislamiento (IR) · OFFLINE', 'Técnico DEMO')
    await addReading(page, 'IR', '1500', { 'Fase o devanado': 'U', 'Tiempo de lectura (s)': '60' })
    await addReading(page, 'TEST_VOLTAGE', '5', { 'Unidad de TEST_VOLTAGE': 'kV' })

    await page.getByRole('button', { name: 'Corregir' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/Nuevo valor/).fill('1550')
    await dialog.getByLabel(/^Responsable/).fill('Técnico DEMO')
    await dialog.getByLabel(/^Motivo/).fill('Error de digitación frente al informe DEMO')
    await dialog.getByRole('button', { name: 'Guardar corrección' }).click()
    await expect(
      page.getByRole('cell', { name: /Error de digitación frente al informe DEMO/ }),
    ).toBeVisible()
    await expect(page.getByText(/"raw_value":"1500"/)).toBeVisible()

    await page.getByRole('button', { name: 'Enviar a revisión' }).click()
    await page.getByRole('button', { name: 'Aprobar', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByLabel(/Nombre del revisor/)
      .fill('Ingeniera Revisora DEMO')
    await page.getByRole('dialog').getByRole('button', { name: 'Aprobar' }).click()
    await expect(page.getByText('Aprobada', { exact: true })).toBeVisible()
    await expect(page.getByText('Autorrevisión')).toHaveCount(0)

    await page.getByRole('button', { name: 'Corregir mediante revisión' }).click()
    await page
      .getByRole('dialog')
      .getByLabel(/Quién solicita/)
      .fill('Ingeniero DEMO')
    await page
      .getByRole('dialog')
      .getByLabel(/^Motivo/)
      .fill('Informe DEMO corregido por el laboratorio')
    await page.getByRole('dialog').getByRole('button', { name: 'Crear revisión' }).click()
    await expect(page.getByRole('status').getByText('Revisión 2', { exact: true })).toBeVisible()
    await expect(
      page.getByText('Motivo de la corrección: Informe DEMO corregido por el laboratorio'),
    ).toBeVisible()

    await page.goto(`/motores/${id}/pruebas/electricas`)
    await expect(
      page.getByRole('row').filter({ hasText: 'Revisión 2' }).getByText('Borrador'),
    ).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: 'Aprobada' })).toHaveCount(1)
  })

  test('registra una serie de step voltage pegada desde Excel y la representa', async ({
    page,
    request,
  }) => {
    const id = await createMotor(request, 'Motor DEMO step')
    await registerTest(page, id, 'Escalón de tensión (Step Voltage) · OFFLINE', 'Técnico DEMO')
    await page.getByRole('button', { name: 'Registrar serie' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Fase o devanado').fill('U')
    await dialog
      .getByLabel(/^Puntos/)
      .fill('1\t5200\t60\n2\t5100\t60\n3\t4900\t60\n4\t4850\t60\n5\t4700\t60')
    await expect(dialog.getByText('5 punto(s) leído(s).')).toBeVisible()
    await dialog.getByRole('button', { name: 'Registrar serie' }).click()
    await expect(page.getByText('Fase U · 5 puntos')).toBeVisible()
    await expect(
      page.getByRole('img', { name: /Resistencia por escalón de tensión: 5 puntos/ }),
    ).toBeVisible()
    await expect(page.getByRole('cell', { name: '4700' })).toBeVisible()
    await checkAxe(page)
  })

  test('muestra la hora de ejecución en hora de Colombia', async ({ page, request }) => {
    const id = await createMotor(request, 'Motor DEMO hora')
    const types = (await (await request.get(`${API}/test-types`)).json()) as {
      id: string
      code: string
    }[]
    const ir = types.find((type) => type.code === 'IR')!
    const created = await request.post(`${API}/assets/${id}/test-executions`, {
      data: {
        test_type_id: ir.id,
        executed_at: '2026-01-10T23:30:00-05:00',
        responsible_name: 'DEMO',
      },
    })
    expect(created.status()).toBe(201)
    await page.goto(`/motores/${id}/pruebas/electricas`)
    const expected = await page.evaluate(() =>
      new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date('2026-01-11T04:30:00Z'),
      ),
    )
    await expect(page.getByRole('cell', { name: expected })).toBeVisible()
    expect(expected).toContain('10')
  })

  test('registra vibraciones por punto y dirección e importa un espectro desde CSV', async ({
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
