import type { Condition, ElectricalReport } from './types'

/** Series de las gráficas: solo paleta GECELCA. */
export const PALETTE = ['#0050b6', '#00a54e', '#002f6d', '#7f7f7f', '#91d9ea']

const formatters = new Map<number, Intl.NumberFormat>()

/** Número con coma decimal, como en el informe original. */
export function fmtNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  let formatter = formatters.get(digits)
  if (!formatter) {
    formatter = new Intl.NumberFormat('es-CO', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    formatters.set(digits, formatter)
  }
  return formatter.format(value)
}

/** aaaa-mm-dd → dd/mm/aaaa. */
export function fmtDate(value: string | null | undefined): string {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value
}

export const CONDITION_LEVELS: { code: Condition; label: string; hint: string }[] = [
  { code: 'NORMAL', label: 'Normal', hint: 'No requiere intervención' },
  { code: 'OBSERVACION', label: 'Observación', hint: 'Aumentar la frecuencia de pruebas' },
  { code: 'PRECAUCION', label: 'Precaución', hint: 'Requiere intervención planeada' },
  { code: 'SEVERO', label: 'Severo', hint: 'Requiere intervención prioritaria' },
  { code: 'NO TEST', label: 'No test', hint: 'Motor no intervenido' },
]

export const CONDITION_OPTIONS: Condition[] = [
  'NORMAL',
  'OBSERVACION',
  'PRECAUCION',
  'SEVERO',
  'NO TEST',
  'NO APLICA',
]

export function conditionLabel(value: string | null | undefined): string {
  if (!value) return 'Sin dato'
  return (
    (
      {
        NORMAL: 'Normal',
        OBSERVACION: 'Observación',
        PRECAUCION: 'Precaución',
        SEVERO: 'Severo',
        'NO TEST': 'No test',
        'NO APLICA': 'No aplica',
      } as Record<string, string>
    )[value] ?? value
  )
}

/** Clase CSS del color de condición (paleta GECELCA, ELECTRICAL_REPORT_IMPORT §7.2). */
export function conditionTone(value: string | null | undefined): string {
  switch (value) {
    case 'NORMAL':
      return 'normal'
    case 'OBSERVACION':
      return 'observacion'
    case 'PRECAUCION':
      return 'precaucion'
    case 'SEVERO':
      return 'severo'
    // Alarmas del software de vibraciones: mismos tonos, con su nombre escrito aparte.
    case 'verde':
      return 'normal'
    case 'amarillo':
      return 'precaucion'
    case 'naranja':
      return 'naranja'
    case 'rojo':
      return 'severo'
    default:
      return 'neutral'
  }
}

/** Nombre visible de un informe: el que le dio el usuario, o el del PDF. */
export function reportLabel(report: {
  name?: string | null
  title?: string | null
  original_filename?: string
}): string {
  return report.name || report.title || report.original_filename || 'Informe'
}

/**
 * Condición de cada motor según su prueba MÁS RECIENTE (por fecha de prueba, no
 * por fecha de carga). Un informe antiguo subido después no reemplaza a uno
 * más nuevo; un motor sin prueba en la última campaña muestra su prueba anterior.
 */
export function latestByAsset(
  reports: ElectricalReport[],
): Map<string, { condicion: Condition | null; fecha: string | null; informe: string }> {
  const out = new Map<
    string,
    { condicion: Condition | null; fecha: string | null; informe: string }
  >()
  for (const report of reports) {
    for (const motor of report.motors) {
      if (!motor.asset_id) continue
      const fecha = motor.fecha_prueba ?? null
      if (!fecha && motor.condicion_global !== 'NO TEST') continue
      const current = out.get(motor.asset_id)
      const better =
        !current || (fecha !== null && (current.fecha === null || fecha > current.fecha))
      if (better)
        out.set(motor.asset_id, {
          condicion: motor.condicion_global,
          fecha,
          informe: reportLabel(report),
        })
    }
  }
  return out
}

/**
 * Posición de cada motor en el listado 7.1 de su informe más reciente (los informes
 * llegan del más reciente al más antiguo y sus motores en el orden del listado).
 */
export function reportOrder(reports: ElectricalReport[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const report of reports) {
    report.motors.forEach((motor, index) => {
      if (motor.asset_id && !out.has(motor.asset_id)) out.set(motor.asset_id, index)
    })
  }
  return out
}
