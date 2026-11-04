import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { THEME_STORAGE_KEY } from '../../src/features/theme/theme-context'
import { mockApi, renderApp } from './test-utils'

describe('Aplicación', () => {
  it('muestra el inicio con las unidades y el estado real de la API', async () => {
    mockApi()
    renderApp('/')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /gemelo digital inteligente/i,
      }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Unidad generadora 1 de la Central Termoguajira.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Unidad generadora 2 de la Central Termoguajira.'),
    ).toBeInTheDocument()
    expect(await screen.findByText('Operativo')).toBeInTheDocument()
    expect(screen.getByText('gemelo-digital-api')).toBeInTheDocument()
    expect(document.title).toContain('Inicio')
  })

  it('presenta la ficha de Unidad 1 sin inventar motores', async () => {
    mockApi()
    renderApp('/unidades/u1')

    expect(await screen.findByRole('heading', { level: 1, name: /unidad 1/i })).toBeInTheDocument()
    expect(
      await screen.findByText('Unidad generadora 1 de la Central Termoguajira.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'No hay motores registrados en U1' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Unidad 1' })).toHaveAttribute('aria-current', 'page')
    expect(document.title).toContain('Unidad 1')
  })

  it('presenta Unidad 2 con su contexto pendiente', async () => {
    mockApi()
    renderApp('/unidades/u2')

    expect(await screen.findByRole('heading', { level: 1, name: /unidad 2/i })).toBeInTheDocument()
    expect(screen.getByText(/No se muestran registros inventados/)).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'No hay motores registrados en U2' }),
    ).toBeInTheDocument()
  })

  it('muestra el inventario vacío sin filas de ejemplo', async () => {
    mockApi()
    renderApp('/inventario')

    expect(
      await screen.findByRole('heading', { level: 1, name: /inventario de motores/i }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'No hay motores registrados' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/No se muestran motores de ejemplo/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('muestra la documentación pendiente y el enlace OpenAPI', async () => {
    mockApi()
    renderApp('/documentacion')

    expect(
      await screen.findByRole('heading', { level: 1, name: /documentación/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /consulta documental en la aplicación/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /abrir documentación openapi/i })).toHaveAttribute(
      'href',
      'http://127.0.0.1:8000/docs',
    )
  })

  it('aplica y persiste el tema desde Configuración', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp('/configuracion')

    expect(
      await screen.findByRole('heading', { level: 1, name: /configuración/i }),
    ).toBeInTheDocument()
    await screen.findByText('gemelo-digital-api')

    const darkOption = screen.getByRole('radio', { name: /^Oscuro/ })
    await user.click(darkOption)

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    })
    expect(darkOption).toBeChecked()
  })

  it('informa cuando la API no está disponible', async () => {
    mockApi({ failHealth: true })
    renderApp('/')

    expect(await screen.findByText(/No fue posible contactar la API/)).toBeInTheDocument()
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument()
  })

  it('muestra un error de unidades con acción de reintento', async () => {
    mockApi({ failUnits: true })
    renderApp('/')

    expect(await screen.findByText('No fue posible cargar las unidades')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('muestra una página 404 con retorno al inicio', async () => {
    mockApi()
    renderApp('/ruta-inexistente')

    expect(
      await screen.findByRole('heading', { level: 1, name: /página no encontrada/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /volver al inicio/i })).toHaveAttribute('href', '/')
  })
})
