import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { BrandPlaceholder } from '../components/brand/BrandPlaceholder'
import { MenuIcon, SearchIcon } from '../components/icons/Icons'
import { ThemeQuickToggle } from '../components/ui/ThemeQuickToggle'
import { APP_TAGLINE } from '../config/app'
import styles from './Topbar.module.css'

interface TopbarProps {
  onOpenMenu: () => void
  menuOpen: boolean
}

export function Topbar({ onOpenMenu, menuOpen }: TopbarProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  return (
    <header className={styles.topbar}>
      <div className={styles.inner}>
        <button
          type="button"
          className={styles.menuButton}
          onClick={onOpenMenu}
          aria-label="Abrir menú de navegación"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
        >
          <MenuIcon aria-hidden="true" />
        </button>

        <div className={styles.mobileBrand}>
          <BrandPlaceholder variant="mobile" />
        </div>

        <p className={styles.tagline}>{APP_TAGLINE}</p>

        <div className={styles.actions}>
          <form
            role="search"
            className={styles.search}
            onSubmit={(event) => {
              event.preventDefault()
              const value = query.trim()
              navigate(value ? `/inventario?q=${encodeURIComponent(value)}` : '/inventario')
            }}
          >
            <label className={styles.searchLabel}>
              <span className="visually-hidden">Buscar motores en el inventario</span>
              <SearchIcon className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                placeholder="Buscar motores…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </form>
          <ThemeQuickToggle />
        </div>
      </div>
    </header>
  )
}
