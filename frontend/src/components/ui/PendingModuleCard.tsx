import type { ReactNode } from 'react'

import { StatusPill } from './StatusPill'
import styles from './PendingModuleCard.module.css'

interface PendingModuleCardProps {
  title: string
  description: string
  icon: ReactNode
  phase?: string
}

export function PendingModuleCard({
  title,
  description,
  icon,
  phase = 'Fase posterior',
}: PendingModuleCardProps) {
  return (
    <article className={styles.card}>
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      <h3 className={styles.title}>{title}</h3>
      <p className={styles.description}>{description}</p>
      <div className={styles.footer}>
        <StatusPill tone="neutral">{phase}</StatusPill>
      </div>
    </article>
  )
}
