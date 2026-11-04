import { useEffect, useRef } from 'react'
import { Link, NavLink } from 'react-router-dom'

import { BrandPlaceholder } from '../components/brand/BrandPlaceholder'
import { ChevronRightIcon, CloseIcon } from '../components/icons/Icons'
import { useSystemStatus } from '../features/system/system-context'
import { APP_PHASE, APP_VERSION } from '../config/app'
import { cx } from '../utils/cx'
import { NAV_GROUPS } from './navigation'
import styles from './Sidebar.module.css'

const STATUS_LABEL = {
  loading: 'Verificando',
  ok: 'Operativo',
  degraded: 'Degradado',
  offline: 'Sin conexión',
} as const

interface SidebarContentProps {
  onNavigate?: () => void
}

function SidebarNav({ onNavigate }: SidebarContentProps) {
  return (
    <nav className={styles.nav} aria-label="Navegación principal">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className={styles.group}>
          <p className={styles.groupLabel}>{group.label}</p>
          <ul>
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) => cx(styles.link, isActive && styles.active)}
                >
                  <span className={styles.linkIcon} aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className={styles.linkLabel}>{item.label}</span>
                  {item.badge ? <span className={styles.badge}>{item.badge}</span> : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function SidebarFooter({ onNavigate }: SidebarContentProps) {
  const { phase } = useSystemStatus()

  return (
    <div className={styles.footer}>
      <Link to="/configuracion" className={styles.statusLink} onClick={onNavigate}>
        <span className={cx(styles.statusDot, styles[`status_${phase}`])} aria-hidden="true" />
        <span className={styles.statusText}>Sistema: {STATUS_LABEL[phase]}</span>
        <ChevronRightIcon className={styles.statusChevron} aria-hidden="true" />
      </Link>
      <div className={styles.meta}>
        <span>{APP_PHASE}</span>
        <span aria-hidden="true">·</span>
        <span>v{APP_VERSION}</span>
      </div>
    </div>
  )
}

export function Sidebar() {
  return (
    <aside className={styles.sidebar} aria-label="Menú lateral">
      <div className={styles.inner}>
        <Link to="/" className={styles.brandLink}>
          <BrandPlaceholder variant="sidebar" />
          <span className="visually-hidden"> — Ir al inicio</span>
        </Link>
        <SidebarNav />
        <SidebarFooter />
      </div>
    </aside>
  )
}

export function MobileDrawer({ onClose }: { onClose: () => void }) {
  const drawerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const drawer = drawerRef.current
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    const getFocusable = () => Array.from(drawer?.querySelectorAll<HTMLElement>(selector) ?? [])

    const focusFirst = () => {
      getFocusable()[0]?.focus()
    }
    focusFirst()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return

      const focusable = getFocusable()
      if (focusable.length === 0) {
        event.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [onClose])

  return (
    <>
      <div className={styles.overlay} onClick={onClose} aria-hidden="true" />
      <div
        ref={drawerRef}
        id="mobile-navigation"
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-label="Menú de navegación"
      >
        <div className={styles.drawerHeader}>
          <BrandPlaceholder variant="sidebar" />
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Cerrar menú"
          >
            <CloseIcon aria-hidden="true" />
          </button>
        </div>
        <div className={styles.drawerBody}>
          <SidebarNav onNavigate={onClose} />
        </div>
        <SidebarFooter onNavigate={onClose} />
      </div>
    </>
  )
}
