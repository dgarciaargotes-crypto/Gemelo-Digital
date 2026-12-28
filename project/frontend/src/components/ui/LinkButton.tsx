import type { ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

import { cx } from '../../utils/cx'
import styles from './Button.module.css'
import type { ButtonVariant } from './Button'

interface LinkButtonProps extends LinkProps {
  variant?: ButtonVariant
  icon?: ReactNode
  iconPosition?: 'start' | 'end'
}

export function LinkButton({
  variant = 'primary',
  icon,
  iconPosition = 'start',
  className,
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link className={cx(styles.button, styles[variant], className)} {...props}>
      {icon && iconPosition === 'start' ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
      {icon && iconPosition === 'end' ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
    </Link>
  )
}
