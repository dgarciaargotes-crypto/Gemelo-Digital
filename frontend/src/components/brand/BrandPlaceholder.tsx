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
    <span className={cx(styles.brand, styles[variant])}>
      <img className={styles.mark} src={ISOTIPO_SRC} alt="" aria-hidden="true" />
      <span className={variant === 'compact' ? 'visually-hidden' : styles.copy}>
        <span className={styles.name}>Gemelo Digital</span>
        <span className={styles.context}>Termoguajira · Motores MT</span>
      </span>
    </span>
  )
}
