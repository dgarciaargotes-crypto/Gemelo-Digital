import type { ReactNode } from 'react'

import {
  FolderIcon,
  GearIcon,
  HomeIcon,
  InventoryIcon,
  NormativeIcon,
  PlantIcon,
  TransformerIcon,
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
      { to: '/unidades/u1', label: 'Unidad 1', icon: <PlantIcon number="1" /> },
      { to: '/unidades/u2', label: 'Unidad 2', icon: <PlantIcon number="2" /> },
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
