import type { Sample, SampleValue, TransformerParameter } from './types'

const NUMBER = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 4 })
const DAY = new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

export function fmtNumber(value: number): string {
  return NUMBER.format(value)
}

/** aaaa-mm-dd → «09 jul 2025» sin desfase de zona horaria. */
export function fmtDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return DAY.format(new Date(y, (m ?? 1) - 1, d ?? 1))
}

/** Valor tal como se registró: número o texto («<0,02», diagnóstico). */
export function fmtValue(value: SampleValue | undefined): string {
  if (!value) return '—'
  if (value.value !== null && !value.text) return fmtNumber(value.value)
  if (value.text) return value.text
  return '—'
}

/** «<11,3» o «>1960»: cota con número, que se puede graficar hueca. */
export function boundNumber(text: string | null): number | null {
  if (!text) return null
  const match = /^\s*[<>]=?\s*([0-9]+(?:[.,][0-9]+)?)\s*$/.exec(text)
  return match ? Number(match[1].replace(',', '.')) : null
}

/** Número digitado con coma o punto decimal. */
export function parseInputNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.')
  if (!cleaned) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

export function valueOf(sample: Sample, key: string): SampleValue | undefined {
  return sample.values.find((v) => v.parameter === key)
}

export function yearOf(sample: Sample): string {
  return sample.sample_date.slice(0, 4)
}

/**
 * Colores de serie de respaldo (variables CSS de `.chartBox`, paleta GECELCA).
 * Solo se usan si una variable no tiene color propio en `PARAM_COLORS`.
 */
export const SERIES_COLORS = [
  'var(--tx-series-1)',
  'var(--tx-series-2)',
  'var(--tx-series-3)',
  'var(--tx-series-4)',
]

/** Claro y oscuro de cada color con nombre (paleta de la skill dataviz + GECELCA). */
const TONES = {
  azul: ['#257de0', '#338ced'],
  aqua: ['#00b894', '#00a888'],
  naranja: ['#f47230', '#e76624'],
  gris: ['#7f7f7f', '#b0b0b0'],
  violeta: ['#6a4ce2', '#9887ef'],
  magenta: ['#ee7fac', '#e24d8b'],
  cafe: ['#9a6324', '#c9965a'],
  marino: ['#002f6d', '#91d9ea'],
  verde: ['#008a17', '#0aac23'],
} as const

/**
 * Color propio de cada variable (decisión del usuario del 2026-12-20; excepción a
 * la regla 45, ADR-027). El orden de cada grupo sigue el orden de sus tarjetas y
 * se eligió con el validador de la skill dataviz para que dos vecinas se
 * distingan también con daltonismo, en tema claro y oscuro. Rojo y amarillo
 * quedan fuera: están reservados para estados críticos y de precaución.
 */
export const PARAM_COLORS: Record<string, keyof typeof TONES> = {
  rigidez: 'azul',
  agua: 'aqua',
  neutralizacion: 'naranja',
  gravedad: 'gris',
  tension_interfacial: 'violeta',
  agua_papel: 'magenta',
  indice_calidad: 'cafe',
  fp100: 'marino',
  fp25: 'verde',
  h2: 'azul',
  co: 'naranja',
  ch4: 'aqua',
  c2h4: 'violeta',
  c2h6: 'magenta',
  c2h2: 'verde',
  rogers_ch4_h2: 'aqua',
  rogers_c2h4_c2h6: 'violeta',
  rogers_c2h2_c2h4: 'verde',
  dorn_ch4_h2: 'aqua',
  dorn_c2h2_c2h4: 'azul',
  dorn_c2h6_c2h2: 'verde',
  dorn_c2h2_ch4: 'violeta',
  // Furanos (2026-12-27): mismas vecinas que en gases y en el aceite, ya validadas.
  furan_2fal: 'azul',
  furan_5hmf: 'naranja',
  furan_2fol: 'aqua',
  furan_2acf: 'violeta',
  furan_5mef: 'magenta',
  furan_total: 'cafe',
  dp_chendong: 'marino',
}

export function paramColor(key: string, theme: 'light' | 'dark', fallback = 0): string {
  const tone = PARAM_COLORS[key]
  return tone
    ? TONES[tone][theme === 'dark' ? 1 : 0]
    : SERIES_COLORS[fallback % SERIES_COLORS.length]
}

/**
 * DP estimado del papel con la ecuación de Chendong, a partir del 2-FAL en ppb
 * (µg/kg): DP = (1,51 − log10 2-FAL[mg/kg]) / 0,0035. Igual que el servidor
 * (transformers.chendong_dp, ADR-027 §11). `null` si el 2-FAL no es positivo.
 */
export function chendongDp(furfuralPpb: number): number | null {
  if (!(furfuralPpb > 0)) return null
  return Math.round((1.51 - Math.log10(furfuralPpb / 1000)) / 0.0035)
}

export function unitLabel(param: TransformerParameter): string {
  return param.unit ? `${param.label} (${param.unit})` : param.label
}
