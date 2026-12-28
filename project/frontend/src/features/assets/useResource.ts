import { useCallback, useEffect, useState } from 'react'

import { getErrorMessage, isAbortError } from '../../services/api'

interface ResourceState<T> {
  data: T | null
  loading: boolean
  error: string | null
}

/**
 * Carga un recurso de la API y lo vuelve a cargar cuando cambia `key`.
 * Conserva los datos anteriores mientras recarga para evitar parpadeos en tablas.
 */
export function useResource<T>(loader: (signal: AbortSignal) => Promise<T>, key: string) {
  const [state, setState] = useState<ResourceState<T>>({ data: null, loading: true, error: null })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState((previous) => ({ ...previous, loading: true, error: null }))
    loader(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null })
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return
        setState((previous) => ({ ...previous, loading: false, error: getErrorMessage(error) }))
      })
    return () => controller.abort()
    // `loader` se recrea en cada render; `key` describe sus dependencias reales.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reloadKey])

  const reload = useCallback(() => setReloadKey((value) => value + 1), [])
  return { ...state, reload }
}
