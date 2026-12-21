import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { drawingForAsset, PULVERIZADOR_U1 } from '../../src/features/motorModel/models'
import {
  DEFAULT_ASSUMPTIONS,
  initialState,
  ratedPowerFactor,
  sample,
  setLoad,
  start,
  step,
  stop,
  type MotorState,
} from '../../src/features/motorModel/simulation'
import { makeAsset, mockApi, renderApp, UNITS } from './test-utils'

// jsdom no tiene WebGL: el visor 3D se reemplaza por un marcador.
vi.mock('../../src/features/motorModel/MotorViewer', () => ({
  default: () => <div data-testid="visor-3d" />,
}))

const PLATE = PULVERIZADOR_U1.placa

function run(state: MotorState, seconds: number, assumptions = DEFAULT_ASSUMPTIONS): MotorState {
  let current = state
  for (let t = 0; t < seconds; t += 0.05) current = step(current, 0.05, assumptions)
  return current
}

describe('Simulación del motor (valores SIMULADOS)', () => {
  it('el factor de potencia nominal sale de la placa y del rendimiento supuesto', () => {
    // 190 kW / 0,93 = 204,3 kW de entrada; √3 · 6600 V · 24 A = 274,4 kVA.
    expect(ratedPowerFactor(PLATE, DEFAULT_ASSUMPTIONS)).toBeCloseTo(0.7446, 3)
  })

  it('detenido: sin corriente ni potencia, con la tensión de la red', () => {
    const s = sample(initialState(), PLATE, DEFAULT_ASSUMPTIONS)
    expect(s.rpm).toBe(0)
    expect(s.corrienteA).toBe(0)
    expect(s.potenciaKw).toBe(0)
    expect(s.tensionV).toBeGreaterThan(6500)
    expect(s.tensionV).toBeLessThan(6700)
  })

  it('a plena carga reproduce la placa: 24 A y la velocidad con el deslizamiento supuesto', () => {
    let state = setLoad(start(initialState()), 1)
    state = run(state, 30)
    expect(state.phase).toBe('en marcha')
    const s = sample(state, PLATE, DEFAULT_ASSUMPTIONS)
    expect(s.corrienteA).toBeGreaterThan(24 * 0.98)
    expect(s.corrienteA).toBeLessThan(24 * 1.02)
    expect(s.potenciaKw).toBeGreaterThan(204.3 * 0.98)
    expect(s.potenciaKw).toBeLessThan(204.3 * 1.02)
    expect(s.rpm).toBeGreaterThan(888)
    expect(s.rpm).toBeLessThan(891)
    expect(s.rpm).toBeLessThan(PLATE.rpmSincronas)
  })

  it('el arranque toma la corriente de arranque supuesta y termina en el tiempo supuesto', () => {
    let state = start(initialState(0.8))
    state = run(state, 1)
    const early = sample(state, PLATE, DEFAULT_ASSUMPTIONS)
    expect(state.phase).toBe('arrancando')
    expect(early.corrienteA).toBeGreaterThan(24 * 5)
    expect(early.tensionV).toBeLessThan(PLATE.tensionV)
    state = run(state, DEFAULT_ASSUMPTIONS.tiempoArranque)
    expect(state.phase).toBe('en marcha')
  })

  it('al detener corta la corriente y llega a cero en el tiempo de parada supuesto', () => {
    let state = run(start(initialState(0.8)), 20)
    state = stop(state)
    state = run(state, 1)
    const coasting = sample(state, PLATE, DEFAULT_ASSUMPTIONS)
    expect(state.phase).toBe('deteniendo')
    expect(coasting.corrienteA).toBe(0)
    expect(coasting.rpm).toBeGreaterThan(0)
    state = run(state, DEFAULT_ASSUMPTIONS.tiempoParada)
    expect(state.phase).toBe('detenido')
    expect(sample(state, PLATE, DEFAULT_ASSUMPTIONS).rpm).toBe(0)
  })

  it('la carga se limita entre 0 y 110 %', () => {
    expect(setLoad(initialState(), 2).load).toBe(1.1)
    expect(setLoad(initialState(), -1).load).toBe(0)
  })
})

describe('Plano del modelo 3D', () => {
  it('se asigna a los cinco pulverizadores de la Unidad 1 y a ningún otro motor', () => {
    const u1 = (name: string, family: string | null = null) =>
      drawingForAsset({ name, equipment_family: family, unit: UNITS[0] })
    expect(u1('Motor pulverizador de carbón A – U1')).toBe(PULVERIZADOR_U1)
    expect(u1('Motor pulverizador de carbón E – U1')).toBe(PULVERIZADOR_U1)
    expect(u1('Motor X', 'Pulverizador de carbón')).toBe(PULVERIZADOR_U1)
    expect(u1('Motor bomba de agua de alimentación A – U1')).toBeNull()
    expect(
      drawingForAsset({
        name: 'Motor Pulverizador de Carbón A – U2',
        equipment_family: null,
        unit: UNITS[1],
      }),
    ).toBeNull()
  })

  it('transcribe la placa del plano tal cual', () => {
    expect(PLATE).toEqual({
      potenciaKw: 190,
      tensionV: 6600,
      corrienteA: 24,
      frecuenciaHz: 60,
      polos: 8,
      rpmSincronas: 900,
    })
    // 8 polos a 60 Hz: 120 · 60 / 8 = 900 rpm síncronas.
    expect((120 * PLATE.frecuenciaHz) / PLATE.polos).toBe(PLATE.rpmSincronas)
  })
})

describe('Página del modelo 3D', () => {
  const PULVERIZADOR = makeAsset({ id: 'm-p', name: 'Motor pulverizador de carbón A – U1' })
  const BOMBA = makeAsset({ id: 'm-b', name: 'Motor bomba de agua de alimentación A – U1' })

  it('el menú del motor ofrece el modelo 3D solo cuando hay plano', async () => {
    mockApi({ assets: [PULVERIZADOR, BOMBA] })
    renderApp('/motores/m-p')
    const nav = await screen.findByRole('navigation', { name: /Opciones del motor/ })
    expect(within(nav).getByRole('link', { name: /Ver modelo 3D/ })).toHaveAttribute(
      'href',
      '/motores/m-p/modelo-3d',
    )
  })

  it('no ofrece el modelo 3D a un motor sin plano', async () => {
    mockApi({ assets: [BOMBA] })
    renderApp('/motores/m-b')
    const nav = await screen.findByRole('navigation', { name: /Opciones del motor/ })
    expect(within(nav).queryByRole('link', { name: /Ver modelo 3D/ })).toBeNull()
  })

  it('muestra el visor, rotula todo como SIMULADO y arranca el motor', async () => {
    mockApi({ assets: [PULVERIZADOR] })
    const user = userEvent.setup()
    renderApp('/motores/m-p/modelo-3d')

    // El visor se carga en diferido: en un PC cargado puede tardar más de 1 s.
    expect(await screen.findByTestId('visor-3d', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('Parámetros SIMULADOS')).toBeInTheDocument()
    expect(screen.getAllByText('SIMULADO').length).toBeGreaterThanOrEqual(3)
    // Datos del plano y supuestos, separados.
    expect(screen.getByRole('heading', { name: 'Datos del plano' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Supuestos de simulación' })).toBeInTheDocument()
    expect(screen.getByTestId('rpm')).toHaveTextContent('0')

    await user.click(screen.getByRole('button', { name: 'Arrancar' }))
    await waitFor(() => expect(screen.getAllByText('Arrancando').length).toBeGreaterThan(0), {
      timeout: 5000,
    })
    expect(screen.getByRole('button', { name: 'Arrancar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Detener' })).toBeEnabled()
    await waitFor(() => expect(Number(screen.getByTestId('rpm').textContent)).toBeGreaterThan(0), {
      timeout: 5000,
    })
  })

  it('un supuesto editado recalcula el factor de potencia nominal', async () => {
    mockApi({ assets: [PULVERIZADOR] })
    const user = userEvent.setup()
    renderApp('/motores/m-p/modelo-3d')

    const field = await screen.findByLabelText(/Rendimiento a plena carga/, {}, { timeout: 5000 })
    await user.clear(field)
    await user.type(field, '95{Enter}')
    // 190 / 0,95 = 200 kW; 200 / 274,4 kVA = 0,73.
    const fact = screen.getByText('Factor de potencia nominal resultante').closest('div')
    expect(fact).toHaveTextContent('0,73')
  })
})
