import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GenerateReportDialog } from '../../src/features/generatedReports/GenerateReportDialog'

const CANDIDATES = {
  electrical: {
    items: [
      {
        asset_id: 'a',
        name: 'Motor DEMO A',
        level: 'NORMAL',
        conflict_level: null,
        test_date: null,
        source: null,
      },
      {
        asset_id: 'b',
        name: 'Motor DEMO B',
        level: 'PRECAUCION',
        conflict_level: null,
        test_date: null,
        source: null,
      },
      {
        asset_id: 'c',
        name: 'Motor DEMO C',
        level: 'NORMAL',
        conflict_level: 'PRECAUCION',
        test_date: null,
        source: null,
      },
    ],
    campaigns: [{ report_id: 'r1', name: 'Informe año 2026', test_date: '2026-10-06' }],
  },
  vibration: {
    items: [{ asset_id: 'a', name: 'Motor DEMO A', level: 'rojo', test_date: null, source: null }],
    campaigns: [],
  },
}

function mockFetch(failure?: { status: number; code: string; message: string }) {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    calls.push({ url, init })
    if (url.includes('/generated-reports/candidates')) {
      const kind = new URL(url, 'http://localhost').searchParams.get('kind') as
        'electrical' | 'vibration'
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => CANDIDATES[kind],
      } as Response)
    }
    if (failure) {
      return Promise.resolve({
        ok: false,
        status: failure.status,
        json: async () => ({ error: { code: failure.code, message: failure.message } }),
      } as Response)
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      blob: async () => new Blob(['pptx']),
      headers: new Headers({
        'Content-Disposition':
          'attachment; filename="x.pptx"; filename*=UTF-8\'\'Informe%20pruebas%20el%C3%A9ctricas%20U1.pptx',
      }),
    } as unknown as Response)
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('Generar informe en PowerPoint', () => {
  it('cuenta los motores por criticidad, incluye las contradicciones y descarga el archivo', async () => {
    const calls = mockFetch()
    const createUrl = vi.fn(() => 'blob:demo')
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }),
    )
    const user = userEvent.setup()
    render(<GenerateReportDialog open onClose={() => {}} unitCode="U1" unitName="Unidad 1" />)

    expect(await screen.findByText('Se incluirán 3 motores.')).toBeInTheDocument()
    // Conteos por condición declarada, y los que entran además por contradicción.
    const caution = screen.getByRole('checkbox', { name: /Precaución/ }).closest('label')!
    expect(caution).toHaveTextContent('1 + 1 por contradicción')

    // Sin Normal: entran B (Precaución) y C (el resumen dice Normal, los anexos Precaución).
    await user.click(screen.getByRole('checkbox', { name: /Normal/ }))
    expect(screen.getByText('Se incluirán 2 motores.')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: /Precaución/ }))
    expect(
      screen.getByText('Ningún motor cumple el alcance y la criticidad elegidos.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generar PowerPoint' })).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: /Precaución/ }))
    // Alcance por motores: la contradicción se avisa en la lista.
    await user.click(screen.getByRole('radio', { name: 'Motores seleccionados' }))
    const list = screen.getByRole('list', { name: 'Motores del informe' })
    expect(within(list).getByText(/el listado 7\.1, Precaución/)).toBeInTheDocument()
    await user.click(within(list).getByRole('checkbox', { name: /Motor DEMO B/ }))
    expect(screen.getByText('Se incluirán 1 motor.')).toBeInTheDocument()
    // Por omisión, comentarios propios; se elige el texto de la contratista.
    expect(
      screen.getByRole('radio', { name: 'Con comentarios propios (recuadro en blanco)' }),
    ).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Con los comentarios de la contratista' }))

    await user.click(screen.getByRole('button', { name: 'Generar PowerPoint' }))
    expect(
      await screen.findByText(/Se descargó «Informe pruebas eléctricas U1.pptx»/),
    ).toBeInTheDocument()
    const post = calls.find((call) => call.init?.method === 'POST')
    expect(post?.url).toContain('/api/v1/units/U1/generated-reports/electrical')
    const body = JSON.parse(String(post?.init?.body))
    expect(body.asset_ids).toEqual(['b'])
    expect(body.levels).not.toContain('NORMAL')
    expect(body.comments).toBe('contractor')
    expect(createUrl).toHaveBeenCalledOnce()
  })

  it('cambia a vibraciones con su propia criticidad', async () => {
    const calls = mockFetch()
    const user = userEvent.setup()
    render(<GenerateReportDialog open onClose={() => {}} unitCode="U1" unitName="Unidad 1" />)
    await screen.findByText('Se incluirán 3 motores.')

    await user.click(screen.getByRole('radio', { name: /Pruebas de vibraciones/ }))
    await waitFor(() => expect(screen.getByText('Se incluirán 1 motor.')).toBeInTheDocument())
    expect(screen.getByRole('checkbox', { name: /Rojo/ })).toBeChecked()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(calls.some((call) => call.url.includes('kind=vibration'))).toBe(true)
  })

  it('desde un motor abre con ese motor seleccionado', async () => {
    mockFetch()
    render(
      <GenerateReportDialog
        open
        onClose={() => {}}
        unitCode="U1"
        unitName="Unidad 1"
        motor={{ id: 'a', name: 'Motor DEMO A' }}
      />,
    )
    expect(await screen.findByText('Se incluirán 1 motor.')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Informe resumen de Motor DEMO A' }),
    ).toBeInTheDocument()
  })
})

describe('Generar informe: errores y campaña', () => {
  it('muestra el error del servidor sin descargar nada', async () => {
    mockFetch({ status: 422, code: 'empty_selection', message: 'Ningún motor cumple el alcance.' })
    const user = userEvent.setup()
    render(<GenerateReportDialog open onClose={() => {}} unitCode="U1" unitName="Unidad 1" />)
    await screen.findByText('Se incluirán 3 motores.')
    await user.click(screen.getByRole('button', { name: 'Generar PowerPoint' }))
    expect(await screen.findByText('Ningún motor cumple el alcance.')).toBeInTheDocument()
    expect(screen.queryByText(/Se descargó/)).not.toBeInTheDocument()
  })

  it('envía la campaña elegida', async () => {
    const calls = mockFetch()
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:demo'), revokeObjectURL: vi.fn() }),
    )
    const user = userEvent.setup()
    render(<GenerateReportDialog open onClose={() => {}} unitCode="U1" unitName="Unidad 1" />)
    await screen.findByText('Se incluirán 3 motores.')
    await user.selectOptions(screen.getByRole('combobox', { name: /Campaña/ }), 'r1')
    expect(calls.some((call) => call.url.includes('report_id=r1'))).toBe(true)
    await screen.findByText('Se incluirán 3 motores.')
    await user.click(screen.getByRole('button', { name: 'Generar PowerPoint' }))
    await screen.findByText(/Se descargó/)
    const post = calls.find((call) => call.init?.method === 'POST')
    expect(JSON.parse(String(post?.init?.body)).report_id).toBe('r1')
  })
})
