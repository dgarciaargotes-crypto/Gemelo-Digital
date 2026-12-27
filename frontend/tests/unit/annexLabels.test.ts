import { describe, expect, it } from 'vitest'

import { annexTitle } from '../../src/features/electricalReports/annexLabels'

describe('rótulos «Anexo» del informe eléctrico', () => {
  it('los quita de títulos, subtítulos y pestañas cuando están ocultos', () => {
    expect(annexTitle('Anexo 1.1 · Factor de potencia / tangente delta «Tip-Up»', false)).toBe(
      'Factor de potencia / tangente delta «Tip-Up»',
    )
    expect(annexTitle('Anexo 2.1.1 · Tendencia FPP Δ(dB)', false)).toBe('Tendencia FPP Δ(dB)')
    expect(annexTitle('2.4.1 · Circuito de potencia', false)).toBe('Circuito de potencia')
    expect(annexTitle('Ensayos OFF-LINE (Anexo 1)', false)).toBe('Ensayos OFF-LINE')
  })

  it('no toca otros títulos ni los rótulos cuando están visibles', () => {
    expect(annexTitle('Gráfica 7 · Resistencia de aislamiento', false)).toBe(
      'Gráfica 7 · Resistencia de aislamiento',
    )
    expect(annexTitle('Anexo 1.3 · Step voltage', true)).toBe('Anexo 1.3 · Step voltage')
  })
})
