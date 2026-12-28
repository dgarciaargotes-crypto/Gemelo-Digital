import { request } from '../assets/api'
import type { VibrationContext, VibrationResult, VibrationResultList } from './types'

export const vibrationReportsApi = {
  /** Lecturas de un motor, de la más antigua a la más reciente. */
  listForAsset: (assetId: string, signal?: AbortSignal) =>
    request<VibrationResultList>(
      `/api/v1/assets/${encodeURIComponent(assetId)}/vibration-results`,
      {},
      signal,
    ),
  /** Una lectura con sus espectros. */
  getResult: (resultId: string, signal?: AbortSignal) =>
    request<VibrationResult>(
      `/api/v1/vibration-results/${encodeURIComponent(resultId)}`,
      {},
      signal,
    ),
  /** Placa y hallazgos eléctricos que sirven para leer las vibraciones. */
  context: (assetId: string, signal?: AbortSignal) =>
    request<VibrationContext>(
      `/api/v1/assets/${encodeURIComponent(assetId)}/vibration-context`,
      {},
      signal,
    ),
}
