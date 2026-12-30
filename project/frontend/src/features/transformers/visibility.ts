import type { ParameterGroup, TransformerDetail } from './types'

/**
 * Análisis de furanos oculto por decisión del usuario del 2026-12-28 (ADR-027 §11). El código
 * del servidor y los datos se conservan; poner `true` para volver a mostrarlo en la hoja de
 * vida, en «Añadir prueba», en «Automático con IA» y en el informe del aceite.
 */
export const SHOW_FURANS = false

export const isGroupVisible = (group: ParameterGroup): boolean => SHOW_FURANS || group !== 'furanos'

/** Detalle del transformador sin los parámetros de los grupos ocultos. */
export function withVisibleParameters(detail: TransformerDetail): TransformerDetail {
  if (SHOW_FURANS) return detail
  return { ...detail, parameters: detail.parameters.filter((p) => isGroupVisible(p.group)) }
}
