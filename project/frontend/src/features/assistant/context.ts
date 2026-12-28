import { createContext, useContext } from 'react'

import type { AssistantMessage, AssistantStatus } from './api'

export interface AssistantState {
  /** El usuario activó el asistente (preferencia guardada en el navegador). */
  enabled: boolean
  setEnabled: (value: boolean) => void
  open: boolean
  setOpen: (value: boolean) => void
  /** Llegó una respuesta con la ventana cerrada. */
  unread: boolean
  status: AssistantStatus | null
  statusError: string | null
  refreshStatus: () => void
  messages: AssistantMessage[]
  streaming: boolean
  error: string | null
  /** Envía una pregunta. Habilita y abre la ventana si estaba cerrada. */
  ask: (question: string) => void
  stop: () => void
  reset: () => void
}

export const AssistantContext = createContext<AssistantState | null>(null)

export function useAssistant(): AssistantState {
  const value = useContext(AssistantContext)
  if (!value) throw new Error('useAssistant debe usarse dentro de AssistantProvider.')
  return value
}
