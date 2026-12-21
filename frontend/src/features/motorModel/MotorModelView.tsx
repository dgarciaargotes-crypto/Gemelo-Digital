import { lazy, Suspense, useCallback, useId, useMemo, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { SelectField, TextField } from '../../components/ui/Field'
import { LoadingState } from '../../components/ui/LoadingState'
import { Alert } from '../../components/ui/Alert'
import { cx } from '../../utils/cx'
import { mainDimensions, type MotorDrawing } from './models'
import type { CameraView } from './MotorViewer'
import styles from './MotorModel.module.css'
import {
  ASSUMPTION_LIMITS,
  DEFAULT_ASSUMPTIONS,
  nameplateOf,
  ratedPowerFactor,
  steadySpeed,
  type MotorPhase,
  type MotorSample,
  type SimulationAssumptions,
} from './simulation'
import { TrendChart } from './TrendChart'
import { useMotorSimulation } from './useMotorSimulation'

// three.js solo se descarga al abrir el visor.
const MotorViewer = lazy(() => import('./MotorViewer'))

const PHASE_LABEL: Record<MotorPhase, string> = {
  detenido: 'Detenido',
  arrancando: 'Arrancando',
  'en marcha': 'En marcha',
  deteniendo: 'Deteniéndose',
}

const SPEED_FACTORS = [
  { value: '1', label: 'Tiempo real' },
  { value: '0.2', label: '1/5 de la real' },
  { value: '0.05', label: '1/20 de la real' },
  { value: '0.02', label: '1/50 de la real' },
]

const VIEWS: { name: CameraView; label: string }[] = [
  { name: 'iso', label: 'Isométrica' },
  { name: 'acople', label: 'Lado del acople' },
  { name: 'ventilador', label: 'Lado del ventilador' },
  { name: 'lateral', label: 'Lateral' },
  { name: 'superior', label: 'Superior' },
]

const WINDOWS = [
  { value: '60', label: 'Último minuto' },
  { value: '120', label: 'Últimos 2 minutos' },
  { value: '300', label: 'Últimos 5 minutos' },
]

const fmt = (digits: number) =>
  new Intl.NumberFormat('es-CO', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const F0 = fmt(0)
const F1 = fmt(1)
const F2 = fmt(2)

interface Readout {
  key: string
  label: string
  value: string
  unit: string
  nominal?: string
}

function readouts(
  s: MotorSample,
  drawing: MotorDrawing,
  ratedRpm: number,
  ratedPf: number,
  slipRated: number,
): Readout[] {
  const p = drawing.placa
  const ratedTorque = (p.potenciaKw * 1000 * 60) / (2 * Math.PI * ratedRpm)
  return [
    {
      key: 'rpm',
      label: 'Velocidad',
      value: F0.format(s.rpm),
      unit: 'rpm',
      nominal: `Síncrona (placa): ${p.rpmSincronas} rpm`,
    },
    {
      key: 'potencia',
      label: 'Potencia eléctrica',
      value: F1.format(s.potenciaKw),
      unit: 'kW',
      nominal: `Placa (en el eje): ${p.potenciaKw} kW`,
    },
    {
      key: 'tension',
      label: 'Tensión entre líneas',
      value: F0.format(s.tensionV),
      unit: 'V',
      nominal: `Placa: ${F0.format(p.tensionV)} V`,
    },
    {
      key: 'corriente',
      label: 'Corriente de línea',
      value: F1.format(s.corrienteA),
      unit: 'A',
      nominal: `Placa: ${p.corrienteA} A`,
    },
    {
      key: 'fp',
      label: 'Factor de potencia',
      value: F2.format(s.factorPotencia),
      unit: '',
      nominal: `Nominal (supuesto): ${F2.format(ratedPf)}`,
    },
    {
      key: 'deslizamiento',
      label: 'Deslizamiento',
      value: F2.format(s.deslizamiento * 100),
      unit: '%',
      nominal: `A plena carga (supuesto): ${F2.format(slipRated * 100)} %`,
    },
    {
      key: 'par',
      label: 'Par en el eje',
      value: F0.format(s.parNm),
      unit: 'N·m',
      nominal: `Nominal: ${F0.format(ratedTorque)} N·m`,
    },
    { key: 'carga', label: 'Carga entregada', value: F0.format(s.carga * 100), unit: '%' },
  ]
}

/** Campo numérico de un supuesto: se confirma al salir del campo o con Intro. */
function AssumptionField({
  label,
  hint,
  suffix,
  value,
  scale,
  limits,
  onCommit,
}: {
  label: string
  hint: string
  suffix: string
  value: number
  scale: number
  limits: { min: number; max: number; step: number }
  onCommit: (value: number) => void
}) {
  const shown = Number((value * scale).toFixed(3))
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const parsed = Number(draft.replace(',', '.')) / scale
    if (Number.isFinite(parsed)) {
      onCommit(Math.min(Math.max(parsed, limits.min), limits.max))
    }
    setDraft(null)
  }
  return (
    <TextField
      label={label}
      hint={`${hint} Entre ${Number((limits.min * scale).toFixed(3))} y ${Number((limits.max * scale).toFixed(3))}.`}
      suffix={suffix}
      required
      inputMode="decimal"
      value={draft ?? String(shown).replace('.', ',')}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
      }}
    />
  )
}

/** Visor 3D del motor con el panel de parámetros simulados y sus gráficas. */
export function MotorModelView({
  drawing,
  motorName,
}: {
  drawing: MotorDrawing
  motorName: string
}) {
  const plate = useMemo(() => nameplateOf(drawing), [drawing])
  const [assumptions, setAssumptions] = useState<SimulationAssumptions>(DEFAULT_ASSUMPTIONS)
  const sim = useMotorSimulation(plate, assumptions)
  const [load, setLoad] = useState(80)
  const [speedFactor, setSpeedFactor] = useState('0.05')
  const [cutaway, setCutaway] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [view, setView] = useState<{ name: CameraView; nonce: number }>({ name: 'iso', nonce: 0 })
  const [windowSeconds, setWindowSeconds] = useState('60')
  const [viewerError, setViewerError] = useState<string | null>(null)
  const loadId = useId()
  const onViewerError = useCallback((message: string) => setViewerError(message), [])

  const s = sim.latest
  const ratedPf = ratedPowerFactor(plate, assumptions)
  const ratedRpm = plate.rpmSincronas * steadySpeed(1, assumptions)
  const running = s.phase === 'arrancando' || s.phase === 'en marcha'
  const series = useMemo(() => {
    const pick = (fn: (p: MotorSample) => number) =>
      sim.history.map((p) => ({ t: p.t, value: fn(p) }))
    return {
      rpm: pick((p) => p.rpm),
      potencia: pick((p) => p.potenciaKw),
      corriente: pick((p) => p.corrienteA),
      tension: pick((p) => p.tensionV),
      fp: pick((p) => p.factorPotencia),
      par: pick((p) => p.parNm),
    }
  }, [sim.history])
  const windowS = Number(windowSeconds)
  // Las gráficas avanzan con cada punto registrado (4 por segundo), no con cada lectura del panel.
  const chartNow = sim.history.at(-1)?.t ?? 0

  const changeLoad = (value: number) => {
    setLoad(value)
    sim.setLoad(value / 100)
  }

  return (
    <div className={styles.layout}>
      <Alert tone="info" title="Parámetros SIMULADOS">
        Los valores de este panel no son mediciones de {motorName}: el gemelo digital no está
        conectado a la planta. Parten de la placa del plano y de los supuestos de simulación que
        aparecen abajo, y no se guardan.
      </Alert>

      <div className={styles.stage}>
        <section className={styles.viewerCard} aria-label="Modelo 3D del motor">
          <div className={styles.toolbar} role="toolbar" aria-label="Vistas de la cámara">
            {VIEWS.map((v) => (
              <button
                key={v.name}
                type="button"
                className={cx(styles.toolButton, view.name === v.name && styles.toolButtonActive)}
                aria-pressed={view.name === v.name}
                onClick={() => setView((prev) => ({ name: v.name, nonce: prev.nonce + 1 }))}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className={styles.viewerFrame}>
            {viewerError ? (
              <div className={styles.viewerError}>
                <Alert tone="error" title="No se puede mostrar el modelo 3D">
                  {viewerError}
                </Alert>
              </div>
            ) : (
              <Suspense fallback={<LoadingState label="Cargando el modelo 3D…" />}>
                <MotorViewer
                  drawing={drawing}
                  rpmRef={sim.rpmRef}
                  speedFactor={Number(speedFactor)}
                  cutaway={cutaway}
                  view={view}
                  autoRotate={autoRotate}
                  onError={onViewerError}
                />
              </Suspense>
            )}
            <div className={styles.rpmBadge} aria-live="off">
              <span className={styles.rpmValue} data-testid="rpm">
                {F0.format(s.rpm)}
              </span>
              <span className={styles.rpmUnit}>rpm</span>
              <span className={cx(styles.phase, styles[`phase_${s.phase.replace(' ', '_')}`])}>
                {PHASE_LABEL[s.phase]}
              </span>
              <span className={styles.simTag}>SIMULADO</span>
            </div>
            <p className={styles.viewerHint}>
              Arrastre para girar · rueda para acercar · clic derecho para desplazar · pase el
              puntero sobre una pieza para ver su nombre
            </p>
          </div>
          <div className={styles.viewerOptions}>
            <label className={styles.switch}>
              <input
                type="checkbox"
                role="switch"
                checked={cutaway}
                onChange={(event) => setCutaway(event.target.checked)}
              />
              <span className={styles.switchTrack} aria-hidden="true">
                <span className={styles.switchThumb} />
              </span>
              <span>Vista en corte (rotor, estator y ventilador)</span>
            </label>
            <label className={styles.switch}>
              <input
                type="checkbox"
                role="switch"
                checked={autoRotate}
                onChange={(event) => setAutoRotate(event.target.checked)}
              />
              <span className={styles.switchTrack} aria-hidden="true">
                <span className={styles.switchThumb} />
              </span>
              <span>Girar la cámara alrededor del motor</span>
            </label>
          </div>
        </section>

        <aside className={styles.panel} aria-labelledby={`${loadId}-panel`}>
          <header className={styles.panelHeader}>
            <h2 id={`${loadId}-panel`} className={styles.panelTitle}>
              Parámetros del motor
            </h2>
            <span className={styles.simTag}>SIMULADO</span>
          </header>

          <div className={styles.controls}>
            <Button onClick={sim.start} disabled={running}>
              Arrancar
            </Button>
            <Button variant="secondary" onClick={sim.stop} disabled={!running}>
              Detener
            </Button>
          </div>

          <div className={styles.loadControl}>
            <label htmlFor={loadId} className={styles.loadLabel}>
              Carga del pulverizador: <strong>{load} %</strong>
            </label>
            <input
              id={loadId}
              type="range"
              min={0}
              max={110}
              step={5}
              value={load}
              onChange={(event) => changeLoad(Number(event.target.value))}
              aria-valuetext={`${load} % de la potencia nominal`}
            />
            <span className={styles.muted}>Fracción de los {plate.potenciaKw} kW de placa.</span>
          </div>

          <dl className={styles.readouts}>
            {readouts(s, drawing, ratedRpm, ratedPf, assumptions.deslizamiento).map((r) => (
              <div key={r.key} className={styles.readout}>
                <dt>{r.label}</dt>
                <dd>
                  <span className={styles.readoutValue}>{r.value}</span>
                  {r.unit ? <span className={styles.readoutUnit}> {r.unit}</span> : null}
                </dd>
                {r.nominal ? <dd className={styles.readoutNominal}>{r.nominal}</dd> : null}
              </div>
            ))}
          </dl>

          <SelectField
            label="Velocidad del giro en pantalla"
            hint="A 900 rpm el ojo no distingue el giro: por eso se muestra más lento. Las RPM del panel son las simuladas."
            required
            value={speedFactor}
            onChange={(event) => setSpeedFactor(event.target.value)}
          >
            {SPEED_FACTORS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </SelectField>
        </aside>
      </div>

      <section className={styles.charts} aria-labelledby={`${loadId}-charts`}>
        <header className={styles.chartsHeader}>
          <div>
            <h2 id={`${loadId}-charts`} className={styles.sectionTitle}>
              Comportamiento en el tiempo <span className={styles.simTag}>SIMULADO</span>
            </h2>
            <p className={styles.muted}>
              Se registran mientras esta página está abierta. La línea gris punteada es el valor de
              placa; no es un límite de alarma.
            </p>
          </div>
          <div className={styles.chartsActions}>
            <SelectField
              label="Ventana"
              required
              value={windowSeconds}
              onChange={(event) => setWindowSeconds(event.target.value)}
            >
              {WINDOWS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </SelectField>
            <Button variant="ghost" onClick={sim.clearHistory}>
              Borrar gráficas
            </Button>
          </div>
        </header>
        <div className={styles.chartGrid}>
          <TrendChart
            title="Velocidad"
            unit="rpm"
            points={series.rpm}
            now={chartNow}
            windowSeconds={windowS}
            nominal={plate.rpmSincronas}
            digits={0}
          />
          <TrendChart
            title="Potencia eléctrica"
            unit="kW"
            points={series.potencia}
            now={chartNow}
            windowSeconds={windowS}
          />
          <TrendChart
            title="Corriente de línea"
            unit="A"
            points={series.corriente}
            now={chartNow}
            windowSeconds={windowS}
            nominal={plate.corrienteA}
          />
          <TrendChart
            title="Tensión entre líneas"
            unit="V"
            points={series.tension}
            now={chartNow}
            windowSeconds={windowS}
            nominal={plate.tensionV}
            digits={0}
            zeroBased={false}
          />
          <TrendChart
            title="Factor de potencia"
            unit=""
            points={series.fp}
            now={chartNow}
            windowSeconds={windowS}
            digits={2}
          />
          <TrendChart
            title="Par en el eje"
            unit="N·m"
            points={series.par}
            now={chartNow}
            windowSeconds={windowS}
            digits={0}
          />
        </div>
      </section>

      <div className={styles.infoGrid}>
        <section className={styles.infoCard} aria-labelledby={`${loadId}-plano`}>
          <h2 id={`${loadId}-plano`} className={styles.sectionTitle}>
            Datos del plano
          </h2>
          <p className={styles.muted}>{drawing.fuente}</p>
          <h3 className={styles.subTitle}>Placa</h3>
          <dl className={styles.facts}>
            <div>
              <dt>Potencia</dt>
              <dd>{plate.potenciaKw} kW</dd>
            </div>
            <div>
              <dt>Tensión</dt>
              <dd>{F0.format(plate.tensionV)} V</dd>
            </div>
            <div>
              <dt>Corriente</dt>
              <dd>{plate.corrienteA} A</dd>
            </div>
            <div>
              <dt>Frecuencia</dt>
              <dd>{plate.frecuenciaHz} Hz</dd>
            </div>
            <div>
              <dt>Polos</dt>
              <dd>{plate.polos}</dd>
            </div>
            <div>
              <dt>Velocidad síncrona</dt>
              <dd>{plate.rpmSincronas} rpm</dd>
            </div>
          </dl>
          <h3 className={styles.subTitle}>Cajetín</h3>
          <dl className={styles.facts}>
            {drawing.cajetin.map((item) => (
              <div key={item.etiqueta}>
                <dt>{item.etiqueta}</dt>
                <dd>{item.valor}</dd>
              </div>
            ))}
          </dl>
          <h3 className={styles.subTitle}>Cotas principales</h3>
          <dl className={styles.facts}>
            {mainDimensions(drawing).map((item) => (
              <div key={item.etiqueta}>
                <dt>{item.etiqueta}</dt>
                <dd>{item.valor}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.muted}>
            El plano no acota el interior: el rotor, el estator, el ventilador y los rodamientos del
            modelo son ilustrativos.
          </p>
        </section>

        <section className={styles.infoCard} aria-labelledby={`${loadId}-supuestos`}>
          <h2 id={`${loadId}-supuestos`} className={styles.sectionTitle}>
            Supuestos de simulación
          </h2>
          <p className={styles.muted}>
            El plano no trae estos valores. Son supuestos para la simulación, no datos de placa;
            puede cambiarlos y el panel se recalcula.
          </p>
          <div className={styles.assumptions}>
            <AssumptionField
              label="Rendimiento a plena carga"
              hint="Con la placa fija el factor de potencia nominal."
              suffix="%"
              value={assumptions.rendimiento}
              scale={100}
              limits={ASSUMPTION_LIMITS.rendimiento}
              onCommit={(v) => setAssumptions((a) => ({ ...a, rendimiento: v }))}
            />
            <AssumptionField
              label="Deslizamiento a plena carga"
              hint="Fija la velocidad con carga."
              suffix="%"
              value={assumptions.deslizamiento}
              scale={100}
              limits={ASSUMPTION_LIMITS.deslizamiento}
              onCommit={(v) => setAssumptions((a) => ({ ...a, deslizamiento: v }))}
            />
            <AssumptionField
              label="Corriente de arranque"
              hint="Múltiplo de la corriente de placa."
              suffix="× In"
              value={assumptions.corrienteArranque}
              scale={1}
              limits={ASSUMPTION_LIMITS.corrienteArranque}
              onCommit={(v) => setAssumptions((a) => ({ ...a, corrienteArranque: v }))}
            />
            <AssumptionField
              label="Tiempo de arranque"
              hint="De detenido a la velocidad de régimen."
              suffix="s"
              value={assumptions.tiempoArranque}
              scale={1}
              limits={ASSUMPTION_LIMITS.tiempoArranque}
              onCommit={(v) => setAssumptions((a) => ({ ...a, tiempoArranque: v }))}
            />
            <AssumptionField
              label="Tiempo de parada por inercia"
              hint="De la velocidad de régimen a cero."
              suffix="s"
              value={assumptions.tiempoParada}
              scale={1}
              limits={ASSUMPTION_LIMITS.tiempoParada}
              onCommit={(v) => setAssumptions((a) => ({ ...a, tiempoParada: v }))}
            />
          </div>
          <dl className={styles.facts}>
            <div>
              <dt>Factor de potencia nominal resultante</dt>
              <dd>{F2.format(ratedPf)}</dd>
            </div>
            <div>
              <dt>Velocidad a plena carga resultante</dt>
              <dd>{F0.format(ratedRpm)} rpm</dd>
            </div>
          </dl>
          <Button variant="secondary" onClick={() => setAssumptions(DEFAULT_ASSUMPTIONS)}>
            Restablecer supuestos
          </Button>
        </section>
      </div>
    </div>
  )
}
