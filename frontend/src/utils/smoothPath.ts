/**
 * Trazo suave para las gráficas de línea (decisión del usuario del 2026-12-21).
 *
 * La curva pasa EXACTAMENTE por cada medición: no cambia, no promedia ni oculta
 * ningún valor. Es una curva cúbica monótona (Fritsch–Carlson, como la «monotone»
 * de d3): entre dos puntos nunca sube por encima del mayor ni baja por debajo del
 * menor, así que no inventa picos ni valles que no estén en los datos.
 *
 * La curva se arma por tramos en los que x aumenta: dos puntos con la misma x
 * (dos muestras del mismo día) o con x hacia atrás se unen con una recta, y un
 * tramo de menos de tres puntos también va en recta, igual que antes.
 */

export type XY = readonly [number, number]

function num(value: number, digits: number): string {
  return String(Number(value.toFixed(digits)))
}

/** Tangentes monótonas en cada punto (Fritsch–Carlson). */
function tangents(points: readonly XY[]): number[] {
  const n = points.length
  const secant: number[] = []
  for (let i = 0; i < n - 1; i += 1) {
    secant.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]))
  }
  const m: number[] = new Array<number>(n)
  m[0] = secant[0]
  m[n - 1] = secant[n - 2]
  for (let i = 1; i < n - 1; i += 1) {
    // Cambio de sentido (o tramo plano): tangente horizontal, el punto es un extremo.
    m[i] = secant[i - 1] * secant[i] <= 0 ? 0 : (secant[i - 1] + secant[i]) / 2
  }
  for (let i = 0; i < n - 1; i += 1) {
    if (secant[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    const a = m[i] / secant[i]
    const b = m[i + 1] / secant[i]
    const s = a * a + b * b
    if (s > 9) {
      const t = 3 / Math.sqrt(s)
      m[i] = t * a * secant[i]
      m[i + 1] = t * b * secant[i]
    }
  }
  return m
}

/** Un tramo con x en aumento estricto; empieza con `move` (M o L). */
function run(points: readonly XY[], digits: number, move: 'M' | 'L'): string {
  const f = (v: number) => num(v, digits)
  let d = `${move}${f(points[0][0])},${f(points[0][1])}`
  if (points.length < 3) {
    for (const [x, y] of points.slice(1)) d += ` L${f(x)},${f(y)}`
    return d
  }
  const m = tangents(points)
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    const h = (x1 - x0) / 3
    d +=
      ` C${f(x0 + h)},${f(y0 + m[i] * h)}` +
      ` ${f(x1 - h)},${f(y1 - m[i + 1] * h)}` +
      ` ${f(x1)},${f(y1)}`
  }
  return d
}

/** Atributo `d` de un `<path>` que une los puntos con una curva suave. */
export function smoothPath(points: readonly XY[], digits = 1): string {
  if (points.length === 0) return ''
  const runs: XY[][] = [[points[0]]]
  for (let i = 1; i < points.length; i += 1) {
    if (points[i][0] > points[i - 1][0]) runs[runs.length - 1].push(points[i])
    else runs.push([points[i]])
  }
  return runs.map((points, k) => run(points, digits, k === 0 ? 'M' : 'L')).join(' ')
}
