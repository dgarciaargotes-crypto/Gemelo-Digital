import type { AssistantFocus } from './api'

/** Qué está viendo el usuario, según la ruta: motor o unidad. */
export function focusFromPath(pathname: string): AssistantFocus | null {
  const motor = /^\/(?:motores|inventario)\/([0-9a-f-]{36})(?:\/|$)/i.exec(pathname)
  if (motor) return { asset_id: motor[1] }
  const unit = /^\/unidades\/([a-z0-9]+)(?:\/|$)/i.exec(pathname)
  if (unit) return { unit_code: unit[1].toUpperCase() }
  return null
}
