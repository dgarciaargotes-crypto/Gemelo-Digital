import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { getErrorMessage, getHealth, isAbortError } from '../../services/api'
import { SystemStatusContext, type SystemPhase, type SystemStatusValue } from './system-context'
import type { HealthResponse } from '../../types/api'

interface InternalState {
  phase: SystemPhase
  data: HealthResponse | null
  error: string | null
  checkedAt: Date | null
  isRefreshing: boolean
}

const initialState: InternalState = {
  phase: 'loading',
  data: null,
  error: null,
  checkedAt: null,
  isRefreshing: false,
}

export function SystemStatusProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<InternalState>(initialState)
  const activeRequest = useRef<AbortController | null>(null)

  const load = useCallback(async (signal: AbortSignal) => {
    setState((previous) => ({ ...previous, isRefreshing: true }))

    try {
      const data = await getHealth(signal)
      if (signal.aborted) return
      setState({
        phase: data.status === 'ok' ? 'ok' : 'degraded',
        data,
        error: null,
        checkedAt: new Date(),
        isRefreshing: false,
      })
    } catch (error) {
      if (isAbortError(error) || signal.aborted) return
      setState({
        phase: 'offline',
        data: null,
        error: getErrorMessage(error),
        checkedAt: new Date(),
        isRefreshing: false,
      })
    }
  }, [])

  const refresh = useCallback(() => {
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    void load(controller.signal)
  }, [load])

  useEffect(() => {
    const controller = new AbortController()
    activeRequest.current = controller
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const value = useMemo<SystemStatusValue>(() => ({ ...state, refresh }), [state, refresh])

  return <SystemStatusContext.Provider value={value}>{children}</SystemStatusContext.Provider>
}
