import { useCallback, useEffect, useRef, useState } from 'react'

import {
  initialState,
  sample,
  setLoad as setLoadState,
  start as startState,
  step,
  stop as stopState,
  type MotorSample,
  type MotorState,
  type Nameplate,
  type SimulationAssumptions,
} from './simulation'

/** Paso de la interfaz (10 por segundo) y de la integración. */
const TICK_MS = 100
const SUBSTEP_S = 0.05
/** Se guarda un punto de las gráficas cada 0,25 s, hasta 5 minutos. */
const RECORD_EVERY_S = 0.25
const HISTORY_SECONDS = 300

/** Corre la simulación en el navegador. No guarda nada ni envía datos a ninguna parte. */
export function useMotorSimulation(plate: Nameplate, assumptions: SimulationAssumptions) {
  const stateRef = useRef<MotorState>(initialState())
  const rpmRef = useRef(0)
  const assumptionsRef = useRef(assumptions)
  const lastRecordRef = useRef(-Infinity)
  const [latest, setLatest] = useState<MotorSample>(() =>
    sample(stateRef.current, plate, assumptions),
  )
  const [history, setHistory] = useState<MotorSample[]>([])

  useEffect(() => {
    assumptionsRef.current = assumptions
  }, [assumptions])

  useEffect(() => {
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      // Si la pestaña estuvo oculta, no se recupera de golpe más de medio segundo.
      let remaining = Math.min((now - last) / 1000, 0.5)
      last = now
      let state = stateRef.current
      while (remaining > 1e-6) {
        const dt = Math.min(SUBSTEP_S, remaining)
        state = step(state, dt, assumptionsRef.current)
        remaining -= dt
      }
      stateRef.current = state
      const current = sample(state, plate, assumptionsRef.current)
      rpmRef.current = current.rpm
      setLatest(current)
      if (state.t - lastRecordRef.current >= RECORD_EVERY_S) {
        lastRecordRef.current = state.t
        setHistory((previous) => {
          const cutoff = state.t - HISTORY_SECONDS
          const kept =
            previous.length && previous[0].t < cutoff
              ? previous.filter((p) => p.t >= cutoff)
              : previous
          return [...kept, current]
        })
      }
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [plate])

  const start = useCallback(() => {
    stateRef.current = startState(stateRef.current)
  }, [])
  const stop = useCallback(() => {
    stateRef.current = stopState(stateRef.current)
  }, [])
  const setLoad = useCallback((load: number) => {
    stateRef.current = setLoadState(stateRef.current, load)
  }, [])
  const clearHistory = useCallback(() => setHistory([]), [])

  return {
    latest,
    history,
    rpmRef,
    start,
    stop,
    setLoad,
    clearHistory,
  }
}
