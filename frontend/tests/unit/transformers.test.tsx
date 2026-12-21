import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AddSampleButton } from '../../src/features/transformers/AddSampleWizard'
import { CommentsSection } from '../../src/features/transformers/Comments'
import { transformersApi } from '../../src/features/transformers/api'
import { boundNumber, fmtValue, parseInputNumber } from '../../src/features/transformers/format'
import { TransformerHistory } from '../../src/features/transformers/TransformerHistory'
import { TrendChart } from '../../src/features/transformers/TrendChart'
import type {
  Sample,
  TransformerComment,
  TransformerDetail,
} from '../../src/features/transformers/types'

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
    render(<AddSampleButton detail={DETAIL} onSaved={onSaved} />)

    fireEvent.click(screen.getByRole('button', { name: 'Añadir prueba' }))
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
    render(<AddSampleButton detail={DETAIL} onSaved={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: 'Añadir prueba' }))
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

  it('la tarjeta del dato muestra su último valor', () => {
    render(<TransformerHistory detail={DETAIL} samples={samples} onChanged={() => undefined} />)
    const card = screen.getByRole('button', { name: /Rigidez dieléctrica/ })
    expect(card).toHaveAttribute('aria-pressed', 'true')
    expect(card).toHaveTextContent('40 kV')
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
    vi.spyOn(window, 'confirm').mockReturnValue(true)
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

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(removed).toHaveBeenCalledWith('c1'))
    expect(list).toHaveBeenCalledTimes(3)
  })
})
