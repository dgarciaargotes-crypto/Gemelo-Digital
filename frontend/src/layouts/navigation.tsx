import type { ReactNode } from 'react'

import {
  DocumentIcon,
  HomeIcon,
  InventoryIcon,
  NormativeIcon,
  SettingsIcon,
  UnitIcon,
} from '../components/icons/Icons'

export interface NavItem {
  to: string
  label: string
  icon: ReactNode
  end?: boolean
  badge?: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'General',
    items: [{ to: '/', label: 'Inicio', icon: <HomeIcon />, end: true }],
  },
  {
    label: 'Operación',
    items: [
      { to: '/unidades/u1', label: 'Unidad 1', icon: <UnitIcon /> },
      { to: '/unidades/u2', label: 'Unidad 2', icon: <UnitIcon /> },
      {
        to: '/inventario',
        label: 'Inventario',
        icon: <InventoryIcon />,
      },
    ],
  },
  {
    label: 'Recursos',
    items: [
      {
        to: '/documentacion',
        label: 'Documentación',
        icon: <DocumentIcon />,
        badge: 'Pendiente',
      },
      { to: '/normativas', label: 'Normativas', icon: <NormativeIcon /> },
    ],
  },
  {
    label: 'Sistema',
    items: [{ to: '/configuracion', label: 'Configuración', icon: <SettingsIcon /> }],
  },
]
