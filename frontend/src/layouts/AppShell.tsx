import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

import { AssistantProvider } from '../features/assistant/AssistantProvider'
import { AssistantWindow } from '../features/assistant/AssistantWindow'
import { AppFooter } from './AppFooter'
import { MobileDrawer, Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import styles from './AppShell.module.css'

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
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
      <div className={styles.shell}>
        <a className="skip-link" href="#contenido">
          Saltar al contenido principal
        </a>

        <Sidebar />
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
