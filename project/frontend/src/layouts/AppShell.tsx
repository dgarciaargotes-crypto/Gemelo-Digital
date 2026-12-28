import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

import { AssistantProvider } from '../features/assistant/AssistantProvider'
import { AssistantWindow } from '../features/assistant/AssistantWindow'
import { AppFooter } from './AppFooter'
import { MobileDrawer, Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import styles from './AppShell.module.css'

const COLLAPSED_KEY = 'gemelo.menu-lateral.reducido'

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // Menú lateral reducido a iconos (escritorio); la preferencia se recuerda.
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const toggleCollapsed = useCallback(() => {
    setCollapsed((value) => {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1')
      } catch {
        // Sin almacenamiento local: la preferencia dura solo esta sesión.
      }
      return !value
    })
  }, [])
  const { pathname } = useLocation()

  const openSidebar = useCallback(() => setSidebarOpen(true), [])
  const closeSidebar = useCallback(() => setSidebarOpen(false), [])

  useEffect(() => {
    setSidebarOpen(false)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [pathname])

  return (
    <AssistantProvider>
      <div className={styles.shell} data-menu={collapsed ? 'reducido' : undefined}>
        <a className="skip-link" href="#contenido">
          Saltar al contenido principal
        </a>

        <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
        <div className={styles.mainColumn}>
          <Topbar onOpenMenu={openSidebar} menuOpen={sidebarOpen} />
          <main id="contenido" className={styles.content} tabIndex={-1}>
            <Outlet />
          </main>
          <AppFooter />
        </div>

        {sidebarOpen ? <MobileDrawer onClose={closeSidebar} /> : null}
        <AssistantWindow />
      </div>
    </AssistantProvider>
  )
}
