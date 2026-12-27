import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation } from 'react-router-dom'

import {
  CloseIcon,
  CollapseIcon,
  ExpandIcon,
  RefreshIcon,
  SendIcon,
  SparkIcon,
  StopIcon,
} from '../../components/icons/Icons'
import { cx } from '../../utils/cx'
import styles from './Assistant.module.css'
import { useAssistant } from './context'
import { focusFromPath } from './focus'
import { Markdown } from './Markdown'
import { focusPrompt } from './prompts'
import { ThinkingIndicator } from './ThinkingIndicator'

/** El asistente solo se ofrece en Configuración (y sus subpáginas). */
function isSettingsPath(pathname: string): boolean {
  return pathname === '/configuracion' || pathname.startsWith('/configuracion/')
}

/**
 * Botón flotante y ventana emergente del asistente. Solo en Configuración: pedido del usuario
 * del 2026-12-27, el asistente se quita de la sección de motores y solo se usa desde allí.
 */
export function AssistantWindow() {
  const assistant = useAssistant()
  const { pathname } = useLocation()
  const titleId = useId()
  const [draft, setDraft] = useState('')
  const [wide, setWide] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  const { open, setOpen, messages, streaming } = assistant
  const focused = focusPrompt(focusFromPath(pathname))

  useEffect(() => {
    if (open) input.current?.focus()
    else if (wasOpen.current) launcher.current?.focus()
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages, streaming, assistant.error])

  if (!assistant.enabled || !isSettingsPath(pathname)) return null

  if (!open) {
    return (
      <button
        ref={launcher}
        type="button"
        className={cx(
          styles.launcher,
          streaming && styles.launcherBusy,
          assistant.unread && styles.launcherUnread,
        )}
        onClick={() => setOpen(true)}
        aria-label={
          assistant.unread
            ? 'Abrir el asistente técnico: hay una respuesta nueva'
            : streaming
              ? 'Abrir el asistente técnico: está respondiendo'
              : 'Abrir el asistente técnico'
        }
      >
        <SparkIcon />
        <span className={styles.launcherLabel}>
          {streaming ? 'Analizando…' : assistant.unread ? 'Respuesta lista' : 'Asistente'}
        </span>
        {assistant.unread ? <span className={styles.badge} aria-hidden="true" /> : null}
      </button>
    )
  }

  const status = assistant.status
  const ready = Boolean(status?.configured)

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (!draft.trim() || streaming || !ready) return
    assistant.ask(draft)
    setDraft('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  const quick = [
    ...(focused ? [{ id: 'focus', label: focused.label, prompt: focused.prompt }] : []),
    ...(status?.quick_prompts ?? []),
  ]

  return (
    <section
      className={cx(styles.window, wide && styles.windowWide)}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false)
      }}
    >
      <header className={styles.windowHeader}>
        <span
          className={cx(styles.windowIcon, streaming && styles.windowIconBusy)}
          aria-hidden="true"
        >
          <SparkIcon />
        </span>
        <div className={styles.windowTitles}>
          <h2 id={titleId} className={styles.windowTitle}>
            Asistente técnico
          </h2>
          <p className={styles.windowSubtitle}>
            {status
              ? status.configured
                ? `${status.provider_label} · ${status.model}`
                : 'Sin configurar'
              : assistant.statusError
                ? 'Sin conexión con el backend'
                : 'Comprobando…'}
          </p>
        </div>
        <div className={styles.windowActions}>
          <button
            type="button"
            className={styles.iconButton}
            onClick={assistant.reset}
            disabled={!messages.length && !assistant.error}
            title="Nueva conversación"
            aria-label="Nueva conversación"
          >
            <RefreshIcon />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setWide((value) => !value)}
            title={wide ? 'Reducir ventana' : 'Ampliar ventana'}
            aria-label={wide ? 'Reducir ventana' : 'Ampliar ventana'}
          >
            {wide ? <CollapseIcon /> : <ExpandIcon />}
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setOpen(false)}
            title="Cerrar"
            aria-label="Cerrar el asistente"
          >
            <CloseIcon />
          </button>
        </div>
      </header>

      <div ref={scroller} className={styles.conversation} aria-live="polite" aria-busy={streaming}>
        {status && !status.configured ? (
          <div className={styles.notice}>
            <p className={styles.noticeTitle}>Falta configurar el proveedor de IA</p>
            <p>{status.message}</p>
            <p className={styles.noticeHint}>
              Tras guardar la clave, reinicie el backend y pulse «Comprobar de nuevo».
            </p>
            <button type="button" className={styles.chip} onClick={assistant.refreshStatus}>
              Comprobar de nuevo
            </button>
          </div>
        ) : null}
        {assistant.statusError ? (
          <div className={styles.notice}>
            <p className={styles.noticeTitle}>No se pudo consultar el asistente</p>
            <p>{assistant.statusError}</p>
            <button type="button" className={styles.chip} onClick={assistant.refreshStatus}>
              Reintentar
            </button>
          </div>
        ) : null}

        {!messages.length ? (
          <div className={styles.intro}>
            <p>
              Analizo los resultados de todas las pruebas y las normas cargadas para señalar equipos
              en precaución, resultados atípicos y conclusiones con su fuente.
            </p>
            {status ? (
              <p className={styles.introMeta}>
                Base de conocimiento: {status.knowledge.results} resultados de{' '}
                {status.knowledge.reports} informes, {status.knowledge.motors} motores,{' '}
                {status.knowledge.normative_references} normas ({status.knowledge.normative_files}{' '}
                PDF) y {status.knowledge.evaluations} evaluaciones técnicas.
              </p>
            ) : null}
            {ready ? (
              <div className={styles.chips} role="group" aria-label="Consultas sugeridas">
                {quick.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.chip}
                    onClick={() => assistant.ask(item.prompt)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {messages.map((message, index) => (
          <article
            key={index}
            className={cx(styles.message, message.role === 'user' ? styles.user : styles.bot)}
            aria-label={message.role === 'user' ? 'Su pregunta' : 'Respuesta del asistente'}
          >
            {message.role === 'user' ? (
              <p className={styles.userText}>{message.content}</p>
            ) : message.content ? (
              <>
                <Markdown text={message.content} />
                {streaming && index === messages.length - 1 ? (
                  <span className={styles.caret} aria-hidden="true" />
                ) : null}
              </>
            ) : (
              <ThinkingIndicator />
            )}
          </article>
        ))}

        {assistant.error ? (
          <div className={styles.errorBox} role="alert">
            <span className={styles.errorIcon} aria-hidden="true">
              !
            </span>
            {assistant.error}
          </div>
        ) : null}
      </div>

      <form className={styles.composer} onSubmit={submit}>
        <label className="visually-hidden" htmlFor={`${titleId}-input`}>
          Pregunta para el asistente
        </label>
        <textarea
          id={`${titleId}-input`}
          ref={input}
          className={styles.input}
          rows={2}
          value={draft}
          placeholder={
            ready ? 'Pregunte por un motor, un ensayo o una norma…' : 'Asistente sin configurar'
          }
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          disabled={!ready}
          maxLength={20000}
        />
        {streaming ? (
          <button
            type="button"
            className={styles.sendButton}
            onClick={assistant.stop}
            aria-label="Detener la respuesta"
            title="Detener"
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="submit"
            className={styles.sendButton}
            disabled={!ready || !draft.trim()}
            aria-label="Enviar pregunta"
            title="Enviar (Enter)"
          >
            <SendIcon />
          </button>
        )}
      </form>
      <p className={styles.disclaimer}>
        Opinión generada por IA: apoya, no reemplaza la condición declarada ni la evaluación del
        ingeniero. Los datos de informes y normas se envían al proveedor configurado.
      </p>
    </section>
  )
}
