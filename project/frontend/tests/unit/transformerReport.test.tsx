import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as generatedReports from '../../src/features/generatedReports/api'
import { transformersApi } from '../../src/features/transformers/api'
import { bookLevel, boundLevel, parseRange } from '../../src/features/transformers/bookLevel'
import { TransformerReportDialog } from '../../src/features/transformers/ReportDialog'
import { TrendChart } from '../../src/features/transformers/TrendChart'
import type { CriteriaItem, Sample, TransformerDetail } from '../../src/features/transformers/types'

// Datos sintéticos de DEMOSTRACIÓN (no son de planta).
const RIGIDEZ: CriteriaItem = {
  grupo: 'Análisis dieléctrico y fisicoquímico',
  parametro: 'Rigidez dieléctrica',
  niveles: [
    { nombre: 'Aceptable', rango: '>=30' },
    { nombre: 'Cuestionable', rango: '[ 25 , 30 )' },
    { nombre: 'Inaceptable', rango: '<25' },
  ],
  fuente: 'Inicio!A7',
}
const HIDROGENO: CriteriaItem = {
  grupo: 'Cromatografía de gases',
  parametro: 'Contenído de hidrógeno',
  niveles: [
    { nombre: 'Satisfactorio', rango: '<100' },
    { nombre: 'Sobre lo normal', rango: '101 - 700' },
    { nombre: 'Alta desc.', rango: '701 - 1800' },
    { nombre: 'Desc. excesiva', rango: '>1800' },
  ],
  fuente: 'Inicio!H7',
}

afterEach(() => vi.restoreAllMocks())

describe('nivel del criterio del libro', () => {
  it('lee los rangos tal como los escribe el libro', () => {
    expect(parseRange('( 0,05 , 0,10 ]')).toEqual({
      low: 0.05,
      lowClosed: false,
      high: 0.1,
      highClosed: true,
    })
    expect(parseRange('<=0.05')?.highClosed).toBe(true)
    expect(parseRange('texto')).toBeNull()
  })

  it('verde el primer nivel, naranja los intermedios y rojo el último', () => {
    expect(bookLevel(RIGIDEZ, 33)).toEqual({
      text: 'Aceptable (≥ 30)',
      name: 'Aceptable',
      tone: 'verde',
    })
    expect(bookLevel(RIGIDEZ, 27).tone).toBe('naranja')
    expect(bookLevel(RIGIDEZ, 11.3).tone).toBe('rojo')
    expect(bookLevel(HIDROGENO, 900).tone).toBe('naranja')
    expect(bookLevel(HIDROGENO, 2000).tone).toBe('rojo')
  })

  it('no elige nivel cuando el libro no lo permite', () => {
    expect(bookLevel(HIDROGENO, 100.5)).toEqual({
      text: 'No cae en ningún rango del libro',
      name: null,
      tone: null,
    })
    expect(bookLevel(null, 1).text).toBe('Sin criterio en el libro')
    // Una cota se ubica solo si toda cae en el mismo nivel.
    expect(boundLevel(RIGIDEZ, '<11,3')?.tone).toBe('rojo')
    expect(boundLevel(RIGIDEZ, '<25')?.tone).toBe('rojo')
    expect(boundLevel(RIGIDEZ, '<40')?.tone).toBeNull()
  })

  it('los últimos datos llevan el nombre del nivel con su color', () => {
    const points = [
      { date: '2023-01-01', y: 33 },
      { date: '2024-01-01', y: 27 },
      { date: '2025-01-01', y: 11.3, bound: '<11,3' },
    ]
    render(
      <TrendChart
        title="Rigidez DEMO"
        unit="kV"
        series={[{ key: 'rigidez', label: 'Rigidez', color: '#257de0', points }]}
        levelOf={(_key, p) => (p.bound ? boundLevel(RIGIDEZ, p.bound) : bookLevel(RIGIDEZ, p.y))}
      />,
    )
    const strip = screen.getByRole('region', { name: 'Últimos 3 datos' })
    const items = within(strip).getAllByRole('listitem')
    expect(within(items[0]).getByText('Aceptable')).toHaveAttribute(
      'title',
      'Aceptable (≥ 30). Criterio del libro (hoja «Inicio»); no es un diagnóstico.',
    )
    expect(within(items[1]).getByText('Cuestionable')).toBeInTheDocument()
    expect(within(items[2]).getByText('Inaceptable')).toBeInTheDocument()
  })
})

describe('informe del aceite', () => {
  const detail: TransformerDetail = {
    id: 'tx-demo',
    code: 'TX-DEMO',
    name: 'Transformador DEMO',
    unit_code: 'U1',
    nameplate: [],
    sample_count: 2,
    first_date: '2010-03-01',
    last_date: '2024-03-01',
    criteria: [RIGIDEZ],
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
    ],
  }
  const sample = (id: string, date: string): Sample => ({
    id,
    sample_date: date,
    sequence: 0,
    source: 'excel',
    laboratory: null,
    report_ref: null,
    comment: null,
    created_by: 'demo',
    created_at: date,
    values: [{ parameter: 'rigidez', value: 33, text: null, note: null, source_ref: null }],
  })
  const samples = [sample('1', '2010-03-01'), sample('2', '2024-03-01')]

  it('pide el informe completo o solo las variables marcadas, en los años elegidos', async () => {
    const report = vi
      .spyOn(transformersApi, 'report')
      .mockResolvedValue({ blob: new Blob(['x']), filename: 'Informe aceite DEMO.pptx' })
    const save = vi.spyOn(generatedReports, 'saveFile').mockImplementation(() => undefined)
    render(
      <TransformerReportDialog open onClose={() => undefined} detail={detail} samples={samples} />,
    )
    const download = screen.getByRole('button', { name: 'Descargar informe' })
    expect(
      screen.getByText('Todas las variables, 2 muestras de 2010 a 2024.', { exact: false }),
    ).toBeInTheDocument()
    fireEvent.click(download)
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith('tx-demo', {
        parameters: undefined,
        year_from: 2010,
        year_to: 2024,
      }),
    )
    expect(save).toHaveBeenCalled()
    expect(await screen.findByText(/Se descargó «Informe aceite DEMO.pptx»/)).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText(/Elegir variables/))
    expect(download).toBeDisabled()
    expect(screen.getByText('Marque al menos una variable.', { exact: false })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Rigidez dieléctrica'))
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2024' } })
    expect(screen.getByText('1 variable, 1 muestra de 2024.', { exact: false })).toBeInTheDocument()
    fireEvent.click(download)
    await waitFor(() =>
      expect(report).toHaveBeenLastCalledWith('tx-demo', {
        parameters: ['rigidez'],
        year_from: 2024,
        year_to: 2024,
      }),
    )
  })
})
