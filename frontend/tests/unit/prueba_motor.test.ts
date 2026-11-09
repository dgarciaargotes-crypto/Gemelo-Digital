import { describe, expect, it } from 'vitest'

import { parsePoints } from '../../src/features/tests/helpers'
import {
  STATUS_LABELS,
  STATUS_TONES,
  formatSeconds,
  fromLocalInput,
  measurementValue,
  toLocalInput,
} from '../../src/features/tests/labels'

describe('PRUEBA_MOTOR: utilidades de la interfaz', () => {
  it('lee puntos pegados desde Excel o separados por punto y coma', () => {
    expect(parsePoints('1\t5200\t60\n2\t5100\n\n')).toEqual([
      { x: '1', y: '5200', elapsed_seconds: '60' },
      { x: '2', y: '5100', elapsed_seconds: null },
    ])
    expect(parsePoints('0,8; 0,62')).toEqual([{ x: '0,8', y: '0,62', elapsed_seconds: null }])
  })

  it('no usa el rojo crítico para estados de revisión y siempre los nombra', () => {
    for (const status of Object.keys(STATUS_TONES) as (keyof typeof STATUS_TONES)[]) {
      expect(STATUS_TONES[status]).not.toBe('danger')
      expect(STATUS_LABELS[status]).toBeTruthy()
    }
    expect(new Set(Object.values(STATUS_LABELS)).size).toBe(5)
  })

  it('conserva el instante al pasar por el campo de hora local', () => {
    const instant = '2026-11-05T14:15:00.000Z'
    expect(fromLocalInput(toLocalInput(instant))).toBe(instant)
  })

  it('muestra tiempos y valores de forma legible', () => {
    expect(formatSeconds('60')).toBe('1 min')
    expect(formatSeconds('600')).toBe('10 min')
    expect(formatSeconds('30')).toBe('30 s')
    expect(measurementValue(true)).toBe('Sí')
    expect(measurementValue(null)).toBe('—')
  })
})
