import { useEffect, useId } from 'react'
import { useLocation } from 'react-router-dom'

import { SparkIcon } from '../../components/icons/Icons'
import styles from './Assistant.module.css'
import { useAssistant } from './context'
import { focusFromPath } from './focus'
import { focusPrompt } from './prompts'

/** Cuadro para habilitar el asistente y lanzar análisis; está en Configuración (2026-12-27). */
export function AssistantCard() {
  const assistant = useAssistant()
  const { pathname } = useLocation()
  const titleId = useId()
  const focused = focusPrompt(focusFromPath(pathname))
  const { status, refreshStatus } = assistant

  useEffect(() => {
    if (!status) refreshStatus()
  }, [status, refreshStatus])

  const ready = Boolean(status?.configured)
  const busy = assistant.streaming
  const quick = [
    ...(focused ? [{ id: 'focus', label: focused.label, prompt: focused.prompt }] : []),
    ...(status?.quick_prompts ?? []),
  ]

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.cardHead}>
        <span className={styles.cardIcon} aria-hidden="true">
          <SparkIcon />
        </span>
        <div className={styles.cardTitles}>
          <h2 id={titleId} className={styles.cardTitle}>
            Asistente técnico con IA
          </h2>
          <p className={styles.cardText}>
            Analiza todas las pruebas y las normas cargadas: equipos en precaución, resultados
            atípicos y conclusiones con su fuente. Se abre en una ventana emergente.
          </p>
        </div>
        <label className={styles.switch}>
          <input
            type="checkbox"
            role="switch"
            checked={assistant.enabled}
            onChange={(event) => assistant.setEnabled(event.target.checked)}
          />
          <span className={styles.switchTrack} aria-hidden="true">
            <span className={styles.switchThumb} />
          </span>
          <span className={styles.switchLabel}>
            {assistant.enabled ? 'Habilitado' : 'Habilitar asistente'}
          </span>
        </label>
      </div>

      <p className={styles.cardStatus} role="status">
        {status ? (
          <>
            <span className={ready ? styles.dotReady : styles.dotOff} aria-hidden="true" />
            {ready
              ? `${status.provider_label} · ${status.model} · conoce ${status.knowledge.results} resultados de ${status.knowledge.reports} informes y ${status.knowledge.normative_references} normas.`
              : status.message}
          </>
        ) : assistant.statusError ? (
          assistant.statusError
        ) : (
          'Comprobando el asistente…'
        )}
      </p>

      {assistant.enabled ? (
        <div className={styles.chips} role="group" aria-label="Análisis con el asistente">
          <button
            type="button"
            className={styles.chipPrimary}
            onClick={() => assistant.setOpen(true)}
          >
            Abrir asistente
          </button>
          {ready
            ? quick.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.chip}
                  disabled={busy}
                  onClick={() => assistant.ask(item.prompt)}
                >
                  {item.label}
                </button>
              ))
            : null}
        </div>
      ) : null}
    </section>
  )
}
