import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { documentsApi } from '../../src/features/documents/api'
import {
  TransformerDocumentationPage,
  TransformerPage,
} from '../../src/pages/transformer/TransformerPages'

import { AddSampleButton } from '../../src/features/transformers/AddSampleWizard'
import { CommentsSection } from '../../src/features/transformers/Comments'
import { transformersApi } from '../../src/features/transformers/api'
import {
  boundNumber,
  chendongDp,
  fmtValue,
  parseInputNumber,
} from '../../src/features/transformers/format'
import { TransformerHistory } from '../../src/features/transformers/TransformerHistory'
import { TrendChart } from '../../src/features/transformers/TrendChart'
import type {
  Sample,
  TransformerComment,
  TransformerDetail,
} from '../../src/features/transformers/types'
import { SHOW_FURANS, withVisibleParameters } from '../../src/features/transformers/visibility'

// Datos sintéticos de DEMOSTRACIÓN (no son de planta).
const DETAIL: TransformerDetail = {
  id: 'tx-demo',
  code: 'TX-DEMO',
  name: 'Transformador DEMO',
  unit_code: 'U1',
  nameplate: [],
  sample_count: 0,
  first_date: null,
  last_date: null,
  criteria: [],
  active_import: null,
  parameters: [
    {
      key: 'rigidez',
      label: 'Rigidez dieléctrica',
      unit: 'kV',
      group: 'fisicoquimico',
      tab: 'Rigidez dieléctrica',
      kind: 'number',
      input: true,
      ratio: null,
    },
    {
      key: 'h2',
      label: 'Hidrógeno',
      unit: 'ppm',
      group: 'gases',
      tab: 'Hidrógeno',
      kind: 'number',
      input: true,
      ratio: null,
    },
    {
      key: 'ch4',
      label: 'Metano',
      unit: 'ppm',
      group: 'gases',
      tab: 'Metano',
      kind: 'number',
      input: true,
      ratio: null,
    },
    {
      key: 'rogers_ch4_h2',
      label: 'CH₄/H₂',
      unit: null,
      group: 'rogers',
      tab: 'Relación de Rogers',
      kind: 'number',
      input: false,
      ratio: ['ch4', 'h2'],
    },
  ],
}

beforeEach(() => {
  // La sección de comentarios consulta la API al montarse.
  vi.spyOn(transformersApi, 'comments').mockResolvedValue({ items: [], total: 0 })
})
afterEach(() => vi.restoreAllMocks())

describe('transformadores: formato', () => {
  it('lee cotas y números con coma decimal', () => {
    expect(boundNumber('<11,3')).toBe(11.3)
    expect(boundNumber('>1960')).toBe(1960)
    expect(boundNumber('No aplica')).toBeNull()
    expect(parseInputNumber(' 12,5 ')).toBe(12.5)
    expect(parseInputNumber('abc')).toBeNull()
    expect(parseInputNumber('')).toBeNull()
  })

  it('muestra el texto informado antes que el número', () => {
    const base = { parameter: 'x', note: null, source_ref: null }
    expect(fmtValue({ ...base, value: 0.02, text: '<0,02' })).toBe('<0,02')
    expect(fmtValue({ ...base, value: 33, text: null })).toBe('33')
    expect(fmtValue(undefined)).toBe('—')
  })
})

describe('transformadores: asistente «Añadir prueba»', () => {
  it('pregunta dato por dato, permite omitir y envía lo digitado', async () => {
    const created = vi
      .spyOn(transformersApi, 'createSample')
      .mockResolvedValue({ id: 's1' } as unknown as Sample)
    const onSaved = vi.fn()
    render(<AddSampleButton detail={DETAIL} samples={[]} onSaved={onSaved} />)

    fireEvent.click(screen.getByRole('button', { name: 'Añadir prueba' }))
    // Primero pregunta cómo llenarla: manual o automático con IA.
    expect(screen.getByRole('button', { name: /Automático con IA/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Manual/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    // Sin fecha no avanza (el campo es obligatorio).
    expect(screen.queryByText(/Dato 1 de/)).toBeNull()

    fireEvent.change(screen.getByLabelText(/Fecha de toma/), { target: { value: '2024-05-02' } })
    fireEvent.change(screen.getByLabelText(/Laboratorio/), { target: { value: 'LAB DEMO' } })
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

    // Dato 1: rigidez, con un valor no numérico primero.
    expect(screen.getByText('Dato 1 de 3')).toBeInTheDocument()
    const number = () => screen.getByPlaceholderText('Escriba el número')
    fireEvent.change(number(), { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText(/Escriba un número/)).toBeInTheDocument()
    fireEvent.change(number(), { target: { value: '45,5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

    // Dato 2: hidrógeno; dato 3: metano.
    fireEvent.change(number(), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    fireEvent.change(number(), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))

    // Revisión: relación calculada y aviso de que no hay diagnóstico.
    expect(screen.getByText(/Rogers CH₄\/H₂: 0,5/)).toBeInTheDocument()
    expect(screen.getByText(/no emite diagnóstico/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(created).toHaveBeenCalledWith('tx-demo', {
      sample_date: '2024-05-02',
      laboratory: 'LAB DEMO',
      report_ref: undefined,
      comment: undefined,
      values: [
        { parameter: 'rigidez', value: 45.5, text: undefined, note: undefined },
        { parameter: 'h2', value: 10, text: undefined, note: undefined },
        { parameter: 'ch4', value: 5, text: undefined, note: undefined },
      ],
    })
  })

  it('«No se midió» omite el dato', async () => {
    const created = vi
      .spyOn(transformersApi, 'createSample')
      .mockResolvedValue({ id: 's1' } as unknown as Sample)
    render(<AddSampleButton detail={DETAIL} samples={[]} onSaved={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: 'Añadir prueba' }))
    fireEvent.click(screen.getByRole('button', { name: /Manual/ }))
    fireEvent.change(screen.getByLabelText(/Fecha de toma/), { target: { value: '2024-05-02' } })
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    fireEvent.change(screen.getByPlaceholderText('Escriba el número'), {
      target: { value: '30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: /No se midió/ }))
    fireEvent.click(screen.getByRole('button', { name: /No se midió/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }))
    await waitFor(() => expect(created).toHaveBeenCalled())
    expect(created.mock.calls[0][1].values).toEqual([
      { parameter: 'rigidez', value: 30, text: undefined, note: undefined },
    ])
  })
})

describe('transformadores: gráfica de tendencia', () => {
  const series = [
    {
      key: 'a',
      label: 'Serie A',
      color: '#0050b6',
      points: [
        { date: '2020-01-10', y: 0 },
        { date: '2021-01-10', y: 0.5 },
        { date: '2022-01-10', y: 40 },
      ],
    },
    {
      key: 'b',
      label: 'Serie B',
      color: '#00a54e',
      points: [
        { date: '2021-01-10', y: 2 },
        { date: '2022-01-10', y: 3 },
      ],
    },
  ]

  it('describe la serie y oculta en escala log los valores iguales a 0', () => {
    render(<TrendChart title="Relación DEMO" unit={null} series={series} />)
    expect(screen.getByRole('img', { name: /Relación DEMO: 5 valores/ })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Escala logarítmica'))
    expect(screen.getByText(/1 valor igual a 0 no se dibuja/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Relación DEMO: 4 valores/ })).toBeInTheDocument()
  })

  it('muestra las cifras por omisión, se pueden ocultar y el eje Y lleva el nombre', () => {
    const { container } = render(
      <TrendChart title="Una" unit="kV" yLabel="Rigidez dieléctrica (kV)" series={[series[1]]} />,
    )
    const toggle = screen.getByLabelText('Mostrar los números')
    expect(toggle).toBeChecked()
    const boxes = () => container.querySelectorAll('svg[role=img] rect')
    expect(boxes()).toHaveLength(series[1].points.length)
    fireEvent.click(toggle)
    expect(boxes()).toHaveLength(0)
    expect(screen.getByText('Rigidez dieléctrica (kV)')).toBeInTheDocument()
  })

  it('bajo la gráfica muestra los últimos cinco datos, el más reciente al final', () => {
    const points = Array.from({ length: 7 }, (_, i) => ({ date: `201${i}-01-01`, y: i + 1 }))
    render(<TrendChart title="Siete" unit="ppm" series={[{ ...series[1], points }]} />)
    const strip = screen.getByRole('region', { name: 'Últimos 5 datos' })
    const items = strip.querySelectorAll('li')
    expect(items).toHaveLength(5)
    expect(items[0]).toHaveTextContent('3 ppm')
    expect(items[4]).toHaveTextContent('7 ppm')
    expect(items[4]).toHaveTextContent('Más reciente')
  })

  it('la leyenda oculta una serie y una sola serie no lleva leyenda', () => {
    const { unmount } = render(<TrendChart title="Relación DEMO" unit={null} series={series} />)
    fireEvent.click(screen.getByRole('button', { name: 'Serie B' }))
    expect(screen.getByRole('img', { name: /3 valores/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Serie A' }))
    expect(screen.getByText(/Sin valores numéricos/)).toBeInTheDocument()
    unmount()
    render(<TrendChart title="Una" unit="kV" series={[series[1]]} />)
    expect(screen.queryByRole('button', { name: 'Serie B' })).toBeNull()
  })

  it('las flechas recorren las muestras y muestran todas las series de esa fecha', () => {
    render(<TrendChart title="Relación DEMO" unit={null} series={series} />)
    const chart = screen.getByRole('img', { name: /Relación DEMO/ })
    fireEvent.keyDown(chart, { key: 'End' })
    const tip = screen.getByRole('status')
    expect(tip).toHaveTextContent('40')
    expect(tip).toHaveTextContent('3')
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(screen.getByRole('status')).toHaveTextContent('0,5')
    fireEvent.keyDown(chart, { key: 'Escape' })
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('transformadores: periodo «desde–hasta»', () => {
  const sample = (id: string, date: string, rigidez: number): Sample => ({
    id,
    sample_date: date,
    sequence: 0,
    source: 'excel',
    laboratory: null,
    report_ref: null,
    comment: null,
    created_by: 'demo',
    created_at: date,
    values: [{ parameter: 'rigidez', value: rigidez, text: null, note: null, source_ref: null }],
  })
  const samples = [
    sample('1', '2010-03-01', 30),
    sample('2', '2018-03-01', 35),
    sample('3', '2024-03-01', 40),
  ]

  it('abre con todo el historial y los selectores «desde–hasta» filtran', () => {
    render(<TransformerHistory detail={DETAIL} samples={samples} onChanged={() => undefined} />)
    expect(screen.queryByRole('button', { name: /Últimos 5 años/ })).toBeNull()
    expect(screen.getByText(/Se muestran/)).toHaveTextContent('3 muestras')
    const all = screen.getByRole('button', { name: 'Ver todo el historial' })
    expect(all).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Desde el año'), { target: { value: '2015' } })
    expect(screen.getByText(/Se muestran/)).toHaveTextContent('2 muestras')
    // «Desde» posterior a «hasta»: se intercambian.
    fireEvent.change(screen.getByLabelText('hasta el año'), { target: { value: '2010' } })
    expect(screen.getByLabelText('Desde el año')).toHaveValue('2010')
    expect(screen.getByLabelText('hasta el año')).toHaveValue('2015')
    expect(screen.getByText(/Se muestran/)).toHaveTextContent('1 muestra,')
    fireEvent.click(all)
    expect(screen.getByText(/Se muestran/)).toHaveTextContent('3 muestras')
  })

  it('la tabla de criterios es opcional, se recuerda y resalta el dato elegido', () => {
    window.localStorage.removeItem('gemelo.transformadores.criterios')
    const withCriteria: TransformerDetail = {
      ...DETAIL,
      criteria: [
        {
          grupo: 'Análisis dieléctrico y fisicoquímico',
          parametro: 'Rigidez dieléctrica',
          niveles: [
            { nombre: 'Aceptable', rango: '>=30' },
            { nombre: 'Cuestionable', rango: '[ 25 , 30 )' },
            { nombre: 'Inaceptable', rango: '<25' },
          ],
          fuente: 'Inicio!A7',
        },
        {
          grupo: 'Análisis dieléctrico y fisicoquímico',
          parametro: 'Índice de calidad',
          niveles: [
            { nombre: 'Aceptable', rango: null },
            { nombre: 'Cuestionable', rango: null },
            { nombre: 'Inaceptable', rango: null },
          ],
          fuente: 'Inicio!A12',
        },
        {
          grupo: 'Cromatografía de gases',
          parametro: 'Contenido de metano',
          niveles: [
            { nombre: 'Satisfactorio', rango: '<120' },
            { nombre: 'Sobre lo normal', rango: '121 - 400' },
          ],
          fuente: 'Inicio!H9',
        },
      ],
    }
    const { unmount } = render(
      <TransformerHistory detail={withCriteria} samples={samples} onChanged={() => undefined} />,
    )
    // Ya no hay casilla aparte: la ventana acompaña a la gráfica y se abre con su botón.
    expect(screen.queryByLabelText(/criterios de aceptación/)).toBeNull()
    expect(screen.queryByRole('region', { name: 'Criterios de aceptación' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Análisis del aceite/ }))
    fireEvent.click(screen.getByRole('button', { name: /Rigidez dieléctrica/ }))
    const panel = screen.getByRole('region', { name: 'Criterios de aceptación' })
    // Recogida por omisión: solo el título y «Mostrar».
    expect(panel).not.toHaveTextContent('Rigidez dieléctrica')
    fireEvent.click(within(panel).getByRole('button', { name: 'Mostrar' }))
    // En «Análisis del aceite» va solo la tabla del aceite, con la fila del dato elegido.
    expect(panel).toHaveTextContent('Rigidez dieléctrica')
    expect(panel).not.toHaveTextContent('Metano')
    const row = panel.querySelector('tr[aria-current]')
    expect(row).toHaveTextContent('Rigidez dieléctrica')
    // Rangos en lectura sencilla; el texto del libro queda en el título de la celda.
    expect(row).toHaveTextContent('≥ 30')
    expect(row).toHaveTextContent('≥ 25 y < 30')
    expect(screen.getByTitle('En el libro: [ 25 , 30 )')).toBeInTheDocument()
    // Por omisión solo la fila del dato elegido (pedido del usuario del 2026-12-22).
    expect(panel.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(panel).not.toHaveTextContent('Índice de calidad')
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver la tabla completa' }))
    // Tabla completa: la fila sin rangos no ocupa la tabla, se nombra debajo.
    expect(panel.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(panel).toHaveTextContent('Sin rangos en el libro: Índice de calidad.')
    expect(within(panel).getByRole('button', { name: 'Ver solo el dato elegido' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    unmount()
    render(
      <TransformerHistory detail={withCriteria} samples={samples} onChanged={() => undefined} />,
    )
    // La preferencia se recuerda: al volver, la ventana sigue abierta.
    fireEvent.click(screen.getByRole('button', { name: /Relaciones de Rogers/ }))
    const gases = screen.getByRole('region', { name: 'Criterios de aceptación' })
    // Sin el «Contenido de» que repite el libro en cada gas.
    expect(gases).toHaveTextContent('Metano')
    expect(gases).not.toHaveTextContent('Contenido de')
    expect(gases).toHaveTextContent('121–400')
    // «Ocultar» recoge la ventana: queda el título y el mismo botón dice «Mostrar».
    fireEvent.click(within(gases).getByRole('button', { name: 'Ocultar' }))
    const recogida = screen.getByRole('region', { name: 'Criterios de aceptación' })
    expect(recogida).toHaveTextContent('Criterios de aceptación')
    expect(recogida).not.toHaveTextContent('Metano')
    expect(within(recogida).getByRole('button', { name: 'Mostrar' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    window.localStorage.removeItem('gemelo.transformadores.criterios')
  })

  it('el paso 2 ya no ofrece «Placa, criterios y notas»: la placa está arriba', () => {
    render(<TransformerHistory detail={DETAIL} samples={samples} onChanged={() => undefined} />)
    expect(screen.queryByRole('button', { name: /Placa, criterios y notas/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Tabla por año/ })).toBeInTheDocument()
  })

  it('la tabla por año es una sola tabla que se ordena y se filtra', () => {
    render(<TransformerHistory detail={DETAIL} samples={samples} onChanged={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: /Tabla por año/ }))
    expect(screen.getAllByRole('table')).toHaveLength(1)
    const years = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((r) => r.querySelector('td')?.textContent)
    // Por omisión, de la más reciente a la más antigua.
    expect(years()).toEqual(['2024', '2018', '2010'])
    fireEvent.click(screen.getByRole('button', { name: /Rigidez dieléctrica/ }))
    expect(years()).toEqual(['2010', '2018', '2024'])
    fireEvent.click(screen.getByRole('button', { name: /Rigidez dieléctrica/ }))
    expect(years()).toEqual(['2024', '2018', '2010'])
    fireEvent.change(screen.getByLabelText(/Buscar/), { target: { value: '2018' } })
    expect(years()).toEqual(['2018'])
    fireEvent.change(screen.getByLabelText(/Buscar/), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Origen'), { target: { value: 'manual' } })
    expect(screen.getByText('Ninguna muestra coincide con los filtros.')).toBeInTheDocument()
  })

  it('muestra el paso 3 al elegir qué consultar y la gráfica al elegir el dato', () => {
    render(<TransformerHistory detail={DETAIL} samples={samples} onChanged={() => undefined} />)
    // Al abrir solo están los pasos 1 y 2 (pedido del usuario del 2026-12-25).
    expect(screen.queryByRole('heading', { name: /Elija el dato/ })).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Análisis del aceite/ }))
    expect(screen.getByRole('heading', { name: /Elija el dato/ })).toBeInTheDocument()
    const card = screen.getByRole('button', { name: /Rigidez dieléctrica/ })
    expect(card).toHaveAttribute('aria-pressed', 'false')
    expect(card).toHaveTextContent('40 kV')
    expect(screen.queryByRole('img')).toBeNull()
    fireEvent.click(card)
    expect(card).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('img', { name: /Rigidez dieléctrica/ })).toBeInTheDocument()
  })
})

describe('transformadores: análisis de furanos', () => {
  it('estima el DP con la ecuación de Chendong y no lo calcula sin 2-FAL positivo', () => {
    // Dato de validación publicado (Energies 2025, 18(22), 5990): 5,315 mg/kg -> DP 224.
    expect(chendongDp(5315)).toBe(224)
    expect(chendongDp(310)).toBe(577)
    expect(chendongDp(0)).toBeNull()
  })

  const furanParam = (key: string, label: string, unit: string | null, input: boolean) => ({
    key,
    label,
    unit,
    group: 'furanos' as const,
    tab: 'Furanos',
    kind: 'number' as const,
    input,
    ratio: null,
  })

  // Oculto por decisión del usuario del 2026-12-28: no hay sección ni parámetros de furanos.
  it.skipIf(SHOW_FURANS)('oculto: sin sección de furanos ni parámetros de furanos', () => {
    const detail: TransformerDetail = {
      ...DETAIL,
      parameters: [
        ...DETAIL.parameters,
        furanParam('furan_2fal', '2-Furfural (2-FAL)', 'ppb', true),
      ],
    }
    expect(withVisibleParameters(detail).parameters.some((p) => p.group === 'furanos')).toBe(false)
    render(<TransformerHistory detail={detail} samples={[]} onChanged={() => undefined} />)
    expect(screen.queryByRole('button', { name: /Análisis de furanos/ })).toBeNull()
  })

  it.skipIf(!SHOW_FURANS)('la sección explica el DP y grafica los furanos y el DP estimado', () => {
    const detail: TransformerDetail = {
      ...DETAIL,
      parameters: [
        ...DETAIL.parameters,
        furanParam('furan_2fal', '2-Furfural (2-FAL)', 'ppb', true),
        furanParam('dp_chendong', 'DP estimado del papel', null, false),
      ],
    }
    const samples: Sample[] = [
      {
        id: 'f1',
        sample_date: '2025-09-01',
        sequence: 0,
        source: 'manual',
        laboratory: null,
        report_ref: null,
        comment: null,
        created_by: 'demo',
        created_at: '2025-09-01',
        values: [
          { parameter: 'furan_2fal', value: 310, text: null, note: null, source_ref: null },
          {
            parameter: 'dp_chendong',
            value: 577,
            text: null,
            note: null,
            source_ref: 'calculado: ecuación de Chendong',
          },
        ],
      },
    ]
    render(<TransformerHistory detail={detail} samples={samples} onChanged={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: /Análisis de furanos/ }))
    const note = screen.getByRole('region', { name: 'Sobre el análisis de furanos' })
    expect(note).toHaveTextContent('ecuación de Chendong')
    expect(note).toHaveTextContent('no un diagnóstico')
    // Los furanos no tienen criterio del libro: no hay ventana de criterios.
    expect(screen.queryByRole('region', { name: 'Criterios de aceptación' })).toBeNull()
    const dp = screen.getByRole('button', { name: /DP estimado del papel/ })
    expect(dp).toHaveTextContent('577')
    fireEvent.click(dp)
    expect(screen.getByRole('img', { name: /DP estimado del papel/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Criterios de aceptación' })).toBeNull()
  })
})

describe('transformadores: comentarios', () => {
  // Nota digitada con una prueba manual: se muestra, pero se elimina con su prueba.
  const excel: TransformerComment = {
    id: 'nota-1',
    topic: 'Rigidez dieléctrica',
    comment_date: '2025-07-09',
    body: 'Nota de la celda.',
    author: 'demo-local',
    source: 'muestra',
    source_ref: null,
    parameter: 'Rigidez dieléctrica',
    deletable: false,
    created_at: null,
  }
  const mine: TransformerComment = {
    ...excel,
    id: 'c1',
    comment_date: '2025-08-15',
    body: 'Revisar en la próxima toma.',
    author: 'demo-local',
    source: 'app',
    parameter: null,
    deletable: true,
  }
  const other: TransformerComment = { ...mine, id: 'c2', topic: 'Contenido de agua' }

  it('muestra los del tema, guarda uno nuevo con su fecha y elimina solo los propios', async () => {
    const list = vi
      .spyOn(transformersApi, 'comments')
      .mockResolvedValueOnce({ items: [excel, other], total: 2 })
      .mockResolvedValue({ items: [mine, excel, other], total: 3 })
    const created = vi.spyOn(transformersApi, 'createComment').mockResolvedValue(mine)
    const removed = vi.spyOn(transformersApi, 'deleteComment').mockResolvedValue()
    const browserConfirm = vi.spyOn(window, 'confirm')
    render(<CommentsSection transformerId="tx-demo" topic="Rigidez dieléctrica" />)

    expect(await screen.findByText('Nota de la celda.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comentarios (1)' })).toBeInTheDocument()
    // Las notas de una prueba digitada no se eliminan desde aquí.
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Comentar' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Fecha del comentario'), {
      target: { value: '2025-08-15' },
    })
    fireEvent.change(screen.getByLabelText('Comentario'), {
      target: { value: '  Revisar en la próxima toma. ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Comentar' }))
    await waitFor(() =>
      expect(created).toHaveBeenCalledWith('tx-demo', {
        topic: 'Rigidez dieléctrica',
        comment_date: '2025-08-15',
        body: 'Revisar en la próxima toma.',
      }),
    )
    expect(await screen.findByText('Revisar en la próxima toma.')).toBeInTheDocument()
    expect(screen.getByLabelText('Comentario')).toHaveValue('')

    // Confirmación propia de la app (no la del navegador); «No» no elimina.
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(screen.getByText('¿Eliminar este comentario?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'No, conservarlo' }))
    expect(removed).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(removed).toHaveBeenCalledWith('c1'))
    expect(browserConfirm).not.toHaveBeenCalled()
    expect(list).toHaveBeenCalledTimes(3)
  })
})

describe('transformadores: placa y documentación', () => {
  const WITH_PLATE: TransformerDetail = {
    ...DETAIL,
    nameplate: [
      { etiqueta: 'Marca', valor: 'MARCA-DEMO' },
      { etiqueta: 'Nº serie', valor: '123456' },
      { etiqueta: 'Potencia (MVA)', valor: '17' },
      { etiqueta: 'Voltaje primario (KV)', valor: '13.8' },
      { etiqueta: 'Voltaje secundario (kV)', valor: '6.9' },
      { etiqueta: 'Conexión', valor: 'Dy1' },
      { etiqueta: 'Tipo de Ref.', valor: 'OA' },
      { etiqueta: 'Volumen de aceite (Galones)', valor: '1952' },
    ],
  }

  function renderAt(path: string) {
    vi.spyOn(transformersApi, 'get').mockResolvedValue(WITH_PLATE)
    vi.spyOn(transformersApi, 'samples').mockResolvedValue({ items: [], total: 0 })
    const list = vi.spyOn(documentsApi, 'listAt').mockResolvedValue({ items: [], total: 2 })
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/transformadores/:transformerId" element={<TransformerPage />} />
          <Route
            path="/transformadores/:transformerId/documentacion"
            element={<TransformerDocumentationPage />}
          />
        </Routes>
      </MemoryRouter>,
    )
    return list
  }

  it('muestra la placa transcrita y el acceso a la carpeta', async () => {
    const list = renderAt('/transformadores/tx-demo')
    const plate = await screen.findByRole('region', { name: 'Placa de datos' })
    expect(plate).toHaveTextContent('MARCA-DEMO')
    // El número de serie va tal cual; las cifras con unidad, con coma decimal.
    expect(within(plate).getByText('Número de serie').nextSibling).toHaveTextContent('123456')
    expect(within(plate).getByText('Voltaje primario').nextSibling).toHaveTextContent('13,8 kV')
    expect(within(plate).getByText('Potencia').nextSibling).toHaveTextContent('17 MVA')
    expect(within(plate).getByText('Voltaje secundario').nextSibling).toHaveTextContent('6,9 kV')
    expect(within(plate).getByText('Refrigeración').nextSibling).toHaveTextContent('OA')
    expect(within(plate).getByText('Volumen de aceite').nextSibling).toHaveTextContent(
      '1.952 galones',
    )
    // El símbolo de los devanados sale de la conexión de la placa (Dy1).
    expect(
      within(plate).getByRole('img', {
        name: 'Transformador de dos devanados: delta en alta, estrella en baja',
      }),
    ).toBeInTheDocument()
    // Sin pie de fuente ni notas del libro (pedido del usuario del 2026-12-30).
    expect(plate).not.toHaveTextContent('Transcrita')
    const card = await screen.findByRole('link', { name: /Documentación/ })
    expect(card).toHaveAttribute('href', '/transformadores/tx-demo/documentacion')
    expect(await within(card).findByText('2 archivos')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith('/api/v1/transformers/tx-demo', {}, expect.anything())
  })

  it('la marca Mitsubishi se muestra con el logo entregado por el usuario', async () => {
    const original = WITH_PLATE.nameplate[0].valor
    WITH_PLATE.nameplate[0].valor = 'MITSUBISHI'
    renderAt('/transformadores/tx-demo')
    const plate = await screen.findByRole('region', { name: 'Placa de datos' })
    const logo = within(plate).getByRole('img', { name: 'MITSUBISHI' })
    expect(logo.getAttribute('src')).toContain('assets/branding/mitsubishi-logo')
    WITH_PLATE.nameplate[0].valor = original
  })

  it('la carpeta del transformador es la misma de los motores', async () => {
    const list = renderAt('/transformadores/tx-demo/documentacion')
    expect(
      await screen.findByRole('region', {
        name: 'Carpeta de documentación de Transformador DEMO',
      }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(list).toHaveBeenCalledWith(
        '/api/v1/transformers/tx-demo',
        { include_archived: true },
        expect.anything(),
      ),
    )
  })
})
