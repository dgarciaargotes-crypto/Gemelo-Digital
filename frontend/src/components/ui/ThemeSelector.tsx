import { THEME_OPTIONS, useTheme, type ThemeMode } from '../../features/theme/theme-context'
import { cx } from '../../utils/cx'
import { MoonIcon, MonitorIcon, SunIcon } from '../icons/Icons'
import styles from './ThemeSelector.module.css'

const MODE_ICON = {
  system: MonitorIcon,
  light: SunIcon,
  dark: MoonIcon,
} satisfies Record<ThemeMode, typeof MonitorIcon>

export function ThemeSelector() {
  const { mode, resolvedTheme, setMode } = useTheme()

  return (
    <div>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Tema de la interfaz</legend>
        <div className={styles.options}>
          {THEME_OPTIONS.map((option) => {
            const Icon = MODE_ICON[option.value]
            const selected = mode === option.value
            return (
              <label key={option.value} className={cx(styles.option, selected && styles.selected)}>
                <input
                  className={styles.input}
                  type="radio"
                  name="theme"
                  value={option.value}
                  checked={selected}
                  onChange={() => setMode(option.value)}
                />
                <span className={styles.icon} aria-hidden="true">
                  <Icon />
                </span>
                <span className={styles.copy}>
                  <span className={styles.label}>{option.label}</span>
                  <span className={styles.description}>{option.description}</span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <p className={styles.current} aria-live="polite">
        Modo aplicado: <strong>{resolvedTheme === 'dark' ? 'Oscuro' : 'Claro'}</strong>
        {mode === 'system' ? ' (según el sistema)' : ''}.
      </p>
    </div>
  )
}
