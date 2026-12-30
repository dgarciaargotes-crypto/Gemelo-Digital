import { useState } from 'react'

import { Alert } from '../../components/ui/Alert'
import { LoadingState } from '../../components/ui/LoadingState'
import type { AssetDetail } from '../assets/types'
import { useResource } from '../assets/useResource'
import { ReportChart, type ChartSpec } from '../electricalReports/ReportChart'
import { vibrationReportsApi } from './api'
import type { SoftwareAlarm, VibrationPoint, VibrationResult } from './types'
import { MotorLinkPanel, SpectrumSection } from './VibrationAnalysis'
import styles from './Vibration.module.css'

/** Puntos 1 y 2 en el motor; 3 y 4 en el equipo accionado (decisión del usuario, 2026-12-08). */
const GROUPS = [
  { key: 'motor', title: 'Motor', points: [1, 2] },
  { key: 'accionado', title: 'Equipo accionado', points: [3, 4] },
] as const

const DIRECTIONS = ['H', 'V', 'A'] as const
const DIRECTION_NAMES = { H: 'Horizontal', V: 'Vertical', A: 'Axial' } as const
// Paleta GECELCA para las direcciones.
const DIRECTION_COLORS = { H: '#0050b6', V: '#7f7f7f', A: '#002f6d' } as const

const ALARM_NAMES: Record<SoftwareAlarm, string> = {
  verde: 'Verde',
  amarillo: 'Amarillo',
  naranja: 'Naranja',
  rojo: 'Rojo',
}
// Mismos tonos que las celdas (Vibration.module.css).
const ALARM_FILL: Record<SoftwareAlarm, string> = {
  verde: '#00a54e',
  amarillo: '#ffc20e',
  naranja: '#eb751b',
  rojo: '#d62828',
}

// Dos decimales como mínimo; tres si el informe los trae (p. ej. 0,841).
const number = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
})

function fmtValue(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : number.format(value)
}

/** Fecha y hora tal como las imprime el software (hora local de planta). */
function fmtStamp(value: string | null): string {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/.exec(value)
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}` : value
}

function fmtDay(value: string | null, short = false): string {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return value
  return `${match[3]}/${match[2]}/${short ? match[1].slice(2) : match[1]}`
}

function fmtPct(value: number | null): string {
  if (value === null || value === undefined) return '—'
  return `${value > 0 ? '+' : ''}${value}%`
}

/** «HORIZONTAL LADO LIBRE MOTOR» → «Lado libre motor». */
function sideName(points: VibrationPoint[], point: number): string {
  const text = points.find((item) => item.punto === point)?.descripcion ?? ''
  const side = text.replace(/^(HORIZONTAL|VERTICAL|AXIAL)\s+/i, '').toLowerCase()
  return side ? side[0].toUpperCase() + side.slice(1) : `Punto ${point}`
}

function ValueCell({ value, alarm }: { value: number | null; alarm: SoftwareAlarm | null }) {
  return (
    <td className={`${styles.num} ${alarm ? styles[alarm] : ''}`}>
      {fmtValue(value)}
      {alarm ? <span className="visually-hidden"> (alarma {ALARM_NAMES[alarm]})</span> : null}
    </td>
  )
}

function ReadingsTable({ result }: { result: VibrationResult }) {
  const points = result.data.puntos
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption>
          {result.machine_name} · lecturas de velocidad (VEL RMS). Color: alarma del software.
        </caption>
        <thead>
          <tr>
            <th scope="col">Punto</th>
            <th scope="col">Descripción</th>
            <th scope="col">Fecha y hora</th>
            <th scope="col" className={styles.numHead}>
              Valor −2
            </th>
            <th scope="col" className={styles.numHead}>
              Valor −1
            </th>
            <th scope="col" className={styles.numHead}>
              Última
            </th>
            <th scope="col">Unidad</th>
            <th scope="col" className={styles.numHead}>
              % Último/Prev
            </th>
          </tr>
        </thead>
        {GROUPS.map((group) => (
          <tbody key={group.key}>
            <tr className={styles.groupRow}>
              <th scope="colgroup" colSpan={8}>
                {group.title} (puntos {group.points.join(' y ')})
              </th>
            </tr>
            {points
              .filter((point) => (group.points as readonly number[]).includes(point.punto))
              .map((point) => (
                <tr key={point.codigo}>
                  <th scope="row">{point.codigo}</th>
                  <td>{point.descripcion}</td>
                  <td className={styles.stamp}>{fmtStamp(point.fecha_hora)}</td>
                  {[0, 1, 2].map((index) => (
                    <ValueCell
                      key={index}
                      value={point.valores[index] ?? null}
                      alarm={point.alarmas[index] ?? null}
                    />
                  ))}
                  <td>{point.unidad}</td>
                  <td className={styles.num}>{fmtPct(point.variacion_pct)}</td>
                </tr>
              ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

function trendSpec(results: VibrationResult[], point: number, title: string): ChartSpec {
  const unit = results.at(-1)?.data.puntos.find((item) => item.punto === point)?.unidad ?? ''
  return {
    title,
    kind: 'line',
    categories: results.map((result) => fmtDay(result.report_date, true)),
    yLabel: unit,
    digits: 2,
    series: DIRECTIONS.map((direction) => {
      const readings = results.map((result) =>
        result.data.puntos.find((item) => item.punto === point && item.direccion === direction),
      )
      return {
        name: DIRECTION_NAMES[direction],
        color: DIRECTION_COLORS[direction],
        values: readings.map((reading) => reading?.valores[2] ?? null),
        markers: readings.map((reading) => {
          const alarm = reading?.alarmas[2]
          return alarm ? ALARM_FILL[alarm] : null
        }),
      }
    }),
    note: 'Última lectura de cada informe. El relleno de cada punto es el color de alarma del software.',
  }
}

function Legend() {
  return (
    <ul className={styles.legend} aria-label="Colores de alarma del software">
      {(Object.keys(ALARM_NAMES) as SoftwareAlarm[]).map((alarm) => (
        <li key={alarm}>
          <span className={`${styles.swatch} ${styles[alarm]}`} aria-hidden="true" />
          {ALARM_NAMES[alarm]}
        </li>
      ))}
    </ul>
  )
}

/**
 * Lecturas de vibraciones del motor: tabla del informe elegido y tendencia por
 * punto, separadas en motor y equipo accionado.
 */
export function VibrationReadings({ asset }: { asset: AssetDetail }) {
  const results = useResource(
    (signal) => vibrationReportsApi.listForAsset(asset.id, signal),
    `vibration-${asset.id}`,
  )
  // Placa y hallazgos eléctricos; si fallan, la vista sigue sin la correlación.
  const context = useResource(
    (signal) => vibrationReportsApi.context(asset.id, signal).catch(() => null),
    `vibration-context-${asset.id}`,
  )
  const [selected, setSelected] = useState<string | null>(null)

  if (results.loading && !results.data) return <LoadingState label="Cargando vibraciones…" />
  if (results.error) {
    return (
      <Alert tone="error" title="No fue posible cargar las lecturas de vibraciones">
        {results.error}
      </Alert>
    )
  }
  const items = results.data?.items ?? []
  if (!items.length) return null

  const current = items.find((item) => item.id === selected) ?? items[items.length - 1]
  const demo = items.some((item) => item.source === 'demo')

  return (
    <section className={styles.section} aria-labelledby="vibration-readings-title">
      <header className={styles.head}>
        <div>
          <h2 id="vibration-readings-title" className={styles.title}>
            Lecturas del informe de vibraciones
          </h2>
          <p className={styles.meta}>
            Base: {current.report_base} · Informe del {fmtDay(current.report_date)} · {items.length}{' '}
            {items.length === 1 ? 'informe' : 'informes'}
          </p>
        </div>
        <label className={styles.picker}>
          Informe
          <select
            value={current.id}
            onChange={(event) => setSelected(event.target.value)}
            aria-label="Elegir el informe que muestra la tabla"
          >
            {[...items].reverse().map((item) => (
              <option key={item.id} value={item.id}>
                {fmtDay(item.report_date)}
                {item.id === items[items.length - 1].id ? ' (más reciente)' : ''}
              </option>
            ))}
          </select>
        </label>
      </header>

      {demo ? (
        <Alert tone="info" title="Datos de demostración">
          Valores y colores <strong>sintéticos</strong> para revisar la presentación; no son
          mediciones reales de este motor. Cuando llegue el primer «Informe básico» en PDF, sus
          datos reemplazarán a estos.
        </Alert>
      ) : null}

      {context.data ? (
        <MotorLinkPanel context={context.data} assetId={asset.id} demo={demo} />
      ) : null}

      <ReadingsTable result={current} />
      <Legend />

      <h3 className={`${styles.subtitle} section-divider`}>Tendencia por punto</h3>
      {GROUPS.map((group) => (
        <div key={group.key} className={styles.group}>
          <h4 className={styles.groupTitle}>{group.title}</h4>
          <div className={styles.charts}>
            {group.points.map((point) => (
              <ReportChart
                key={point}
                spec={trendSpec(
                  items,
                  point,
                  `Punto ${point} · ${sideName(current.data.puntos, point)}`,
                )}
              />
            ))}
          </div>
        </div>
      ))}

      <SpectrumSection result={current} context={context.data ?? null} />
    </section>
  )
}
