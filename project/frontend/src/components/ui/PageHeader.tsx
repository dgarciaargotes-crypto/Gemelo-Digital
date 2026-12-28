import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { ChevronRightIcon } from '../icons/Icons'
import styles from './PageHeader.module.css'

export interface BreadcrumbItem {
  label: string
  to?: string
}

interface PageHeaderProps {
  title: string
  eyebrow?: string
  description?: string
  breadcrumbs?: BreadcrumbItem[]
  actions?: ReactNode
  /** Icono decorativo junto al título (por ejemplo, el equipo que acciona el motor). */
  icon?: ReactNode
}

export function PageHeader({
  title,
  eyebrow,
  description,
  breadcrumbs,
  actions,
  icon,
}: PageHeaderProps) {
  return (
    <header className={styles.header}>
      {breadcrumbs?.length ? (
        <nav className={styles.breadcrumbs} aria-label="Ruta de navegación">
          <ol>
            {breadcrumbs.map((item, index) => {
              const isLast = index === breadcrumbs.length - 1
              return (
                <li key={`${item.label}-${index}`}>
                  {item.to && !isLast ? (
                    <Link to={item.to}>{item.label}</Link>
                  ) : (
                    <span aria-current={isLast ? 'page' : undefined}>{item.label}</span>
                  )}
                  {!isLast ? (
                    <ChevronRightIcon className={styles.separator} aria-hidden="true" />
                  ) : null}
                </li>
              )
            })}
          </ol>
        </nav>
      ) : null}

      <div className={styles.row}>
        <div className={styles.copy}>
          {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
          <h1 className={styles.title}>
            {icon ? (
              <span className={styles.titleIcon} aria-hidden="true">
                {icon}
              </span>
            ) : null}
            {title}
          </h1>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </header>
  )
}
