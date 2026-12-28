import { useCallback, useEffect, useState } from 'react'

import { getErrorMessage, getUnits, isAbortError } from '../../services/api'
import type { Unit } from '../../types/api'

interface UnitsState {
  units: Unit[]
  loading: boolean
  error: string | null
}

export function useUnits() {
  const [state, setState] = useState<UnitsState>({ units: [], loading: true, error: null })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState((previous) => ({ ...previous, loading: true, error: null }))

    getUnits(controller.signal)
      .then((units) => {
        if (!controller.signal.aborted) {
          setState({ units, loading: false, error: null })
        }
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return
        setState({ units: [], loading: false, error: getErrorMessage(error) })
      })

    return () => controller.abort()
  }, [reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  return { ...state, reload }
}
