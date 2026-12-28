import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFullscreen } from '../../src/features/documents/useFullscreen'

function Viewer() {
  const ref = useRef<HTMLDivElement | null>(null)
  const fullscreen = useFullscreen(ref)
  return (
    <div ref={ref} data-testid="shell" data-fill={fullscreen.fallback || undefined}>
      <button type="button" onClick={fullscreen.toggle}>
        {fullscreen.active ? 'Salir' : 'Pantalla completa'}
      </button>
    </div>
  )
}

const original = HTMLElement.prototype.requestFullscreen

afterEach(() => {
  HTMLElement.prototype.requestFullscreen = original
  document.body.style.overflow = ''
})

describe('useFullscreen', () => {
  it('usa la API del navegador cuando existe', async () => {
    const request = vi.fn(function (this: HTMLElement) {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: this })
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })
    HTMLElement.prototype.requestFullscreen = request
    render(<Viewer />)

    await act(async () => fireEvent.click(screen.getByRole('button')))

    expect(request).toHaveBeenCalledOnce()
    expect(screen.getByRole('button')).toHaveTextContent('Salir')
    expect(screen.getByTestId('shell')).not.toHaveAttribute('data-fill')
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
  })

  it('sin API (Safari en iPhone) ocupa toda la ventana y Esc la cierra', async () => {
    // @ts-expect-error: simula un navegador sin pantalla completa por elemento.
    HTMLElement.prototype.requestFullscreen = undefined
    render(<Viewer />)

    await act(async () => fireEvent.click(screen.getByRole('button')))
    expect(screen.getByTestId('shell')).toHaveAttribute('data-fill', 'true')
    expect(document.body.style.overflow).toBe('hidden')

    await act(async () => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(screen.getByTestId('shell')).not.toHaveAttribute('data-fill')
    expect(screen.getByRole('button')).toHaveTextContent('Pantalla completa')
    expect(document.body.style.overflow).toBe('')
  })

  it('si el navegador la rechaza, usa el respaldo', async () => {
    HTMLElement.prototype.requestFullscreen = vi.fn(() => Promise.reject(new Error('denegado')))
    render(<Viewer />)

    await act(async () => fireEvent.click(screen.getByRole('button')))
    expect(screen.getByTestId('shell')).toHaveAttribute('data-fill', 'true')
  })
})
