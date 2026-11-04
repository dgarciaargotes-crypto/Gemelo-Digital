import { cx } from '../../utils/cx'
import styles from './BrandPlaceholder.module.css'

interface BrandPlaceholderProps {
  variant?: 'sidebar' | 'mobile' | 'hero'
}

/**
 * Marcador neutro de marca. No reproduce ni aproxima el logotipo GECELCA.
 * Se reemplazará cuando el usuario aporte los PNG autorizados en
 * frontend/public/assets/branding/.
 */
export function BrandPlaceholder({ variant = 'sidebar' }: BrandPlaceholderProps) {
  return (
    <span className={cx(styles.brand, styles[variant])}>
      <span className={styles.mark} aria-hidden="true">
        GD
      </span>
      <span className={styles.copy}>
        <span className={styles.name}>Gemelo Digital</span>
        <span className={styles.context}>Termoguajira · Motores MT</span>
      </span>
    </span>
  )
}
