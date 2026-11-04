import { createContext, useContext } from 'react'

import type { HealthResponse } from '../../types/api'

export type SystemPhase = 'loading' | 'ok' | 'degraded' | 'offline'

export interface SystemStatusValue {
  phase: SystemPhase
  data: HealthResponse | null
  error: string | null
  checkedAt: Date | null
  isRefreshing: boolean
  refresh: () => void
}

export const SystemStatusContext = createContext<SystemStatusValue | null>(null)

export function useSystemStatus(): SystemStatusValue {
  const context = useContext(SystemStatusContext)
  if (!context) {
    throw new Error('useSystemStatus debe usarse dentro de SystemStatusProvider.')
  }
  return context
}
