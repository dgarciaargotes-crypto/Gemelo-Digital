import { useEffect, useState } from 'react'

import { SparkIcon } from '../../components/icons/Icons'
import styles from './Assistant.module.css'

const PHASES = [
  'Leyendo los informes',
  'Revisando los históricos',
  'Comparando motores similares',
  'Consultando las normas',
  'Redactando la conclusión',
]

/** Mientras llega la respuesta: orbe con anillo giratorio y etapas que se alternan. */
export function ThinkingIndicator() {
  const [phase, setPhase] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => setPhase((value) => (value + 1) % PHASES.length), 2400)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className={styles.thinking} role="status">
      <span className={styles.orb} aria-hidden="true">
        <span className={styles.orbRing} />
        <SparkIcon />
      </span>
      <span className={styles.thinkingText}>
        <span key={phase} className={styles.phase}>
          {PHASES[phase]}
        </span>
        <span className={styles.typing} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </span>
    </div>
  )
}
