import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { createNdjsonParser, type AssistantEvent } from '../../src/features/assistant/api'
import { focusFromPath } from '../../src/features/assistant/focus'
import { Markdown } from '../../src/features/assistant/Markdown'

// Datos sintéticos de DEMOSTRACIÓN.
const ASSET = '0f8c2a52-7d1e-4b8e-9a51-3c2d1e0f9a77'

describe('asistente: lector NDJSON', () => {
  it('reúne líneas partidas entre fragmentos', () => {
    const events: AssistantEvent[] = []
    const parser = createNdjsonParser((event) => events.push(event))
    parser.push('{"type":"text","te')
    parser.push('xt":"Hola"}\n{"type":"text","text":" mundo"}\n{"type":')
    parser.push('"done"}')
    parser.flush()
    expect(events).toEqual([
      { type: 'text', text: 'Hola' },
      { type: 'text', text: ' mundo' },
      { type: 'done' },
    ])
  })
})

describe('asistente: pantalla actual', () => {
  it('reconoce el motor y la unidad por la ruta', () => {
    expect(focusFromPath(`/motores/${ASSET}/pruebas`)).toEqual({ asset_id: ASSET })
    expect(focusFromPath(`/inventario/${ASSET}`)).toEqual({ asset_id: ASSET })
    expect(focusFromPath('/unidades/u2')).toEqual({ unit_code: 'U2' })
    expect(focusFromPath('/normativas')).toBeNull()
  })
})

describe('asistente: Markdown de las respuestas', () => {
  it('muestra títulos, listas, negrita y tablas', () => {
    render(
      <Markdown
        text={[
          '## Equipos en precaución',
          '- **Motor DEMO A**: IP 1,2',
          '- Motor DEMO B',
          '',
          '| Motor | IP |',
          '|---|---|',
          '| DEMO A | 1,2 |',
        ].join('\n')}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Equipos en precaución' })).toBeInTheDocument()
    expect(screen.getByText('Motor DEMO A').tagName).toBe('STRONG')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('columnheader', { name: 'IP' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'DEMO A' })).toBeInTheDocument()
  })

  it('nunca interpreta HTML del modelo', () => {
    const { container } = render(<Markdown text={'<img src=x onerror="alert(1)"> texto'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror="alert(1)"> texto')
  })
})
