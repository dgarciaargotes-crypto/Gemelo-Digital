/**
 * Simulación de un motor de inducción para el visor 3D. Todo lo que produce es SIMULADO: no hay
 * conexión con la planta (AGENTS, regla 15) y ningún valor se guarda ni alimenta tendencias.
 *
 * Parte de los datos de placa del plano y de unos supuestos que el plano no trae (rendimiento,
 * deslizamiento, corriente y tiempo de arranque). Los supuestos se muestran y se pueden editar;
 * nunca se presentan como datos de placa.
 */

import type { MotorDrawing } from './models'

export interface SimulationAssumptions {
  /** Rendimiento a plena carga, en fracción (0,93 = 93 %). */
  rendimiento: number
  /** Deslizamiento a plena carga, en fracción. */
  deslizamiento: number
  /** Corriente de arranque como múltiplo de la nominal. */
  corrienteArranque: number
  /** Tiempo de arranque, en segundos. */
  tiempoArranque: number
  /** Tiempo de parada por inercia, en segundos. */
  tiempoParada: number
}

export const DEFAULT_ASSUMPTIONS: SimulationAssumptions = {
  rendimiento: 0.93,
  deslizamiento: 0.012,
  corrienteArranque: 6,
  tiempoArranque: 8,
  tiempoParada: 25,
}

/** Límites de edición de cada supuesto: evitan combinaciones sin sentido físico. */
export const ASSUMPTION_LIMITS: Record<
  keyof SimulationAssumptions,
  { min: number; max: number; step: number }
> = {
  rendimiento: { min: 0.7, max: 0.99, step: 0.005 },
  deslizamiento: { min: 0.002, max: 0.06, step: 0.001 },
  corrienteArranque: { min: 2, max: 9, step: 0.5 },
  tiempoArranque: { min: 1, max: 60, step: 1 },
  tiempoParada: { min: 2, max: 180, step: 1 },
}

export type MotorPhase = 'detenido' | 'arrancando' | 'en marcha' | 'deteniendo'

export interface MotorState {
  /** Tiempo de simulación, en segundos. */
  t: number
  phase: MotorPhase
  /** Velocidad como fracción de la síncrona (0 a 1). */
  speed: number
  /** Carga pedida, en fracción de la potencia nominal (0 a 1,1). */
  load: number
  /** Carga que el motor entrega: sigue a la pedida con un pequeño retardo. */
  appliedLoad: number
  /** Velocidad al empezar la fase actual (para la rampa de arranque y la parada). */
  phaseStartSpeed: number
  phaseStartT: number
}

export interface MotorSample {
  t: number
  phase: MotorPhase
  rpm: number
  /** Potencia eléctrica de entrada, kW. */
  potenciaKw: number
  /** Tensión entre líneas, V. */
  tensionV: number
  /** Corriente de línea, A. */
  corrienteA: number
  factorPotencia: number
  /** Deslizamiento, en fracción. */
  deslizamiento: number
  /** Par en el eje, N·m. */
  parNm: number
  /** Carga entregada, en fracción de la nominal. */
  carga: number
}

export interface Nameplate {
  potenciaKw: number
  tensionV: number
  corrienteA: number
  frecuenciaHz: number
  polos: number
  rpmSincronas: number
}

export function nameplateOf(drawing: MotorDrawing): Nameplate {
  return drawing.placa
}

/** Factor de potencia a plena carga que resulta de la placa y del rendimiento supuesto. */
export function ratedPowerFactor(plate: Nameplate, assumptions: SimulationAssumptions): number {
  const apparentKva = (Math.sqrt(3) * plate.tensionV * plate.corrienteA) / 1000
  const inputKw = plate.potenciaKw / assumptions.rendimiento
  return Math.min(inputKw / apparentKva, 0.99)
}

export function initialState(load = 0.8): MotorState {
  return {
    t: 0,
    phase: 'detenido',
    speed: 0,
    load,
    appliedLoad: 0,
    phaseStartSpeed: 0,
    phaseStartT: 0,
  }
}

export function start(state: MotorState): MotorState {
  if (state.phase === 'arrancando' || state.phase === 'en marcha') return state
  return { ...state, phase: 'arrancando', phaseStartSpeed: state.speed, phaseStartT: state.t }
}

export function stop(state: MotorState): MotorState {
  if (state.phase === 'detenido' || state.phase === 'deteniendo') return state
  return { ...state, phase: 'deteniendo', phaseStartSpeed: state.speed, phaseStartT: state.t }
}

export function setLoad(state: MotorState, load: number): MotorState {
  return { ...state, load: clamp(load, 0, 1.1) }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const k = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return k * k * (3 - 2 * k)
}

/** Velocidad de régimen para una carga, como fracción de la síncrona. */
export function steadySpeed(load: number, assumptions: SimulationAssumptions): number {
  return 1 - assumptions.deslizamiento * load
}

/** Avanza la simulación `dt` segundos. */
export function step(
  state: MotorState,
  dt: number,
  assumptions: SimulationAssumptions,
): MotorState {
  const t = state.t + dt
  // La carga del molino sigue a la pedida con una constante de tiempo de 1,5 s.
  const running = state.phase === 'en marcha'
  const loadTarget = running ? state.load : state.phase === 'arrancando' ? state.load * 0.3 : 0
  const appliedLoad =
    state.appliedLoad + (loadTarget - state.appliedLoad) * (1 - Math.exp(-dt / 1.5))
  const target = steadySpeed(appliedLoad, assumptions)

  if (state.phase === 'arrancando') {
    // Rampa casi lineal hasta el 90 % de la velocidad y aproximación suave al final.
    const elapsed = t - state.phaseStartT
    const remaining = 1 - state.phaseStartSpeed
    const progress = clamp(elapsed / (assumptions.tiempoArranque * remaining || 1e-6), 0, 1)
    const eased =
      progress < 0.85 ? (progress / 0.85) * 0.9 : 0.9 + 0.1 * smoothstep(0.85, 1, progress)
    const speed = Math.min(state.phaseStartSpeed + remaining * eased, target)
    const phase: MotorPhase = progress >= 1 ? 'en marcha' : 'arrancando'
    return { ...state, t, speed: phase === 'en marcha' ? target : speed, appliedLoad, phase }
  }
  if (state.phase === 'deteniendo') {
    // Desaceleración por inercia: más rápida a alta velocidad por la carga del molino.
    const elapsed = t - state.phaseStartT
    const progress = clamp(
      elapsed / (assumptions.tiempoParada * state.phaseStartSpeed || 1e-6),
      0,
      1,
    )
    const speed = state.phaseStartSpeed * (1 - progress) ** 1.6
    const phase: MotorPhase = progress >= 1 ? 'detenido' : 'deteniendo'
    return { ...state, t, speed: phase === 'detenido' ? 0 : speed, appliedLoad, phase }
  }
  if (state.phase === 'en marcha') {
    const speed = state.speed + (target - state.speed) * (1 - Math.exp(-dt / 0.8))
    return { ...state, t, speed, appliedLoad }
  }
  return { ...state, t, speed: 0, appliedLoad: 0 }
}

/** Ruido determinista y suave (sin `Math.random`): la misma `t` da el mismo valor. */
export function ripple(t: number, seed: number): number {
  return (
    Math.sin(t * 1.7 + seed) * 0.5 +
    Math.sin(t * 4.3 + seed * 2.1) * 0.3 +
    Math.sin(t * 11.9 + seed * 3.7) * 0.2
  )
}

/** Magnitudes eléctricas y mecánicas del estado actual. */
export function sample(
  state: MotorState,
  plate: Nameplate,
  assumptions: SimulationAssumptions,
): MotorSample {
  const syncRpm = plate.rpmSincronas
  const rpm = state.speed * syncRpm
  const energized = state.phase === 'arrancando' || state.phase === 'en marcha'
  // La red: tensión nominal con fluctuación de ±0,4 % y una caída durante el arranque.
  const baseVoltage = plate.tensionV * (1 + 0.004 * ripple(state.t, 1))

  if (!energized) {
    return {
      t: state.t,
      phase: state.phase,
      rpm,
      potenciaKw: 0,
      tensionV: baseVoltage,
      corrienteA: 0,
      factorPotencia: 0,
      deslizamiento: 0,
      parNm: 0,
      carga: 0,
    }
  }

  const pfRated = ratedPowerFactor(plate, assumptions)
  const ratedInputKw = plate.potenciaKw / assumptions.rendimiento
  const ratedLossKw = ratedInputKw - plate.potenciaKw
  const load = state.appliedLoad
  // Pérdidas: 35 % fijas (hierro y rozamiento) y 65 % en el cobre, que crecen con la carga².
  const lossKw = ratedLossKw * (0.35 + 0.65 * load * load)
  const outputKw = plate.potenciaKw * load
  const runInputKw = outputKw + lossKw
  // Reactiva: magnetización casi constante más dispersión, que crece con la carga².
  const ratedReactiveKvar = ratedInputKw * Math.tan(Math.acos(pfRated))
  const runReactiveKvar = ratedReactiveKvar * (0.82 + 0.18 * load * load)
  const runApparentKva = Math.hypot(runInputKw, runReactiveKvar)

  const target = steadySpeed(load, assumptions)
  // Durante el arranque la corriente se mantiene alta hasta ~80 % de la velocidad.
  const startBlend =
    state.phase === 'arrancando' ? 1 - smoothstep(0.75, 0.98, state.speed / target) : 0
  const startCurrent = plate.corrienteA * assumptions.corrienteArranque * (1 - 0.15 * state.speed)
  const voltage = baseVoltage * (1 - 0.02 * startBlend)
  const runCurrent = (runApparentKva * 1000) / (Math.sqrt(3) * voltage)
  const current = runCurrent + (startCurrent - runCurrent) * startBlend
  const pfStart = 0.25 + 0.2 * state.speed
  const pf = pfStart + (runInputKw / runApparentKva - pfStart) * (1 - startBlend)
  const currentRipple = current * (1 + 0.006 * ripple(state.t, 2))
  const inputKw = (Math.sqrt(3) * voltage * currentRipple * pf) / 1000
  const slip = 1 - state.speed
  // Par resistente del molino: proporcional a la carga, con el par nominal de la placa.
  const ratedOmega = (syncRpm * steadySpeed(1, assumptions) * 2 * Math.PI) / 60
  const torque = ((plate.potenciaKw * 1000) / ratedOmega) * load

  return {
    t: state.t,
    phase: state.phase,
    rpm: rpm * (1 + 0.0004 * ripple(state.t, 3)),
    potenciaKw: inputKw,
    tensionV: voltage,
    corrienteA: currentRipple,
    factorPotencia: pf,
    deslizamiento: slip,
    parNm: torque,
    carga: load,
  }
}
