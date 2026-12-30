import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type {
  SoftwareAlarm,
  VibrationPoint,
  VibrationResult,
} from '../../src/features/vibrationReports/types'
import { makeAsset, mockApi, renderApp } from './test-utils'

const SIDES: Record<number, string> = {
  1: 'LADO LIBRE MOTOR',
  2: 'LADO ACOPLE MOTOR',
  3: 'LADO ACOPLE BOMBA',
  4: 'LADO LIBRE BOMBA',
}

function points(day: string, last: number, alarm: SoftwareAlarm): VibrationPoint[] {
  return [1, 2, 3, 4].flatMap((punto) =>
    (['H', 'V', 'A'] as const).map((direccion) => ({
      codigo: `${punto}${direccion}`,
      punto,
      direccion,
      descripcion: `${{ H: 'HORIZONTAL', V: 'VERTICAL', A: 'AXIAL' }[direccion]} ${SIDES[punto]}`,
      parametro: 'VEL RMS',
      fecha_hora: `${day}T09:23:36-05:00`,
      valores: [1.5, 1.6, punto === 3 && direccion === 'H' ? last : 1.7],
      alarmas: ['verde', 'verde', punto === 3 && direccion === 'H' ? alarm : 'verde'],
      unidad: 'mm/s',
      variacion_pct: 6,
    })),
  )
}

function result(id: string, day: string, last: number, alarm: SoftwareAlarm): VibrationResult {
  return {
    id,
    report_id: `r-${id}`,
    report_base: 'DEMO · CIRCULACIÓN UNIDAD 1',
    report_date: day,
    source: 'demo',
    machine_name: 'BOMBA DEMO',
    page: null,
    measured_at: `${day}T14:23:36Z`,
    data: { puntos: points(day, last, alarm), espectros: spectra(), demo: true },
    spectra: CODES,
  }
}

const CODES = [1, 2, 3, 4].flatMap((n) => ['H', 'V', 'A'].map((d) => `${n}${d}`))

/** Espectro sintético: un pico en 6,5 Hz (cerca de 1X a 394 rpm). */
function spectra() {
  const amplitudes = Array.from({ length: 81 }, (_, i) => (i === 26 ? 5.1 : 0.02))
  return Object.fromEntries(
    CODES.map((code) => [
      code,
      { magnitud: 'velocidad RMS', unidad: 'mm/s', inicio_hz: 0, paso_hz: 0.25, amplitudes },
    ]),
  )
}

const CONTEXT = {
  placa: {
    potencia: 1080,
    potencia_unidad: 'kW',
    rpm: 394,
    polos: 18,
    frecuencia_hz: 60,
    tension_v: 6600,
    fabricante: 'WEG',
  },
  fuente: {
    result_id: 'e-1',
    report_id: 'r-e',
    informe: 'Informe año 2026',
    fecha_prueba: '2026-10-06',
  },
  hallazgos: [
    { clave: 'air_gap', nombre: 'Air gap / excentricidad (ON-LINE)', condicion: 'OBSERVACION' },
  ],
  frecuencias: [
    { clave: '1X', nombre: '1X velocidad de giro', hz: 6.567 },
    { clave: '2FL', nombre: '2 × frecuencia de línea', hz: 120 },
  ],
  norma: {
    referencia: 'ISO 20816-3:2022',
    estado: 'sin_criterio',
    motivo: 'Falta la norma completa.',
  },
  cimentacion: null,
}

describe('Lecturas de vibraciones del motor', { timeout: 15_000 }, () => {
  it('muestra la tabla del informe más reciente, el aviso DEMO y las tendencias por grupo', async () => {
    mockApi({
      assets: [makeAsset({ id: 'm-1', name: 'Motor DEMO bomba' })],
      vibration: [
        result('a', '2026-11-07', 6.2, 'naranja'),
        result('b', '2026-12-07', 7.88, 'rojo'),
      ],
      vibrationContext: CONTEXT,
    })
    const user = userEvent.setup()
    renderApp('/motores/m-1/pruebas/vibraciones')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Lecturas del informe de vibraciones' },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Datos de demostración')).toBeInTheDocument()

    const table = screen.getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Motor (puntos 1 y 2)' })).toBeTruthy()
    expect(
      within(table).getByRole('columnheader', { name: 'Equipo accionado (puntos 3 y 4)' }),
    ).toBeTruthy()
    const row3h = within(table).getByRole('row', { name: /^3H/ })
    // El color de alarma siempre va también escrito.
    expect(row3h).toHaveTextContent('7,88 (alarma Rojo)')
    expect(row3h).toHaveTextContent('07/12/2026 09:23:36')

    for (const title of [
      'Punto 1 · Lado libre motor',
      'Punto 2 · Lado acople motor',
      'Punto 3 · Lado acople bomba',
      'Punto 4 · Lado libre bomba',
    ]) {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0)
    }

    // Placa del informe eléctrico y criterio de la norma (sin texto completo, no clasifica).
    expect(await screen.findByText('1.080 kW')).toBeInTheDocument()
    expect(screen.getByText('394 rpm')).toBeInTheDocument()
    expect(screen.getByText('Sin criterio aprobado')).toBeInTheDocument()
    expect(screen.getByText('Sin definir (pendiente)')).toBeInTheDocument()

    // Espectro: arranca en el punto con la lectura más alta y se cambia con los botones.
    const picker = screen.getByRole('group', { name: 'Elegir el punto del espectro' })
    expect(within(picker).getByRole('button', { name: '3H' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      await screen.findByRole('img', { name: /Pico mayor: 5,1 mm\/s a 6,5 Hz/ }, { timeout: 5000 }),
    ).toBeInTheDocument()
    await user.click(within(picker).getByRole('button', { name: '1V' }))
    expect(screen.getByText(/^1V · vertical lado libre motor/)).toBeInTheDocument()
    const aside = screen.getByRole('complementary', { name: 'Relación con las pruebas eléctricas' })
    expect(aside).toHaveTextContent('1X 6,57 Hz')
    expect(aside).toHaveTextContent('Observación')
    expect(screen.getByText(/≈ 1X/)).toBeInTheDocument()

    // Elegir un informe anterior cambia la tabla.
    await user.selectOptions(screen.getByRole('combobox', { name: /Elegir el informe/ }), 'a')
    expect(within(screen.getByRole('table')).getByRole('row', { name: /^3H/ })).toHaveTextContent(
      '6,20 (alarma Naranja)',
    )
  })

  it('sin filtros, lista de pruebas ni «Registrar prueba» (pedido del 2026-12-30)', async () => {
    mockApi({ assets: [makeAsset({ id: 'm-1', name: 'Motor DEMO bomba' })] })
    renderApp('/motores/m-1/pruebas/vibraciones')

    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registrar prueba' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Tipo de prueba/)).not.toBeInTheDocument()
    expect(screen.queryByText('Sin pruebas registradas')).not.toBeInTheDocument()
  })
})
