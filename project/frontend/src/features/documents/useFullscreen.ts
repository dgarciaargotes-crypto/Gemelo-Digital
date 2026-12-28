import { useCallback, useEffect, useState, type RefObject } from 'react'

/**
 * Pantalla completa para un visor. Usa la API del navegador; donde no existe
 * (Safari en iPhone) o la rechaza, el visor ocupa toda la ventana con CSS.
 * Esc sale en los dos casos.
 */
export function useFullscreen(target: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const sync = () =>
      setNative(
        document.fullscreenElement !== null && document.fullscreenElement === target.current,
      )
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [target])

  // Respaldo: Esc cierra y la página de fondo no se desplaza.
  useEffect(() => {
    if (!fallback) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFallback(false)
    }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
    }
  }, [fallback])

  const toggle = useCallback(() => {
    if (fallback) {
      setFallback(false)
      return
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    const node = target.current
    if (node && typeof node.requestFullscreen === 'function') {
      node.requestFullscreen().catch(() => setFallback(true))
    } else {
      setFallback(true)
    }
  }, [fallback, target])

  return { active: native || fallback, fallback, toggle }
}
