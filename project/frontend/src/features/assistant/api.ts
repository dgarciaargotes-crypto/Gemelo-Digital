import { API_BASE_URL } from '../../services/api'

const API = `${API_BASE_URL}/api/v1/assistant`
const STATUS_TIMEOUT_MS = 30_000

export interface AssistantQuickPrompt {
  id: string
  label: string
  prompt: string
}

export interface AssistantStatus {
  provider: string
  provider_label: string
  model: string
  configured: boolean
  message: string
  knowledge: {
    motors: number
    reports: number
    results: number
    executions: number
    evaluations: number
    normative_references: number
    normative_files: number
    characters: number
    warnings: string[]
  }
  quick_prompts: AssistantQuickPrompt[]
}

export interface AssistantMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AssistantFocus {
  asset_id?: string
  unit_code?: string
}

export type AssistantEvent =
  { type: 'text'; text: string } | { type: 'done' } | { type: 'error'; message: string }

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } }
    if (body.error?.message) return body.error.message
  } catch {
    // Respuesta sin sobre de error.
  }
  return `El asistente respondió con estado ${response.status}.`
}

/** Convierte un flujo NDJSON en eventos; tolera líneas partidas entre fragmentos. */
export function createNdjsonParser(onEvent: (event: AssistantEvent) => void) {
  let buffer = ''
  return {
    push(chunk: string) {
      buffer += chunk
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (line) onEvent(JSON.parse(line) as AssistantEvent)
        newline = buffer.indexOf('\n')
      }
    },
    flush() {
      const line = buffer.trim()
      buffer = ''
      if (line) onEvent(JSON.parse(line) as AssistantEvent)
    },
  }
}

export const assistantApi = {
  async status(signal?: AbortSignal): Promise<AssistantStatus> {
    const timeout = AbortSignal.timeout(STATUS_TIMEOUT_MS)
    const response = await fetch(`${API}/status`, {
      headers: { Accept: 'application/json' },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (!response.ok) throw new Error(await errorMessage(response))
    return (await response.json()) as AssistantStatus
  },

  /** Envía la conversación y entrega la respuesta por fragmentos. */
  async chat(
    messages: AssistantMessage[],
    focus: AssistantFocus | null,
    onEvent: (event: AssistantEvent) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const response = await fetch(`${API}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
      body: JSON.stringify({ messages, focus }),
      signal,
    })
    if (!response.ok || !response.body) throw new Error(await errorMessage(response))
    const parser = createNdjsonParser(onEvent)
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parser.push(value)
    }
    parser.flush()
  },
}
