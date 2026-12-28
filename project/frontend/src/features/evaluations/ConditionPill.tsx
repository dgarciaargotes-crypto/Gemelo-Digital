import { cx } from '../../utils/cx'
import styles from './Evaluations.module.css'
import type { Classification } from './types'

// Colores de UI_DESIGN_SYSTEM §4.3: solo la paleta GECELCA. El nombre de la
// clasificación siempre va escrito; el color nunca es el único indicio.
const TONE_BY_CODE: Record<string, string> = {
  NORMAL: styles.normal,
  OBSERVACION: styles.observation,
  PRECAUCION: styles.caution,
  SEVERO: styles.severe,
}

export function ConditionPill({ classification }: { classification: Classification | null }) {
  if (!classification) {
    return <span className={cx(styles.condition, styles.none)}>Sin clasificación</span>
  }
  return (
    <span
      className={cx(styles.condition, TONE_BY_CODE[classification.code] ?? styles.none)}
      title={classification.description ?? undefined}
    >
      {classification.name}
    </span>
  )
}
