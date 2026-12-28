import { describe, expect, it } from 'vitest'

import { smoothPath, type XY } from '../../src/utils/smoothPath'

/** Punto de una cúbica de Bézier en t. */
function bezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
}

/** Tramos del path: [inicio, control 1, control 2, fin] en x e y. */
function segments(d: string): number[][][] {
  const numbers = d.match(/-?\d+(\.\d+)?/g)!.map(Number)
  const out: number[][][] = []
  let start = [numbers[0], numbers[1]]
  for (let i = 2; i + 5 < numbers.length + 1; i += 6) {
    const c1 = [numbers[i], numbers[i + 1]]
    const c2 = [numbers[i + 2], numbers[i + 3]]
    const end = [numbers[i + 4], numbers[i + 5]]
    out.push([start, c1, c2, end])
    start = end
  }
  return out
}

describe('curva suave de las gráficas', () => {
  const data: XY[] = [
    [0, 50],
    [10, 20],
    [20, 80],
    [30, 75],
    [40, 10],
  ]

  it('pasa exactamente por cada medición', () => {
    const d = smoothPath(data)
    expect(d.startsWith('M0,50')).toBe(true)
    const ends = segments(d).map((s) => s[3])
    expect(ends).toEqual(data.slice(1).map(([x, y]) => [x, y]))
  })

  it('no inventa picos: cada tramo queda entre sus dos puntos', () => {
    for (const [p0, c1, c2, p3] of segments(smoothPath(data, 4))) {
      const low = Math.min(p0[1], p3[1]) - 1e-6
      const high = Math.max(p0[1], p3[1]) + 1e-6
      for (let t = 0; t <= 1; t += 0.05) {
        const y = bezier(p0[1], c1[1], c2[1], p3[1], t)
        expect(y).toBeGreaterThanOrEqual(low)
        expect(y).toBeLessThanOrEqual(high)
      }
    }
  })

  it('con pocos puntos o x desordenadas dibuja rectas, como antes', () => {
    expect(smoothPath([])).toBe('')
    expect(
      smoothPath([
        [0, 1],
        [5, 2],
      ]),
    ).toBe('M0,1 L5,2')
    expect(
      smoothPath([
        [0, 1],
        [5, 2],
        [3, 0],
      ]),
    ).toBe('M0,1 L5,2 L3,0')
  })
  it('dos muestras del mismo día se unen en recta y el resto sigue suave', () => {
    const d = smoothPath([
      [0, 10],
      [10, 30],
      [20, 25],
      [20, 5],
      [30, 15],
      [40, 12],
      [50, 20],
    ])
    expect(d).toContain('L20,5')
    expect(d.split('C').length - 1).toBe(5)
  })
})
