import { useId, type ReactNode } from 'react'

import { cx } from '../../utils/cx'
import styles from './Panel.module.css'

interface PanelProps {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
  tone?: 'default' | 'subtle' | 'info'
  headingLevel?: 2 | 3
  className?: string
}

export function Panel({
  title,
  description,
  action,
  children,
  tone = 'default',
  headingLevel = 2,
  className,
}: PanelProps) {
  const headingId = useId()
  const Heading = headingLevel === 3 ? 'h3' : 'h2'

  return (
    <section className={cx(styles.panel, styles[tone], className)} aria-labelledby={headingId}>
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <Heading id={headingId} className={styles.title}>
            {title}
          </Heading>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {action ? <div className={styles.action}>{action}</div> : null}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  )
}
