import { useState } from 'react'
import { useLocation } from 'react-router-dom'

import { APP_PHASE, APP_SCOPE, APP_SHORT_NAME, APP_SUBTITLE } from '../config/app'
import { formatLongDate } from '../utils/format'
import styles from './AppFooter.module.css'

function getContext(pathname: string): string {
  if (pathname.startsWith('/unidades/u1')) return 'Unidad 1 · Termoguajira'
  if (pathname.startsWith('/unidades/u2')) return 'Unidad 2 · Termoguajira'
  return `Termoguajira · ${APP_PHASE}`
}

export function AppFooter() {
  const { pathname } = useLocation()
  const [today] = useState(() => new Date())

  return (
    <footer className={styles.footer}>
      <p className={styles.context}>
        <strong>{getContext(pathname)}</strong>
        <span aria-hidden="true"> · </span>
        {APP_SHORT_NAME} {APP_SCOPE} · {APP_SUBTITLE}
      </p>
      <p className={styles.date}>
        <time dateTime={today.toISOString()}>{formatLongDate(today)}</time>
      </p>
    </footer>
  )
}
