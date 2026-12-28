import type { ReactNode } from 'react'

import {
  FolderIcon,
  GearIcon,
  HomeIcon,
  InventoryIcon,
  MotorIcon,
  NormativeIcon,
  TransformerIcon,
} from '../components/icons/Icons'

export interface NavItem {
  to: string
  label: string
  icon: ReactNode
  end?: boolean
  badge?: string
  /** Otras rutas que también marcan esta opción como activa. */
  also?: string[]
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
      { to: '/motores', label: 'Motores', icon: <MotorIcon />, also: ['/unidades'] },
      { to: '/transformadores', label: 'Transformadores', icon: <TransformerIcon /> },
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
        icon: <FolderIcon />,
        badge: 'Pendiente',
      },
      { to: '/normativas', label: 'Normativas', icon: <NormativeIcon /> },
    ],
  },
  {
    label: 'Sistema',
    items: [{ to: '/configuracion', label: 'Configuración', icon: <GearIcon /> }],
  },
]
