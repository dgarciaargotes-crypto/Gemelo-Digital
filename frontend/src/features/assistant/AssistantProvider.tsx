import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

import { getErrorMessage, isAbortError } from '../../services/api'
import { assistantApi, type AssistantMessage, type AssistantStatus } from './api'
import { AssistantContext, type AssistantState } from './context'
import { focusFromPath } from './focus'

const ENABLED_KEY = 'gemelo.asistente.habilitado'

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(ENABLED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Estado del asistente para toda la aplicación: la conversación sobrevive a la
 * navegación entre páginas, pero no se guarda en el servidor (ADR-025).
 */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [enabled, setEnabledState] = useState(readEnabled)
  const [open, setOpenState] = useState(false)
  // Respuesta terminada con la ventana cerrada: el botón flotante lo avisa.
  const [unread, setUnread] = useState(false)
  const openRef = useRef(false)
  const [status, setStatus] = useState<AssistantStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const controller = useRef<AbortController | null>(null)
  const pathRef = useRef(pathname)
  useEffect(() => {
    pathRef.current = pathname
  }, [pathname])

  const refreshStatus = useCallback(() => {
    setStatusError(null)
    assistantApi
      .status()
      .then(setStatus)
      .catch((reason: unknown) => setStatusError(getErrorMessage(reason)))
  }, [])

  useEffect(() => {
    if (enabled && !status) refreshStatus()
  }, [enabled, status, refreshStatus])

  const setOpen = useCallback((value: boolean) => {
    openRef.current = value
    setOpenState(value)
    if (value) setUnread(false)
  }, [])

  const setEnabled = useCallback(
    (value: boolean) => {
      setEnabledState(value)
      if (!value) {
        controller.current?.abort()
        setOpen(false)
      }
      try {
        window.localStorage.setItem(ENABLED_KEY, value ? '1' : '0')
      } catch {
        // Sin almacenamiento local la preferencia dura solo esta sesión.
      }
    },
    [setOpen],
  )

  const stop = useCallback(() => controller.current?.abort(), [])

  const ask = useCallback(
    (question: string) => {
      const text = question.trim()
      if (!text || controller.current) return
      setEnabled(true)
      setOpen(true)
      setError(null)
      const history: AssistantMessage[] = [...messages, { role: 'user', content: text }]
      setMessages([...history, { role: 'assistant', content: '' }])
      setStreaming(true)
      const current = new AbortController()
      controller.current = current

      const append = (chunk: string) =>
        setMessages((list) => {
          const next = list.slice()
          const last = next[next.length - 1]
          next[next.length - 1] = { ...last, content: last.content + chunk }
          return next
        })

      assistantApi
        .chat(
          history,
          focusFromPath(pathRef.current),
          (event) => {
            if (event.type === 'text') append(event.text)
            else if (event.type === 'error') setError(event.message)
          },
          current.signal,
        )
        .catch((reason: unknown) => {
          if (!isAbortError(reason)) setError(getErrorMessage(reason))
        })
        .finally(() => {
          controller.current = null
          setStreaming(false)
          if (!openRef.current) setUnread(true)
          // Una respuesta vacía (error antes del primer fragmento) no queda en el historial,
          // pero sí la pregunta, para poder reintentarla.
          setMessages((list) => {
            const last = list[list.length - 1]
            return last?.role === 'assistant' && !last.content.trim() ? list.slice(0, -1) : list
          })
        })
    },
    [messages, setEnabled, setOpen],
  )

  const reset = useCallback(() => {
    controller.current?.abort()
    setMessages([])
    setError(null)
  }, [])

  useEffect(() => () => controller.current?.abort(), [])

  const value = useMemo<AssistantState>(
    () => ({
      enabled,
      setEnabled,
      open,
      setOpen,
      unread,
      status,
      statusError,
      refreshStatus,
      messages,
      streaming,
      error,
      ask,
      stop,
      reset,
    }),
    [
      enabled,
      setEnabled,
      open,
      setOpen,
      unread,
      status,
      statusError,
      refreshStatus,
      messages,
      streaming,
      error,
      ask,
      stop,
      reset,
    ],
  )

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>
}
