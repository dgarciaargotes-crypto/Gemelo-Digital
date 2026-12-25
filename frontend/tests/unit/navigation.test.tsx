import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { motorKind } from '../../src/features/assets/motorKind'
import { reportOrder } from '../../src/features/electricalReports/format'
import type { ElectricalReport } from '../../src/features/electricalReports/types'
import { makeAsset, mockApi, renderApp } from './test-utils'

const MENU_KEY = 'gemelo.menu-lateral.reducido'

describe('Icono del equipo que acciona el motor', () => {
  it('se deduce de la familia o, si falta, del nombre', () => {
    expect(motorKind('Motor bomba de agua de circulación A – U1')).toBe('bomba')
    expect(motorKind('Motor Ventilador de Tiro Inducido B – U2')).toBe('ventilador')
    expect(motorKind('Motor Pulverizador de Carbón A – U2')).toBe('pulverizador')
    expect(motorKind('Motor X', 'Pulverizador de carbón')).toBe('pulverizador')
    expect(motorKind('Motor DEMO 1')).toBe('motor')
  })

  it('aparece junto al nombre en cada recuadro de la unidad', async () => {
    mockApi({
      assets: [
        makeAsset({ id: 'm-1', name: 'Motor bomba de agua de alimentación A – U1' }),
        makeAsset({ id: 'm-2', name: 'Motor ventilador de aire primario A – U1' }),
        makeAsset({ id: 'm-3', name: 'Motor pulverizador de carbón A – U1' }),
        makeAsset({ id: 'm-4', name: 'Motor DEMO 4' }),
      ],
    })
    renderApp('/unidades/u1')

    const grid = await screen.findByRole('list', { name: 'Motores de la Unidad 1' })
    const tiles = within(grid).getAllByRole('link')
    expect(
      tiles.map((tile) => tile.querySelector('svg[data-kind]')?.getAttribute('data-kind')),
    ).toEqual(['bomba', 'ventilador', 'pulverizador', 'motor'])
    // El icono es decorativo: el nombre accesible sigue siendo solo el del motor.
    expect(tiles[0]).toHaveAccessibleName('Motor bomba de agua de alimentación A – U1')
  })
})

describe('Orden de los recuadros de la unidad', () => {
  const condition = (assetId: string, code: string, name: string) => ({
    asset_id: assetId,
    category: 'vibration' as const,
    classification: {
      id: `c-${assetId}`,
      code,
      name,
      description: null,
      severity_order: 30,
      is_condition: true,
      status: 'active' as const,
      row_version: 1,
    },
    executed_at: '2026-11-20T15:00:00Z',
    source_kind: 'engineer' as const,
    evaluation_id: `e-${assetId}`,
    execution_id: `x-${assetId}`,
  })

  it('pone primero los más críticos, conserva el orden a igual gravedad y lo recuerda', async () => {
    mockApi({
      assets: [
        makeAsset({ id: 'm-1', name: 'Motor DEMO 1' }),
        makeAsset({ id: 'm-2', name: 'Motor DEMO 2' }),
        makeAsset({ id: 'm-3', name: 'Motor DEMO 3' }),
        makeAsset({ id: 'm-4', name: 'Motor DEMO 4' }),
      ],
      conditions: [
        condition('m-2', 'NORMAL', 'Normal'),
        condition('m-3', 'SEVERO', 'Severo'),
        condition('m-4', 'NORMAL', 'Normal'),
      ],
    })
    const user = userEvent.setup()
    renderApp('/unidades/u1')

    const grid = await screen.findByRole('list', { name: 'Motores de la Unidad 1' })
    const names = () =>
      within(grid)
        .getAllByRole('link')
        .map((tile) => tile.textContent?.slice(0, 12))
    await screen.findByRole('button', { name: /Orden habitual/ })
    expect(names()).toEqual(['Motor DEMO 1', 'Motor DEMO 2', 'Motor DEMO 3', 'Motor DEMO 4'])

    await user.click(screen.getByRole('button', { name: /Más críticos primero/ }))
    expect(names()).toEqual(['Motor DEMO 3', 'Motor DEMO 2', 'Motor DEMO 4', 'Motor DEMO 1'])
    expect(screen.getByRole('button', { name: /Más críticos primero/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(window.localStorage.getItem('gemelo.unidad.orden')).toBe('criticidad')

    await user.click(screen.getByRole('button', { name: /Orden habitual/ }))
    expect(names()).toEqual(['Motor DEMO 1', 'Motor DEMO 2', 'Motor DEMO 3', 'Motor DEMO 4'])
  })
})

describe('Menú lateral reducido', () => {
  it('se oculta a iconos, conserva los nombres para lectores y recuerda la preferencia', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp('/')

    const menu = screen.getByRole('complementary', { name: 'Menú lateral' })
    const hide = within(menu).getByRole('button', { name: 'Ocultar el menú' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')

    await user.click(hide)
    const show = within(menu).getByRole('button', { name: 'Mostrar el menú' })
    expect(show).toHaveAttribute('aria-expanded', 'false')
    expect(window.localStorage.getItem(MENU_KEY)).toBe('1')
    // Cada opción sigue con su nombre (oculto a la vista) y un globo con el nombre.
    const motors = within(menu).getByRole('link', { name: 'Motores' })
    expect(motors).toHaveAttribute('title', 'Motores')
    expect(motors).toHaveAttribute('href', '/motores')
    expect(within(menu).queryByRole('link', { name: 'Unidad 1' })).not.toBeInTheDocument()

    await user.click(show)
    expect(within(menu).getByRole('button', { name: 'Ocultar el menú' })).toBeInTheDocument()
    expect(window.localStorage.getItem(MENU_KEY)).toBe('0')
    expect(within(menu).getByRole('link', { name: 'Motores' })).not.toHaveAttribute('title')
  })

  it('arranca reducido si así se dejó', async () => {
    window.localStorage.setItem(MENU_KEY, '1')
    mockApi()
    renderApp('/')

    const menu = screen.getByRole('complementary', { name: 'Menú lateral' })
    expect(within(menu).getByRole('button', { name: 'Mostrar el menú' })).toBeInTheDocument()
  })
})

describe('Orden de los motores', () => {
  const report = (id: string, assets: (string | null)[]) =>
    ({ id, motors: assets.map((asset_id) => ({ asset_id })) }) as unknown as ElectricalReport

  it('sigue el listado del informe más reciente; uno anterior solo completa los que faltan', () => {
    // Los informes llegan del más reciente al más antiguo.
    const order = reportOrder([
      report('2026', ['m-3', null, 'm-1']),
      report('2025', ['m-1', 'm-2', 'm-3']),
    ])
    expect(order.get('m-3')).toBe(0)
    expect(order.get('m-1')).toBe(2)
    expect(order.get('m-2')).toBe(1)
    expect(order.has('m-9')).toBe(false)
  })
})
