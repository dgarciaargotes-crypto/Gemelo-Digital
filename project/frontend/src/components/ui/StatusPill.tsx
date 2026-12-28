import type { ReactNode } from 'react'

import { cx } from '../../utils/cx'
import styles from './StatusPill.module.css'

export type StatusTone = 'success' | 'info' | 'neutral' | 'danger'

interface StatusPillProps {
  tone?: StatusTone
  children: ReactNode
  className?: string
}

export function StatusPill({ tone = 'neutral', children, className }: StatusPillProps) {
  return (
    <span className={cx(styles.pill, styles[tone], className)}>
      <span className={styles.dot} aria-hidden="true" />
      {children}
    </span>
  )
}
