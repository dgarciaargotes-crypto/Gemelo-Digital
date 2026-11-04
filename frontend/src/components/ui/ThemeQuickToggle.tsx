import { useTheme } from '../../features/theme/theme-context'
import type { ThemeMode } from '../../features/theme/theme-context'
import { MoonIcon, MonitorIcon, SunIcon } from '../icons/Icons'
import styles from './ThemeQuickToggle.module.css'

const MODE_LABEL: Record<ThemeMode, string> = {
  system: 'Automático',
  light: 'Claro',
  dark: 'Oscuro',
}

const NEXT_MODE: Record<ThemeMode, ThemeMode> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
}

const MODE_ICON = {
  system: MonitorIcon,
  light: SunIcon,
  dark: MoonIcon,
}

export function ThemeQuickToggle() {
  const { mode, setMode } = useTheme()
  const Icon = MODE_ICON[mode]
  const nextMode = NEXT_MODE[mode]

  return (
    <button
      type="button"
      className={styles.button}
      onClick={() => setMode(nextMode)}
      aria-label={`Tema: ${MODE_LABEL[mode]}. Cambiar a ${MODE_LABEL[nextMode]}.`}
      title={`Tema: ${MODE_LABEL[mode]} · Cambiar a ${MODE_LABEL[nextMode]}`}
    >
      <Icon aria-hidden="true" />
    </button>
  )
}
