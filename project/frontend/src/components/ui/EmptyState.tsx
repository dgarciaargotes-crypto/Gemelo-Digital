import type { ReactNode } from 'react'

import { cx } from '../../utils/cx'
import { InventoryIcon } from '../icons/Icons'
import { StatusPill } from './StatusPill'
import styles from './EmptyState.module.css'

interface EmptyStateProps {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
  badge?: string
  titleAs?: 'h2' | 'h3'
  className?: string
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  badge = 'Pendiente',
  titleAs = 'h2',
  className,
}: EmptyStateProps) {
  const Heading = titleAs

  return (
    <div className={cx(styles.empty, className)}>
      <span className={styles.icon} aria-hidden="true">
        {icon ?? <InventoryIcon />}
      </span>
      {badge ? <StatusPill tone="neutral">{badge}</StatusPill> : null}
      <Heading className={styles.title}>{title}</Heading>
      <p className={styles.description}>{description}</p>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  )
}
