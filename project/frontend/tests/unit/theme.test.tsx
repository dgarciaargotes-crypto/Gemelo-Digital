import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '../../src/features/theme/ThemeProvider'
import { THEME_STORAGE_KEY, useTheme } from '../../src/features/theme/theme-context'

function Probe() {
  const { mode, resolvedTheme, setMode } = useTheme()
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <button type="button" onClick={() => setMode('dark')}>
        Usar oscuro
      </button>
      <button type="button" onClick={() => setMode('light')}>
        Usar claro
      </button>
      <button type="button" onClick={() => setMode('system')}>
        Usar automático
      </button>
    </div>
  )
}

function mockSystemTheme(initialMatches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  const media = {
    matches: initialMatches,
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn((type: string, listener: (event: MediaQueryListEvent) => void) => {
      if (type === 'change') listeners.add(listener)
    }),
    removeEventListener: vi.fn((type: string, listener: (event: MediaQueryListEvent) => void) => {
      if (type === 'change') listeners.delete(listener)
    }),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList & { matches: boolean }

  vi.spyOn(window, 'matchMedia').mockReturnValue(media)

  return {
    emit(nextMatches: boolean) {
      media.matches = nextMatches
      act(() => {
        listeners.forEach((listener) => listener({ matches: nextMatches } as MediaQueryListEvent))
      })
    },
  }
}

describe('ThemeProvider', () => {
  it('inicia en modo automático y resuelve el tema del sistema', async () => {
    mockSystemTheme(true)
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('mode')).toHaveTextContent('system')
    expect(screen.getByTestId('resolved')).toHaveTextContent('dark')
    await waitFor(() => {
      expect(document.documentElement).not.toHaveAttribute('data-theme')
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    })
  })

  it('aplica y persiste el modo oscuro entre montajes', async () => {
    mockSystemTheme(false)
    const user = userEvent.setup()
    const firstRender = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Usar oscuro' }))

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    })
    expect(screen.getByTestId('resolved')).toHaveTextContent('dark')

    firstRender.unmount()

    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('mode')).toHaveTextContent('dark')
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    })
  })

  it('el modo claro explícito prevalece sobre un sistema oscuro', async () => {
    mockSystemTheme(true)
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('resolved')).toHaveTextContent('dark')

    await user.click(screen.getByRole('button', { name: 'Usar claro' }))

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    })
    expect(screen.getByTestId('resolved')).toHaveTextContent('light')
  })

  it('vuelve a automático y reacciona a cambios del sistema', async () => {
    const system = mockSystemTheme(false)
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('resolved')).toHaveTextContent('light')

    system.emit(true)
    expect(screen.getByTestId('resolved')).toHaveTextContent('dark')

    await user.click(screen.getByRole('button', { name: 'Usar oscuro' }))
    await user.click(screen.getByRole('button', { name: 'Usar automático' }))

    await waitFor(() => {
      expect(document.documentElement).not.toHaveAttribute('data-theme')
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    })
  })
})
