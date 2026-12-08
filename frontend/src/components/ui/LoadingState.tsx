import { cx } from '../../utils/cx'
import styles from './LoadingState.module.css'

interface LoadingStateProps {
  label: string
  /** `inline` para espacios pequeños (dentro de una fila o un botón). */
  size?: 'block' | 'inline'
  className?: string
}

/**
 * Indicador de espera: un rotor que gira dentro del estátor, puntos que laten y
 * el texto con un brillo que lo recorre. Con «reducir movimiento» queda quieto.
 */
export function LoadingState({ label, size = 'block', className }: LoadingStateProps) {
  return (
    <div className={cx(styles.root, styles[size], className)} role="status" aria-live="polite">
      <svg className={styles.motor} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <circle className={styles.stator} cx="24" cy="24" r="21" />
        <circle className={styles.statorArc} cx="24" cy="24" r="21" />
        <g className={styles.rotor}>
          <circle cx="24" cy="24" r="4.5" />
          <path d="M24 19.5 V8 M24 28.5 V40 M19.5 24 H8 M28.5 24 H40" />
          <path d="M20.8 20.8 13 13 M27.2 27.2 35 35 M27.2 20.8 35 13 M20.8 27.2 13 35" />
        </g>
      </svg>
      <span className={styles.text}>
        <span className={styles.label}>{label.replace(/…$/, '')}</span>
        <span className={styles.dots} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </span>
    </div>
  )
}
