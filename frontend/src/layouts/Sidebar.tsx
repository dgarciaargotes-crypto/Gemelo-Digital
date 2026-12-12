import { useEffect, useRef } from 'react'
import { Link, NavLink } from 'react-router-dom'

import { BrandPlaceholder } from '../components/brand/BrandPlaceholder'
import {
  ChevronRightIcon,
  CloseIcon,
  SidebarCollapseIcon,
  SidebarExpandIcon,
} from '../components/icons/Icons'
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
  /** Menú reducido a iconos: el nombre queda para lectores de pantalla y como globo. */
  compact?: boolean
}

function SidebarNav({ onNavigate, compact = false }: SidebarContentProps) {
  return (
    <nav className={styles.nav} aria-label="Navegación principal">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className={styles.group}>
          <p className={cx(styles.groupLabel, compact && 'visually-hidden')}>{group.label}</p>
          <ul>
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  title={compact ? item.label + (item.badge ? ` (${item.badge})` : '') : undefined}
                  className={({ isActive }) => cx(styles.link, isActive && styles.active)}
                >
                  <span className={styles.linkIcon} aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className={compact ? 'visually-hidden' : styles.linkLabel}>
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className={compact ? 'visually-hidden' : styles.badge}>
                      {compact ? ` (${item.badge})` : item.badge}
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function SidebarFooter({ onNavigate, compact = false }: SidebarContentProps) {
  const { phase } = useSystemStatus()

  return (
    <div className={styles.footer}>
      <Link
        to="/configuracion"
        className={styles.statusLink}
        onClick={onNavigate}
        title={compact ? `Sistema: ${STATUS_LABEL[phase]}` : undefined}
      >
        <span className={cx(styles.statusDot, styles[`status_${phase}`])} aria-hidden="true" />
        <span className={compact ? 'visually-hidden' : styles.statusText}>
          Sistema: {STATUS_LABEL[phase]}
        </span>
        {compact ? null : <ChevronRightIcon className={styles.statusChevron} aria-hidden="true" />}
      </Link>
      <div className={cx(styles.meta, compact && 'visually-hidden')}>
        <span>{APP_PHASE}</span>
        <span aria-hidden="true">·</span>
        <span>v{APP_VERSION}</span>
      </div>
    </div>
  )
}

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  return (
    <aside
      id="menu-lateral"
      className={cx(styles.sidebar, collapsed && styles.collapsed)}
      aria-label="Menú lateral"
    >
      <div className={styles.inner}>
        <Link to="/" className={styles.brandLink} title={collapsed ? 'Inicio' : undefined}>
          <BrandPlaceholder variant={collapsed ? 'compact' : 'sidebar'} />
          <span className="visually-hidden"> — Ir al inicio</span>
        </Link>
        <SidebarNav compact={collapsed} />
        <button
          type="button"
          className={styles.collapseButton}
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-controls="menu-lateral"
          title={collapsed ? 'Mostrar el menú' : undefined}
        >
          {collapsed ? (
            <SidebarExpandIcon aria-hidden="true" />
          ) : (
            <SidebarCollapseIcon aria-hidden="true" />
          )}
          <span className={collapsed ? 'visually-hidden' : undefined}>
            {collapsed ? 'Mostrar el menú' : 'Ocultar el menú'}
          </span>
        </button>
        <SidebarFooter compact={collapsed} />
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
