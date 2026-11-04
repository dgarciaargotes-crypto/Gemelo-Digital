import { createContext, useContext } from 'react'

export type ThemeMode = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export interface ThemeContextValue {
  mode: ThemeMode
  resolvedTheme: ResolvedTheme
  setMode: (mode: ThemeMode) => void
}

export const THEME_STORAGE_KEY = 'gemelo.theme'

export const THEME_OPTIONS: ReadonlyArray<{
  value: ThemeMode
  label: string
  description: string
}> = [
  {
    value: 'system',
    label: 'Automático',
    description: 'Sigue la preferencia de color del sistema operativo.',
  },
  {
    value: 'light',
    label: 'Claro',
    description: 'Fondos claros y superficies blancas.',
  },
  {
    value: 'dark',
    label: 'Oscuro',
    description: 'Fondos profundos para ambientes con poca luz.',
  },
]

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme debe usarse dentro de ThemeProvider.')
  }
  return context
}
