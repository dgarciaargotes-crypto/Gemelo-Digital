import { APP_NAME, APP_PLANT, APP_SHORT_NAME } from '../../config/app'
import { cx } from '../../utils/cx'
import styles from './BrandPlaceholder.module.css'

interface BrandPlaceholderProps {
  variant?: 'sidebar' | 'mobile' | 'hero' | 'compact'
}

const ISOTIPO_SRC = `${import.meta.env.BASE_URL}assets/branding/isotipo_G_blanco.png`

/**
 * Marca de la aplicación con el isotipo «G» blanco autorizado (PNG original,
 * sin modificar). Solo se usa sobre fondos azules: menú lateral y cabecera móvil.
 */
export function BrandPlaceholder({ variant = 'sidebar' }: BrandPlaceholderProps) {
  return (
    <span className={cx(styles.brand, styles[variant])} title={APP_NAME}>
      <img className={styles.mark} src={ISOTIPO_SRC} alt="" aria-hidden="true" />
      <span className={variant === 'compact' ? 'visually-hidden' : styles.copy}>
        <span className={styles.context}>{APP_PLANT}</span>
        <span className={styles.name}>{APP_SHORT_NAME}</span>
        <span className={styles.context}>Motores MT · Trafos aux</span>
      </span>
    </span>
  )
}
