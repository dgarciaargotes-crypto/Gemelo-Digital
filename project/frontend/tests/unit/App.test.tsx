import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { THEME_STORAGE_KEY } from '../../src/features/theme/theme-context'
import { makeAsset, mockApi, renderApp } from './test-utils'

describe('Aplicación', () => {
  it('inicia con «Motores de media tensión» y «Transformadores auxiliares»', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp('/')

    expect(
      await screen.findByRole('heading', { level: 1, name: '¿Qué equipos quiere consultar?' }),
    ).toBeInTheDocument()
    const equipment = screen.getByRole('navigation', { name: 'Equipos de la central' })
    expect(
      within(equipment).getByRole('link', { name: /Transformadores auxiliares/ }),
    ).toHaveAttribute('href', '/transformadores')
    // El estado del sistema ya no está en el inicio: solo en Configuración (2026-12-30).
    expect(screen.queryByText('Operativo')).not.toBeInTheDocument()
    expect(document.title).toContain('Inicio')
    // Logo de la app en la cabecera, con el nombre completo como texto alternativo.
    expect(screen.getByRole('img', { name: /Gemelo Digital/ })).toHaveAttribute(
      'src',
      expect.stringContaining('gemelo-digital-logo-claro.png'),
    )

    // Como los transformadores: el recuadro lleva a una página donde se elige la unidad.
    await user.click(within(equipment).getByRole('link', { name: /Motores de media tensión/ }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Motores de media tensión' }),
    ).toBeInTheDocument()
    const units = screen.getByRole('navigation', { name: 'Unidades de generación' })
    expect(within(units).getByText('U1')).toBeInTheDocument()
    expect(within(units).getByText('U2')).toBeInTheDocument()
    expect(
      await within(units).findByRole('link', { name: /U1.*Unidad 1.*Sin motores registrados/ }),
    ).toHaveAttribute('href', '/unidades/u1')
    const crumbs = screen.getByRole('navigation', { name: 'Ruta de navegación' })
    expect(within(crumbs).getByRole('link', { name: 'Inicio' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Motores' })).toHaveAttribute('aria-current', 'page')
    // Primer render en frío: con toda la suite en paralelo puede pasar de 5 s en este equipo.
  }, 15_000)

  it('presenta Unidad 1 sin inventar motores', async () => {
    mockApi()
    renderApp('/unidades/u1')

    expect(await screen.findByRole('heading', { level: 1, name: /unidad 1/i })).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Sin motores registrados' }),
    ).toBeInTheDocument()
    // El menú lateral tiene un solo acceso «Motores», activo también en las unidades.
    expect(screen.getByRole('link', { name: 'Motores' })).toHaveAttribute('aria-current', 'page')
    expect(document.title).toContain('Unidad 1')
  })

  it('presenta Unidad 2 con su contexto pendiente', async () => {
    mockApi()
    renderApp('/unidades/u2')

    expect(await screen.findByRole('heading', { level: 1, name: /unidad 2/i })).toBeInTheDocument()
    expect(await screen.findByText(/No se muestran registros inventados/)).toBeInTheDocument()
  })

  it('muestra los motores de la unidad en recuadros y el menú del motor', async () => {
    const motors = [
      makeAsset({ id: 'm-1', name: 'Motor DEMO 1' }),
      makeAsset({ id: 'm-2', name: 'Motor DEMO 2' }),
      makeAsset({ id: 'm-3', name: 'Motor DEMO 3' }),
      makeAsset({ id: 'm-4', name: 'Motor DEMO 4' }),
    ]
    mockApi({ assets: motors })
    const user = userEvent.setup()
    renderApp('/unidades/u1')

    const grid = await screen.findByRole('list', { name: 'Motores de la Unidad 1' })
    const tiles = within(grid).getAllByRole('link')
    expect(tiles.map((tile) => tile.textContent)).toEqual([
      'Motor DEMO 1',
      'Motor DEMO 2',
      'Motor DEMO 3',
      'Motor DEMO 4',
    ])
    await user.click(tiles[0])
    const menu = await screen.findByRole('navigation', { name: 'Opciones del motor Motor DEMO 1' })
    expect(within(menu).getByRole('link', { name: /consultar documentación/i })).toHaveAttribute(
      'href',
      '/motores/m-1/documentacion',
    )
    // Las tres pruebas están en el mismo menú del motor, sin página intermedia (2026-12-27).
    expect(within(menu).queryByRole('link', { name: /pruebas realizadas/i })).toBeNull()
    const categories = screen.getByRole('navigation', { name: 'Categorías de pruebas' })
    expect(
      within(categories)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/motores/m-1/pruebas/electricas',
      '/motores/m-1/pruebas/vibraciones',
      '/motores/m-1/pruebas/termograficas',
    ])
  })

  it('señala la condición de cada tipo de prueba en el recuadro del motor', async () => {
    mockApi({
      assets: [makeAsset({ id: 'm-1', name: 'Motor DEMO 1' })],
      conditions: [
        {
          asset_id: 'm-1',
          category: 'vibration',
          classification: {
            id: 'c-1',
            code: 'PRECAUCION',
            name: 'Precaución',
            description: null,
            severity_order: 30,
            is_condition: true,
            status: 'active',
            row_version: 1,
          },
          executed_at: '2026-11-20T15:00:00Z',
          source_kind: 'engineer',
          evaluation_id: 'e-1',
          execution_id: 'x-1',
        },
      ],
    })
    renderApp('/unidades/u1')

    const grid = await screen.findByRole('list', { name: 'Motores de la Unidad 1' })
    const tile = within(grid).getByRole('link')
    await waitFor(() => expect(tile).toHaveTextContent('Vibraciones'))
    expect(tile).toHaveTextContent(
      'Motor DEMO 1EléctricasSin pruebaVibracionesPrecauciónTermografíaSin prueba',
    )
    expect(within(tile).getByText('Precaución')).toHaveAttribute(
      'title',
      'Clasificación de la evaluación de ingeniería · prueba del 20/11/2026',
    )
  })

  it('señala la alarma del software cuando el motor tiene lecturas de vibraciones', async () => {
    mockApi({
      assets: [makeAsset({ id: 'm-1', name: 'Motor DEMO 1' })],
      vibrationCandidates: [
        {
          asset_id: 'm-1',
          name: 'Motor DEMO 1',
          level: 'rojo',
          test_date: '2026-12-07',
          source: 'DEMO · UNIDAD 1',
        },
      ],
    })
    renderApp('/unidades/u1')

    const grid = await screen.findByRole('list', { name: 'Motores de la Unidad 1' })
    const tile = within(grid).getByRole('link')
    await waitFor(() => expect(tile).toHaveTextContent('VibracionesAlarma roja'))
    expect(within(tile).getByText('Alarma roja')).toHaveAttribute(
      'title',
      'Alarma del software de vibraciones · informe del 07/12/2026 · DATOS DE DEMOSTRACIÓN',
    )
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
    // El estado del sistema está en Configuración (2026-12-30).
    renderApp('/configuracion')

    expect(await screen.findByText(/No fue posible contactar la API/)).toBeInTheDocument()
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument()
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
