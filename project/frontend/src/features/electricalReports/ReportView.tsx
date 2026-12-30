import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { getErrorMessage } from '../../services/api'
import { annexTitle, useAnnexLabels } from './annexLabels'
import { Discrepancies } from './Discrepancies'
import { electricalReportsApi } from './api'
import { Cond, CondPill, DateVal, Num, Paras, SeriesEditor, Txt } from './editing'
import { EditContext, getIn, setIn, useEdit, type Path } from './editState'
import styles from './ElectricalReports.module.css'
import { CONDITION_LEVELS, fmtDate, fmtNumber } from './format'
import { ReportChart, type ChartLimit, type ChartSpec } from './ReportChart'
import { ReportImageView } from './ReportImageView'
import type {
  Discrepancy,
  GroupedPoint,
  ReportData,
  ReportEdit,
  ReportResult,
  SeriesPoint,
} from './types'
import { LoadingState } from '../../components/ui/LoadingState'

// Precaución y severo: colores originales de la guía (decisión del usuario, 2026-11-16).
const PRECAUTION = '#ffc20e'
const OBSERVATION = '#0050b6'
const SEVERE = '#d62828'

// ---------------------------------------------------------------- utilidades de gráficas

function series(
  title: string,
  points: SeriesPoint[] | undefined,
  opts: Partial<ChartSpec> = {},
): ChartSpec {
  const list = points ?? []
  return {
    title,
    kind: 'bar',
    categories: list.map((p) => p.etiqueta || fmtDate(p.fecha)),
    sublabels: list.map((p) => p.empresa),
    series: [{ name: opts.yLabel ?? 'Valor', values: list.map((p) => p.valor ?? null) }],
    highlightLast: true,
    xLabel: 'Campaña',
    ...opts,
  }
}

function grouped(
  title: string,
  groups: GroupedPoint[] | undefined,
  names: string[],
  opts: Partial<ChartSpec> = {},
): ChartSpec {
  const list = groups ?? []
  return {
    title,
    kind: 'grouped',
    categories: list.map((g) => g.etiqueta || fmtDate(g.fecha)),
    sublabels: list.map((g) => g.empresa),
    series: names.map((name, i) => ({ name, values: list.map((g) => g.valores?.[i] ?? null) })),
    highlightLast: true,
    xLabel: 'Campaña',
    ...opts,
  }
}

function limit(value: number, label: string, color?: string): ChartLimit {
  return { value, label, color }
}

// ---------------------------------------------------------------- piezas de composición

function Section({
  title,
  condition,
  children,
  id,
}: {
  title: string
  condition?: Path
  children: ReactNode
  id?: string
}) {
  const show = useAnnexLabels()
  return (
    <section className={styles.annex} id={id}>
      <header className={styles.annexHeader}>
        <h3>{annexTitle(title, show)}</h3>
        {condition ? <Cond path={condition} /> : null}
      </header>
      <div className={styles.annexBody}>{children}</div>
    </section>
  )
}

function Env({ base }: { base: Path }) {
  return (
    <dl className={styles.envGrid}>
      <div>
        <dt>T. ambiente</dt>
        <dd>
          <Num path={[...base, 'temperatura_ambiente_c']} digits={1} unit="°C" />
        </dd>
      </div>
      <div>
        <dt>T. devanado</dt>
        <dd>
          <Num path={[...base, 'temperatura_devanado_c']} digits={1} unit="°C" />
        </dd>
      </div>
      <div>
        <dt>Humedad relativa</dt>
        <dd>
          <Num path={[...base, 'humedad_relativa_pct']} digits={0} unit="%" />
        </dd>
      </div>
    </dl>
  )
}

function KeyValues({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className={styles.kvGrid}>
      {items.map(([label, node]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{node}</dd>
        </div>
      ))}
    </dl>
  )
}

function ChartBlock({ spec, editor }: { spec: ChartSpec; editor?: ReactNode }) {
  return (
    <div>
      <ReportChart spec={spec} />
      {editor}
    </div>
  )
}

// ---------------------------------------------------------------- resumen

const PLATE: [string, Path, 'txt' | 'num', number?][] = [
  ['Fabricante', ['placa', 'fabricante'], 'txt'],
  ['Serial', ['placa', 'serial'], 'txt'],
  ['Tensión (V)', ['placa', 'tension_v'], 'num', 0],
  ['Potencia', ['placa', 'potencia'], 'num', 0],
  ['Corriente (A)', ['placa', 'corriente_a'], 'num', 1],
  ['R.P.M.', ['placa', 'rpm'], 'num', 0],
  ['Factor de potencia', ['placa', 'factor_potencia'], 'txt'],
  ['Eficiencia', ['placa', 'eficiencia'], 'txt'],
  ['Factor de servicio', ['placa', 'factor_servicio'], 'txt'],
  ['Clase de aislamiento', ['placa', 'clase_aislamiento'], 'txt'],
  ['Frame', ['placa', 'frame'], 'txt'],
  ['N.º de polos', ['placa', 'polos'], 'num', 0],
  ['Frecuencia (Hz)', ['placa', 'frecuencia_hz'], 'num', 0],
  ['ID celda', ['placa', 'id_celda'], 'txt'],
]

function NameplatePanel({ data }: { data: ReportData }) {
  return (
    <div className={styles.panel}>
      <h3 className={styles.panelTitle}>Datos de placa del motor</h3>
      <table className={styles.plate}>
        <tbody>
          {PLATE.map(([label, path, kind, digits]) => (
            <tr key={label}>
              <th scope="row">
                {label === 'Potencia' ? `Potencia (${data.placa?.potencia_unidad ?? 'kW'})` : label}
              </th>
              <td>{kind === 'num' ? <Num path={path} digits={digits} /> : <Txt path={path} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ConnectionPanel() {
  return (
    <div className={`${styles.panel} ${styles.connectionPanel}`}>
      <h3 className={styles.panelTitle}>Lugar de conexión</h3>
      <svg
        viewBox="16 2 196 172"
        className={styles.connectionSvg}
        role="img"
        aria-label="Diagrama unifilar: OFF-LINE en bornes del motor (punto 0), ON-LINE en transformadores de la celda (punto 11)"
      >
        {[30, 60, 90].map((x) => (
          <g key={x}>
            <line x1={x} y1={6} x2={x} y2={124} className={styles.wire} />
            <rect x={x - 5} y={26} width={10} height={18} rx={2} className={styles.fuse} />
            <circle cx={x} cy={76} r={5.5} className={styles.ct} />
          </g>
        ))}
        <line x1={30} y1={124} x2={49} y2={140} className={styles.wire} />
        <line x1={90} y1={124} x2={71} y2={140} className={styles.wire} />
        <line x1={60} y1={124} x2={60} y2={132} className={styles.wire} />
        <circle cx={60} cy={150} r={18} className={styles.motorSymbol} />
        <text x={60} y={155.5} textAnchor="middle" className={styles.motorLetter}>
          M
        </text>
        {/* Punto 11: transformadores de la celda (ON-LINE). */}
        <line x1={97} y1={76} x2={132} y2={76} className={styles.onlineLeader} />
        <text x={136} y={73} className={styles.onlineLabel}>
          ON-LINE
        </text>
        <text x={136} y={85} className={styles.pointLabel}>
          Punto 11 · celda
        </text>
        {/* Punto 0: bornes del motor (OFF-LINE). */}
        {[30, 60, 90].map((x) => (
          <circle key={x} cx={x} cy={124} r={3.5} className={styles.offlineDot} />
        ))}
        <line x1={95} y1={124} x2={132} y2={124} className={styles.offlineLeader} />
        <text x={136} y={121} className={styles.offlineLabel}>
          OFF-LINE
        </text>
        <text x={136} y={133} className={styles.pointLabel}>
          Punto 0 · bornes
        </text>
      </svg>
      <dl className={styles.connectionPoints}>
        <div>
          <dt className={styles.offlineTag}>OFF-LINE</dt>
          <dd>Punto 0 (bornes del motor)</dd>
          <dd className={styles.connectionDate}>
            <DateVal path={['fecha_offline']} />
          </dd>
        </div>
        <div>
          <dt className={styles.onlineTag}>ON-LINE</dt>
          <dd>Punto 11 (transformadores en celda)</dd>
          <dd className={styles.connectionDate}>
            <DateVal path={['fecha_online']} />
          </dd>
        </div>
      </dl>
    </div>
  )
}

function GlobalPanel({ data }: { data: ReportData }) {
  const active = data.condicion_global
  return (
    <div className={styles.panel}>
      <h3 className={styles.panelTitle}>Condición global del motor</h3>
      <ul className={styles.levels}>
        {CONDITION_LEVELS.map((level) => (
          <li key={level.code} className={level.code === active ? styles.levelActive : undefined}>
            <CondPill value={level.code} />
            <span>{level.hint}</span>
            {level.code === active ? <strong className={styles.levelMark}>◀ Actual</strong> : null}
          </li>
        ))}
      </ul>
      <div className={styles.globalEdit}>
        <span>Condición declarada en el informe:</span> <Cond path={['condicion_global']} />
      </div>
    </div>
  )
}

const ZONES: [string, string][] = [
  ['fp_tan_delta', 'Factor de potencia / tan δ'],
  ['step_voltage', 'Step voltage'],
  ['indice_polarizacion', 'Índice de polarización'],
  ['resistencia_devanados', 'Resistencia de devanados'],
  ['inductancias', 'Inductancias'],
  ['circuito_potencia', 'Circuito de potencia'],
  ['calidad_potencia', 'Calidad de potencia'],
  ['estator', 'Estator'],
  ['rotor', 'Evaluación del rotor'],
  ['air_gap', 'Air gap (excentricidad)'],
]

/** Zona de falla de cada condición OFF-LINE, como la agrupa la tabla «Modo OFF-LINE». */
const OFFLINE_ZONE_GROUPS: [string, string[]][] = [
  ['Aislamiento', ['fp_tan_delta', 'step_voltage', 'indice_polarizacion']],
  ['Devanados', ['resistencia_devanados', 'inductancias']],
]

function ZoneCards({ keys }: { keys: string[] }) {
  return (
    <ul className={styles.zoneGrid}>
      {ZONES.filter(([key]) => keys.includes(key)).map(([key, label]) => (
        <li key={key}>
          <span>{label}</span>
          <Cond path={['condiciones', key]} />
        </li>
      ))}
    </ul>
  )
}

function ConditionGrid() {
  return (
    <div className={styles.zoneGroups}>
      <section className={`${styles.modeGroup} ${styles.modeOff}`} aria-label="Ensayos OFF-LINE">
        <h4 className={styles.modeGroupTitle}>
          Ensayos OFF-LINE <span className={styles.modeTag}>Motor detenido</span>
        </h4>
        {OFFLINE_ZONE_GROUPS.map(([zone, keys]) => (
          <div key={zone} className={styles.zoneSet}>
            <h5 className={styles.zoneSetTitle}>{zone}</h5>
            <ZoneCards keys={keys} />
          </div>
        ))}
      </section>
      <section className={`${styles.modeGroup} ${styles.modeOn}`} aria-label="Ensayos ON-LINE">
        <h4 className={styles.modeGroupTitle}>
          Ensayos ON-LINE <span className={styles.modeTag}>Motor en servicio</span>
        </h4>
        <ZoneCards keys={ZONES.slice(5).map(([key]) => key)} />
      </section>
    </div>
  )
}

type Row = {
  zone: string
  test: string
  /**
   * Criterio de aceptación que declara el informe de la contratista (ELECTRICAL_REPORT_IMPORT
   * §3). `null`: el informe no declara criterio. No es una norma aprobada (AGENTS 40 y 43).
   */
  criterion: string | null
  path?: Path
  digits?: number
  unit?: string
  cond: Path
}

const OFFLINE_ROWS: Row[] = [
  {
    zone: 'Aislamiento',
    test: 'Factor de potencia / tan δ @ 2 kV',
    criterion: 'Máx. 1,5 %',
    path: ['resultados_offline', 'fp_2kv'],
    unit: '%',
    cond: ['condiciones', 'fp_tan_delta'],
  },
  {
    zone: 'Aislamiento',
    test: '«Tip-Up» por fases',
    criterion: 'Máx. 1,0 %',
    path: ['resultados_offline', 'tip_up'],
    unit: '%',
    cond: ['condiciones', 'fp_tan_delta'],
  },
  {
    zone: 'Aislamiento',
    test: 'Capacitancia por fases',
    criterion: 'Diferencia entre escalones ≤ 3,0 %',
    path: ['resultados_offline', 'capacitancia_pf'],
    digits: 1,
    unit: 'pF',
    cond: ['condiciones', 'fp_tan_delta'],
  },
  {
    zone: 'Aislamiento',
    test: 'R. aislamiento 1 min, fases vs. tierra',
    criterion: 'Mín. 100 MΩ',
    path: ['resultados_offline', 'ir_1min_mohm'],
    digits: 0,
    unit: 'MΩ',
    cond: ['condiciones', 'indice_polarizacion'],
  },
  {
    zone: 'Aislamiento',
    test: 'Índice de polarización',
    criterion: 'IP ≥ 2,0',
    path: ['resultados_offline', 'indice_polarizacion'],
    cond: ['condiciones', 'indice_polarizacion'],
  },
  {
    zone: 'Aislamiento',
    test: 'Step voltage, fases vs. tierra',
    criterion: 'Cualitativo: comportamiento de la tendencia',
    cond: ['condiciones', 'step_voltage'],
  },
  {
    zone: 'Aislamiento',
    test: 'Capacitancia a tierra (CTG)',
    criterion: 'Cualitativo',
    path: ['resultados_offline', 'ctg_nf'],
    digits: 1,
    unit: 'nF',
    cond: ['anexos', 'capacitancia_tierra', 'condicion'],
  },
  {
    zone: 'Devanados',
    test: 'Desbalance inductivo',
    criterion: 'Máx. 7 %',
    path: ['resultados_offline', 'desbalance_inductivo_pct'],
    unit: '%',
    cond: ['condiciones', 'inductancias'],
  },
  {
    zone: 'Devanados',
    test: 'Desbalance resistivo',
    criterion: 'Máx. 3 %',
    path: ['resultados_offline', 'desbalance_resistivo_pct'],
    unit: '%',
    cond: ['condiciones', 'resistencia_devanados'],
  },
]

const ONLINE_ROWS: Row[] = [
  {
    zone: 'Circuito de potencia',
    test: '% Desbalance de tensión',
    criterion: 'Máx. 5 %',
    path: ['resultados_online', 'desbalance_tension_pct'],
    unit: '%',
    cond: ['condiciones', 'circuito_potencia'],
  },
  {
    zone: 'Circuito de potencia',
    test: '% Desbalance de corriente',
    criterion: 'Máx. 7 %',
    path: ['resultados_online', 'desbalance_corriente_pct'],
    unit: '%',
    cond: ['condiciones', 'circuito_potencia'],
  },
  {
    zone: 'Calidad de potencia',
    test: 'THD de tensión fase-fase',
    criterion: 'Máx. 5 %',
    path: ['resultados_online', 'thd_tension_pct'],
    unit: '%',
    cond: ['condiciones', 'calidad_potencia'],
  },
  {
    zone: 'Calidad de potencia',
    test: 'THD de corriente',
    criterion: 'Máx. 7 %',
    path: ['resultados_online', 'thd_corriente_pct'],
    unit: '%',
    cond: ['condiciones', 'calidad_potencia'],
  },
  {
    zone: 'Calidad de potencia',
    test: 'Cos φ (factor de potencia)',
    criterion: null,
    path: ['resultados_online', 'cos_phi'],
    cond: ['condiciones', 'calidad_potencia'],
  },
  {
    zone: 'Calidad de potencia',
    test: 'HVF',
    criterion: null,
    path: ['resultados_online', 'hvf_pct'],
    unit: '%',
    cond: ['condiciones', 'calidad_potencia'],
  },
  {
    zone: 'Estator',
    test: 'Desbalance de impedancia',
    criterion: 'Máx. 7 %',
    path: ['resultados_online', 'desbalance_impedancia_pct'],
    unit: '%',
    cond: ['condiciones', 'estator'],
  },
  {
    zone: 'Evaluación del rotor',
    test: 'Amplitud Fpp',
    criterion: '≥ 54 dB',
    path: ['resultados_online', 'fpp_db'],
    unit: 'dB',
    cond: ['condiciones', 'rotor'],
  },
  {
    zone: 'Air gap',
    test: 'Pico 1',
    criterion: 'Ideal < 15 dB; máx. 20 dB',
    path: ['resultados_online', 'pico_1_db'],
    unit: 'dB',
    cond: ['condiciones', 'air_gap'],
  },
  {
    zone: 'Air gap',
    test: 'Pico 2',
    criterion: 'Ideal < 15 dB; máx. 20 dB',
    path: ['resultados_online', 'pico_2_db'],
    unit: 'dB',
    cond: ['condiciones', 'air_gap'],
  },
  {
    zone: 'Air gap',
    test: 'Pico 3',
    criterion: 'Ideal < 15 dB; máx. 20 dB',
    path: ['resultados_online', 'pico_3_db'],
    unit: 'dB',
    cond: ['condiciones', 'air_gap'],
  },
  {
    zone: 'Air gap',
    test: 'Pico 4',
    criterion: 'Ideal < 15 dB; máx. 20 dB',
    path: ['resultados_online', 'pico_4_db'],
    unit: 'dB',
    cond: ['condiciones', 'air_gap'],
  },
]

/** Une número, símbolo y unidad con espacios que no se parten («máx.\u00a020\u00a0dB»). */
function keepTogether(text: string): string {
  return text
    .replace(/ (%|dB|MΩ)/g, '\u00a0$1')
    .replace(/([≤≥<>]|Máx\.|Mín\.|máx\.|mín\.) /g, '$1\u00a0')
}

/** Agrupa las filas consecutivas de la misma zona de falla, en el orden del informe. */
function groupByZone(rows: Row[]): [string, Row[]][] {
  const groups: [string, Row[]][] = []
  for (const row of rows) {
    const last = groups[groups.length - 1]
    if (last && last[0] === row.zone) last[1].push(row)
    else groups.push([row.zone, [row]])
  }
  return groups
}

function ModeTable({
  title,
  rows,
  data,
  tone,
}: {
  title: string
  rows: Row[]
  data: ReportData
  tone: 'off' | 'on'
}) {
  return (
    <div className={`${styles.modeCard} ${tone === 'off' ? styles.modeOff : styles.modeOn}`}>
      <h3 className={styles.modeTitle}>
        {title}{' '}
        <span className={styles.modeTag}>
          {tone === 'off' ? 'Motor detenido' : 'Motor en servicio'}
        </span>
      </h3>
      <div className={styles.tableScroll}>
        <table className={`${styles.dataTable} ${styles.modeTable}`}>
          <thead>
            <tr>
              <th>Zona de falla</th>
              <th>Ensayo</th>
              <th>Resultado</th>
              <th>
                Criterio de aceptación
                <span className={styles.criterionSource}>según el informe</span>
              </th>
              <th>Condición</th>
            </tr>
          </thead>
          {groupByZone(rows).map(([zone, zoneRows], g) => (
            <tbody key={zone} className={g % 2 ? styles.zoneBandAlt : styles.zoneBand}>
              {zoneRows.map((row, i) => {
                const cond = getIn(data, row.cond) as string | undefined
                const flagged = cond && !['NORMAL', 'NO APLICA', 'NO TEST'].includes(cond)
                return (
                  <tr key={row.test} className={flagged ? styles.flagged : undefined}>
                    {i === 0 ? (
                      <th scope="rowgroup" rowSpan={zoneRows.length} className={styles.zoneCell}>
                        {zone}
                      </th>
                    ) : null}
                    <td className={styles.testCell}>{row.test}</td>
                    <td className={styles.numCell}>
                      {row.path ? <Num path={row.path} digits={row.digits} unit={row.unit} /> : '—'}
                    </td>
                    <td
                      className={row.criterion ? styles.criterionCell : styles.criterionNone}
                      title="Criterio que declara el informe de la contratista. No es una norma aprobada: la aplicación no lo usa para calificar."
                    >
                      {row.criterion ? keepTogether(row.criterion) : 'El informe no lo declara'}
                    </td>
                    <td>
                      <Cond path={row.cond} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  )
}

function SummaryTab({ data }: { data: ReportData }) {
  return (
    <>
      <div className={styles.panels3}>
        <NameplatePanel data={data} />
        <ConnectionPanel />
        <GlobalPanel data={data} />
      </div>
      <ConditionGrid />
      <div className={styles.modeTablesWrap}>
        <div className={styles.modeTables}>
          <ModeTable title="Modo OFF-LINE" rows={OFFLINE_ROWS} data={data} tone="off" />
          <ModeTable title="Modo ON-LINE" rows={ONLINE_ROWS} data={data} tone="on" />
        </div>
      </div>
      <div className={styles.modes}>
        <section className={styles.textCard}>
          <h3>Conclusiones · modo OFF-LINE</h3>
          <Paras path={['conclusiones_offline']} />
        </section>
        <section className={styles.textCard}>
          <h3>Conclusiones · modo ON-LINE</h3>
          <Paras path={['conclusiones_online']} />
        </section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- selector de ensayos

/**
 * Caracterización de un ensayo del informe (pedido del usuario del 2026-12-27): cada ensayo es un
 * botón, como los datos de gases y aceite de los transformadores. Al tocarlo se despliegan solo sus
 * tablas y gráficas. Valor y condición se leen tal cual del informe; aquí no se califica nada.
 */
type TestItem = {
  id: string
  /** Zona de falla, como la agrupa la tabla del resumen. */
  zone: string
  label: string
  /** Qué trae el informe para este ensayo. */
  hint: string
  value?: { label: string; path: Path; digits?: number; unit?: string }
  cond?: Path
  render: () => ReactNode
}

function TestPicker({ mode, items }: { mode: 'off' | 'on'; items: TestItem[] }) {
  const { data } = useEdit()
  // Nada elegido al abrir: las tablas y gráficas aparecen al tocar un ensayo.
  const [picked, setPicked] = useState('')
  const view = useRef<HTMLDivElement>(null)
  const zones = [...new Set(items.map((i) => i.zone))]
  const grouped = zones.some((z) => items.filter((i) => i.zone === z).length > 1)
  const item = items.find((i) => i.id === picked)

  function pick(id: string) {
    setPicked(id)
    // Lleva el ensayo a la vista: el usuario no tiene que buscarlo.
    window.requestAnimationFrame(() =>
      view.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
    )
  }

  function card(i: TestItem) {
    const value = i.value ? (getIn(data, i.value.path) as number | null | undefined) : undefined
    return (
      <button
        key={i.id}
        type="button"
        className={styles.testCard}
        aria-pressed={i.id === picked}
        onClick={() => pick(i.id)}
      >
        <span className={styles.testName}>{i.label}</span>
        <span className={styles.testHint}>{i.hint}</span>
        {i.value && value !== null && value !== undefined ? (
          <span className={styles.testValue}>
            {i.value.label}: {fmtNumber(value, i.value.digits ?? 2)}
            {i.value.unit ? <small> {i.value.unit}</small> : null}
          </span>
        ) : null}
        {i.cond ? (
          <span className={styles.testCond}>
            <CondPill value={getIn(data, i.cond) as string | null | undefined} />
          </span>
        ) : null}
      </button>
    )
  }

  return (
    <>
      <section
        className={`${styles.picker} ${mode === 'off' ? styles.modeOff : styles.modeOn}`}
        aria-label={`Ensayos ${mode === 'off' ? 'OFF-LINE' : 'ON-LINE'}`}
      >
        <h3 className={styles.pickerTitle}>Elija el ensayo que quiere ver</h3>
        {grouped ? (
          zones.map((zone) => (
            <div key={zone} className={styles.zoneSet}>
              <h4 className={styles.zoneSetTitle}>{zone}</h4>
              <div className={styles.testGrid} role="group" aria-label={zone}>
                {items.filter((i) => i.zone === zone).map(card)}
              </div>
            </div>
          ))
        ) : (
          <div className={styles.testGrid} role="group" aria-label="Ensayos">
            {items.map(card)}
          </div>
        )}
      </section>
      <div ref={view} className={styles.scrollTarget}>
        {item ? (
          <div key={item.id} className={styles.testView}>
            {item.render()}
          </div>
        ) : (
          <p className={styles.pickerEmpty}>Toque un ensayo para ver sus tablas y gráficas.</p>
        )}
      </div>
    </>
  )
}

// ---------------------------------------------------------------- anexo 1 (OFF-LINE)

function OfflineTab({ data }: { data: ReportData }) {
  const a = data.anexos ?? {}
  const fp = a.factor_potencia ?? {}
  const sv = a.step_voltage ?? {}
  const ir = a.resistencia_aislamiento ?? {}
  const rd = a.resistencia_devanados ?? {}
  const ind = a.inductancias ?? {}
  if (!a.factor_potencia && !a.step_voltage) {
    return (
      <Alert tone="info" title="Sin ensayos OFF-LINE">
        El informe no trae ensayos OFF-LINE para este motor.
      </Alert>
    )
  }
  const fpRows: Record<string, number | null>[] = fp.filas ?? []
  const svRows: Record<string, number | null>[] = sv.filas ?? []
  const irRows: Record<string, number | null>[] = ir.filas ?? []
  const fases = ['L1-L2', 'L2-L3', 'L3-L1']

  const items: TestItem[] = [
    {
      id: 'fp',
      zone: 'Aislamiento',
      label: 'Factor de potencia / tan δ «Tip-Up»',
      hint: '% PF por escalón de tensión, «Tip-Up», capacitancia y sus históricos',
      value: { label: 'PF @ 2 kV', path: ['resultados_offline', 'fp_2kv'], unit: '%' },
      cond: ['anexos', 'factor_potencia', 'condicion'],
      render: () => (
        <>
          <Section
            title="Anexo 1.1 · Factor de potencia / tangente delta «Tip-Up»"
            condition={['anexos', 'factor_potencia', 'condicion']}
          >
            <Env base={['anexos', 'factor_potencia', 'ambiente']} />
            <div className={styles.split}>
              <div className={styles.tableScroll}>
                <table className={styles.dataTable}>
                  <caption>
                    Configuración 3 fases – 3 terminales · GST-Ground · Doble M4000 · IEEE Std 286
                  </caption>
                  <thead>
                    <tr>
                      <th>Ensayo (kV)</th>
                      <th>mA</th>
                      <th>Watts</th>
                      <th>Cap (pF)</th>
                      <th>% PF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fpRows.map((row, i) => (
                      <tr key={i} className={row.kv === 2 ? styles.rowStrong : undefined}>
                        <td>
                          <Num path={['anexos', 'factor_potencia', 'filas', i, 'kv']} />
                        </td>
                        <td>
                          <Num path={['anexos', 'factor_potencia', 'filas', i, 'ma']} />
                        </td>
                        <td>
                          <Num path={['anexos', 'factor_potencia', 'filas', i, 'w']} />
                        </td>
                        <td>
                          <Num
                            path={['anexos', 'factor_potencia', 'filas', i, 'cap_pf']}
                            digits={1}
                          />
                        </td>
                        <td>
                          <Num path={['anexos', 'factor_potencia', 'filas', i, 'pf_pct']} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={4} scope="row">
                        Tip-Up (PF @ 4 kV − PF @ 1 kV, máx. 1 %)
                      </th>
                      <td>
                        <Num path={['anexos', 'factor_potencia', 'tip_up']} />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <ReportChart
                spec={{
                  title: 'Gráfica 1 · % PF vs. tensión aplicada',
                  kind: 'line',
                  categories: fpRows.map((r) => `${fmtNumber(r.kv, 0)} kV`),
                  series: [
                    { name: 'L1-L2-L3 vs GND', values: fpRows.map((r) => r.pf_pct ?? null) },
                  ],
                  limits: [limit(1.5, 'Límite ideal 1,5 %')],
                  yLabel: '% PF',
                  xLabel: 'Tensión aplicada',
                }}
              />
            </div>
            <Paras path={['anexos', 'factor_potencia', 'analisis']} empty="" />
          </Section>
          <Section
            title="Anexo 1.2 · Análisis de tendencias FP / tan δ «Tip-Up»"
            condition={['anexos', 'factor_potencia', 'condicion_tendencia']}
          >
            <div className={styles.charts3}>
              <ChartBlock
                spec={series('Gráfica 2 · Histórico FP % @ 2 kV', fp.historico_fp_2kv, {
                  yLabel: '% PF',
                  limits: [limit(1.5, 'Ideal 1,5 %')],
                })}
                editor={<SeriesEditor path={['anexos', 'factor_potencia', 'historico_fp_2kv']} />}
              />
              <ChartBlock
                spec={series(
                  'Gráfica 3 · «Tip-Up» % PF @ 4 kV − % PF @ 1 kV',
                  fp.historico_tip_up,
                  { yLabel: '% Tip-Up', limits: [limit(1, 'Tip-Up máx. 1 %')] },
                )}
                editor={<SeriesEditor path={['anexos', 'factor_potencia', 'historico_tip_up']} />}
              />
              <ChartBlock
                spec={series('Gráfica 4 · Capacitancia (pF) a 2 kV', fp.historico_capacitancia_pf, {
                  yLabel: 'pF',
                  digits: 1,
                })}
                editor={
                  <SeriesEditor path={['anexos', 'factor_potencia', 'historico_capacitancia_pf']} />
                }
              />
            </div>
            <Paras path={['anexos', 'factor_potencia', 'analisis_tendencia']} empty="" />
          </Section>
        </>
      ),
    },
    {
      id: 'step',
      zone: 'Aislamiento',
      label: 'Step voltage',
      hint: 'Resistencia de aislamiento y corriente de fuga por escalón de tensión',
      cond: ['anexos', 'step_voltage', 'condicion'],
      render: () => (
        <Section
          title="Anexo 1.3 · Resistencia de aislamiento a pasos de tensión (step voltage)"
          condition={['anexos', 'step_voltage', 'condicion']}
        >
          <Env base={['anexos', 'step_voltage', 'ambiente']} />
          <div className={styles.split}>
            <div className={styles.tableScroll}>
              <table className={styles.dataTable}>
                <caption>Fases L1-L2-L3 vs. tierra · IEEE Std 43</caption>
                <thead>
                  <tr>
                    <th>Minuto</th>
                    <th>Tensión (V)</th>
                    <th>Aislamiento (MΩ)</th>
                    <th>I de fuga (µA)</th>
                  </tr>
                </thead>
                <tbody>
                  {svRows.map((row, i) => (
                    <tr key={i}>
                      <td>{row.minuto}</td>
                      <td>
                        <Num
                          path={['anexos', 'step_voltage', 'filas', i, 'tension_v']}
                          digits={0}
                        />
                      </td>
                      <td>
                        <Num
                          path={['anexos', 'step_voltage', 'filas', i, 'resistencia_mohm']}
                          digits={0}
                        />
                      </td>
                      <td>
                        <Num
                          path={['anexos', 'step_voltage', 'filas', i, 'corriente_fuga_ua']}
                          digits={3}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.charts2}>
              <ReportChart
                spec={{
                  title: 'Gráfica 5 · Resistencia de aislamiento (MΩ)',
                  kind: 'line',
                  categories: svRows.map((r) => `${fmtNumber((r.tension_v ?? 0) / 1000, 0)} kV`),
                  series: [
                    {
                      name: 'L1-L2-L3 vs GND',
                      values: svRows.map((r) => r.resistencia_mohm ?? null),
                    },
                  ],
                  yLabel: 'MΩ',
                  digits: 0,
                }}
              />
              <ReportChart
                spec={{
                  title: 'Gráfica 6 · Corriente de fuga (µA)',
                  kind: 'line',
                  categories: svRows.map((r) => `${fmtNumber((r.tension_v ?? 0) / 1000, 0)} kV`),
                  series: [
                    {
                      name: 'L1-L2-L3 vs GND',
                      values: svRows.map((r) => r.corriente_fuga_ua ?? null),
                      color: '#002f6d',
                    },
                  ],
                  yLabel: 'µA',
                  digits: 3,
                }}
              />
            </div>
          </div>
          <Paras path={['anexos', 'step_voltage', 'analisis']} empty="" />
        </Section>
      ),
    },
    {
      id: 'ir',
      zone: 'Aislamiento',
      label: 'Resistencia de aislamiento e índice de polarización',
      hint: 'Lecturas de 15 s a 10 min, corregidas a 40 °C; DAR, IP y su histórico',
      value: {
        label: 'IP',
        path: ['anexos', 'resistencia_aislamiento', 'indice_polarizacion'],
      },
      cond: ['anexos', 'resistencia_aislamiento', 'condicion'],
      render: () => (
        <Section
          title="Anexo 1.4 · Resistencia de aislamiento e índice de polarización (IP)"
          condition={['anexos', 'resistencia_aislamiento', 'condicion']}
        >
          <Env base={['anexos', 'resistencia_aislamiento', 'ambiente']} />
          <KeyValues
            items={[
              ['DAR', <Num key="dar" path={['anexos', 'resistencia_aislamiento', 'dar']} />],
              [
                'Índice de polarización',
                <Num
                  key="pi"
                  path={['anexos', 'resistencia_aislamiento', 'indice_polarizacion']}
                />,
              ],
              [
                'Factor de corrección (40 °C)',
                <Num key="fc" path={['anexos', 'resistencia_aislamiento', 'factor_correccion']} />,
              ],
              [
                'Tensión de ensayo',
                <Num
                  key="v"
                  path={['anexos', 'resistencia_aislamiento', 'tension_ensayo_v']}
                  digits={0}
                  unit="V DC"
                />,
              ],
            ]}
          />
          <div className={styles.split}>
            <div className={styles.tableScroll}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Tiempo</th>
                    <th>Medido (MΩ)</th>
                    <th>Corregido a 40 °C (MΩ)</th>
                  </tr>
                </thead>
                <tbody>
                  {irRows.map((row, i) => (
                    <tr key={i}>
                      <td>
                        {(row.tiempo_s ?? 0) < 60
                          ? `${row.tiempo_s} s`
                          : `${(row.tiempo_s ?? 0) / 60} min`}
                      </td>
                      <td>
                        <Num
                          path={['anexos', 'resistencia_aislamiento', 'filas', i, 'medido_mohm']}
                          digits={1}
                        />
                      </td>
                      <td>
                        <Num
                          path={[
                            'anexos',
                            'resistencia_aislamiento',
                            'filas',
                            i,
                            'corregido_40c_mohm',
                          ]}
                          digits={1}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.charts2}>
              <ReportChart
                spec={{
                  title: 'Gráfica 7 · Resistencia de aislamiento (MΩ, 10 min)',
                  kind: 'line',
                  categories: irRows.map((r) => `${r.tiempo_s} s`),
                  series: [
                    { name: 'Medido', values: irRows.map((r) => r.medido_mohm ?? null) },
                    {
                      name: 'Corregido a 40 °C',
                      values: irRows.map((r) => r.corregido_40c_mohm ?? null),
                    },
                  ],
                  yLabel: 'MΩ',
                  digits: 0,
                  xLabel: 'Tiempo',
                }}
              />
              <ChartBlock
                spec={series(
                  'Gráfica 7.1 · Histórico del índice de polarización',
                  ir.historico_ip,
                  {
                    kind: 'line',
                    yLabel: 'IP',
                    limits: [limit(2, 'Mínimo recomendado 2,0')],
                  },
                )}
                editor={
                  <SeriesEditor path={['anexos', 'resistencia_aislamiento', 'historico_ip']} />
                }
              />
            </div>
          </div>
          <Paras path={['anexos', 'resistencia_aislamiento', 'analisis']} empty="" />
        </Section>
      ),
    },
    {
      id: 'ctg',
      zone: 'Aislamiento',
      label: 'Capacitancia a tierra (CTG)',
      hint: 'Fases L1-L2-L3 a tierra',
      value: {
        label: 'CTG',
        path: ['anexos', 'capacitancia_tierra', 'valor_nf'],
        digits: 1,
        unit: 'nF',
      },
      cond: ['anexos', 'capacitancia_tierra', 'condicion'],
      render: () => (
        <Section
          title="Anexo 1.4.1 · Capacitancia a tierra (CTG)"
          condition={['anexos', 'capacitancia_tierra', 'condicion']}
        >
          <KeyValues
            items={[
              [
                'Fases L1-L2-L3 a tierra',
                <Num
                  key="ctg"
                  path={['anexos', 'capacitancia_tierra', 'valor_nf']}
                  digits={1}
                  unit="nF"
                />,
              ],
            ]}
          />
        </Section>
      ),
    },
    {
      id: 'rd',
      zone: 'Devanados',
      label: 'Resistencia de devanados',
      hint: 'Resistencia entre fases, referida a 20 °C, su desbalance y sus históricos',
      value: {
        label: 'Desbalance',
        path: ['anexos', 'resistencia_devanados', 'desbalance_pct'],
        unit: '%',
      },
      cond: ['anexos', 'resistencia_devanados', 'condicion'],
      render: () => (
        <Section
          title="Anexo 1.5 · Resistencia de devanados (fase-fase)"
          condition={['anexos', 'resistencia_devanados', 'condicion']}
        >
          <KeyValues
            items={[
              [
                'T. devanado',
                <Num
                  key="t"
                  path={['anexos', 'resistencia_devanados', 'temperatura_devanado_c']}
                  digits={1}
                  unit="°C"
                />,
              ],
              [
                'Desbalance',
                <Num
                  key="d"
                  path={['anexos', 'resistencia_devanados', 'desbalance_pct']}
                  unit="% (máx. 3 %)"
                />,
              ],
            ]}
          />
          <div className={styles.split}>
            <div className={styles.tableScroll}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Fase</th>
                    <th>Medido (mΩ)</th>
                    <th>A 20 °C (mΩ)</th>
                  </tr>
                </thead>
                <tbody>
                  {(rd.fases ?? []).map((f: { fase: string }, i: number) => (
                    <tr key={f.fase}>
                      <th scope="row">{f.fase}</th>
                      <td>
                        <Num
                          path={['anexos', 'resistencia_devanados', 'fases', i, 'medido_mohm']}
                        />
                      </td>
                      <td>
                        <Num path={['anexos', 'resistencia_devanados', 'fases', i, 'a20c_mohm']} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.charts2}>
              <ChartBlock
                spec={grouped(
                  'Gráfica 8 · Histórico de resistencia entre fases (mΩ)',
                  rd.historico,
                  fases,
                  { yLabel: 'mΩ', digits: 1 },
                )}
                editor={
                  <SeriesEditor
                    path={['anexos', 'resistencia_devanados', 'historico']}
                    size={3}
                    valueLabels={fases}
                  />
                }
              />
              <ReportChart
                spec={series(
                  'Desbalance resistivo histórico (%)',
                  (rd.historico ?? []).map((g: GroupedPoint) => ({
                    ...g,
                    valor: g.desbalance ?? null,
                  })),
                  { kind: 'line', yLabel: '%', limits: [limit(3, 'Máx. 3 %')] },
                )}
              />
            </div>
          </div>
          <Paras path={['anexos', 'resistencia_devanados', 'analisis']} empty="" />
        </Section>
      ),
    },
    {
      id: 'ind',
      zone: 'Devanados',
      label: 'Inductancias',
      hint: 'Inductancia entre fases, su desbalance y sus históricos',
      value: {
        label: 'Desbalance',
        path: ['anexos', 'inductancias', 'desbalance_pct'],
        digits: 3,
        unit: '%',
      },
      cond: ['anexos', 'inductancias', 'condicion'],
      render: () => (
        <Section
          title="Anexo 1.6 · Inductancias (fase-fase)"
          condition={['anexos', 'inductancias', 'condicion']}
        >
          <KeyValues
            items={[
              [
                'Desbalance',
                <Num
                  key="d"
                  path={['anexos', 'inductancias', 'desbalance_pct']}
                  digits={3}
                  unit="% (máx. 7 %)"
                />,
              ],
            ]}
          />
          <div className={styles.split}>
            <div className={styles.tableScroll}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Fase</th>
                    <th>Inductancia (mH)</th>
                  </tr>
                </thead>
                <tbody>
                  {(ind.fases ?? []).map((f: { fase: string }, i: number) => (
                    <tr key={f.fase}>
                      <th scope="row">{f.fase}</th>
                      <td>
                        <Num path={['anexos', 'inductancias', 'fases', i, 'valor_mh']} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.charts2}>
              <ChartBlock
                spec={grouped(
                  'Gráfica 9 · Histórico de inductancia entre fases (mH)',
                  ind.historico,
                  fases,
                  { yLabel: 'mH' },
                )}
                editor={
                  <SeriesEditor
                    path={['anexos', 'inductancias', 'historico']}
                    size={3}
                    valueLabels={fases}
                  />
                }
              />
              <ReportChart
                spec={series(
                  'Desbalance inductivo histórico (%)',
                  (ind.historico ?? []).map((g: GroupedPoint) => ({
                    ...g,
                    valor: g.desbalance ?? null,
                  })),
                  { kind: 'line', yLabel: '%', digits: 3, limits: [limit(7, 'Máx. 7 %')] },
                )}
              />
            </div>
          </div>
          <Paras path={['anexos', 'inductancias', 'analisis']} empty="" />
        </Section>
      ),
    },
  ]

  return (
    <div className={`${styles.tabTone} ${styles.modeOff}`}>
      <TestPicker mode="off" items={items} />
    </div>
  )
}

// ---------------------------------------------------------------- anexo 2 (ON-LINE)

function OnlineTab({ data, result }: { data: ReportData; result: ReportResult }) {
  const show = useAnnexLabels()
  const a = data.anexos ?? {}
  const rotor = a.rotor ?? {}
  const exc = a.excentricidad ?? {}
  const pot = a.potencia ?? {}
  const image = (clave: string) => {
    const img = result.images.find((i) => i.clave === clave)
    return img ? <ReportImageView resultId={result.id} image={img} /> : null
  }
  if (!a.rotor && !a.potencia) {
    return (
      <Alert tone="info" title="Sin ensayos ON-LINE">
        El informe no trae ensayos ON-LINE para este motor (equipo fuera de servicio al momento de
        las pruebas).
      </Alert>
    )
  }
  const picos = ['Pico 1', 'Pico 2', 'Pico 3', 'Pico 4']
  const currentPeaks: (number | null)[] = exc.picos_db ?? []

  const items: TestItem[] = [
    {
      id: 'rotor',
      zone: 'Evaluación del rotor',
      label: 'Evaluación del rotor',
      hint: 'Espectro, amplitud Fpp Δ(dB) y su tendencia',
      value: { label: 'Fpp', path: ['anexos', 'rotor', 'fpp_db'], unit: 'dB' },
      cond: ['anexos', 'rotor', 'condicion'],
      render: () => (
        <Section
          title="Anexo 2.1 · Evaluación del rotor"
          condition={['anexos', 'rotor', 'condicion']}
        >
          <div className={styles.split}>
            <div className={styles.annexBody}>
              {image('espectro_rotor')}
              <KeyValues
                items={[
                  ['Fecha de prueba', <DateVal key="f" path={['anexos', 'rotor', 'fecha']} />],
                  ['RPM (Fpp)', <Num key="r" path={['anexos', 'rotor', 'rpm']} />],
                  [
                    '% FLA (carga)',
                    <Num key="c" path={['anexos', 'rotor', 'carga_fla_pct']} unit="%" />,
                  ],
                  ['FPP Δ(dB)', <Num key="fpp" path={['anexos', 'rotor', 'fpp_db']} unit="dB" />],
                ]}
              />
              <Paras path={['anexos', 'rotor', 'diagnostico']} empty="" />
            </div>
            <div className={styles.annexBody}>
              <ChartBlock
                spec={series(
                  annexTitle('Anexo 2.1.1 · Tendencia FPP Δ(dB)', show),
                  rotor.historico_fpp_db,
                  {
                    kind: 'line',
                    yLabel: 'dB',
                    limits: [
                      limit(-54, 'Observación −54 dB', OBSERVATION),
                      limit(-45, 'Precaución −45 dB', PRECAUTION),
                      limit(-36, 'Severo −36 dB', SEVERE),
                    ],
                    note: '> 60 dB excelente · 60–54 bueno · 54–48 moderado · 48–42 inicio de falla en barras · 42–36 barras agrietadas · < 30 severo.',
                  },
                )}
                editor={<SeriesEditor path={['anexos', 'rotor', 'historico_fpp_db']} />}
              />
              <Paras path={['anexos', 'rotor', 'analisis_tendencia']} empty="" />
            </div>
          </div>
        </Section>
      ),
    },
    {
      id: 'exc',
      zone: 'Air gap',
      label: 'Excentricidad (air gap)',
      hint: 'Picos 1 a 4 asociados a la frecuencia de excentricidad y su histórico',
      cond: ['anexos', 'excentricidad', 'condicion'],
      render: () => (
        <Section
          title="Anexo 2.2 · Análisis de excentricidad"
          condition={['anexos', 'excentricidad', 'condicion']}
        >
          <div className={styles.split}>
            <div className={styles.annexBody}>
              {image('espectro_excentricidad')}
              <KeyValues
                items={[
                  ['Fecha', <DateVal key="f" path={['anexos', 'excentricidad', 'fecha']} />],
                  ...picos.map(
                    (p, i) =>
                      [
                        p,
                        <Num key={p} path={['anexos', 'excentricidad', 'picos_db', i]} unit="dB" />,
                      ] as [string, ReactNode],
                  ),
                  ['RPM', <Num key="r" path={['anexos', 'excentricidad', 'rpm']} />],
                  [
                    'FExc',
                    <Num key="fe" path={['anexos', 'excentricidad', 'fexc_hz']} unit="Hz" />,
                  ],
                ]}
              />
              <Paras path={['anexos', 'excentricidad', 'diagnostico']} empty="" />
            </div>
            <div className={styles.annexBody}>
              <ReportChart
                spec={{
                  title: 'Picos actuales asociados a la frecuencia de excentricidad',
                  kind: 'bar',
                  categories: picos,
                  series: [
                    {
                      name: 'Amplitud (dB)',
                      values: picos.map((_, i) => currentPeaks[i] ?? null),
                    },
                  ],
                  limits: [
                    limit(15, 'Precaución 15 dB', PRECAUTION),
                    limit(20, 'Severo 20 dB', SEVERE),
                  ],
                  yLabel: 'dB',
                }}
              />
              <ChartBlock
                spec={grouped(
                  annexTitle('Anexo 2.2.1 · Histórico de picos 1-2-3-4 (dB)', show),
                  exc.historico_picos_db,
                  picos,
                  {
                    yLabel: 'dB',
                    limits: [
                      limit(15, 'Precaución 15 dB', PRECAUTION),
                      limit(20, 'Severo 20 dB', SEVERE),
                    ],
                  },
                )}
                editor={
                  <SeriesEditor
                    path={['anexos', 'excentricidad', 'historico_picos_db']}
                    size={4}
                    valueLabels={picos}
                  />
                }
              />
              <Paras path={['anexos', 'excentricidad', 'analisis_tendencia']} empty="" />
            </div>
          </div>
        </Section>
      ),
    },
    {
      id: 'demod',
      zone: 'Velocidad del motor',
      label: 'Demodulación de corriente',
      hint: 'Velocidad calculada por Fpp y carga del motor',
      value: { label: 'RPM', path: ['anexos', 'demodulacion', 'rpm'] },
      cond: ['anexos', 'demodulacion', 'condicion'],
      render: () => (
        <Section
          title="Anexo 2.3 · Demodulación de corriente (velocidad por Fpp)"
          condition={['anexos', 'demodulacion', 'condicion']}
        >
          <div className={styles.split}>
            {image('espectro_demodulacion')}
            <div className={styles.annexBody}>
              <KeyValues
                items={[
                  ['RPM calculada', <Num key="r" path={['anexos', 'demodulacion', 'rpm']} />],
                  [
                    '% Carga (FLA)',
                    <Num key="c" path={['anexos', 'demodulacion', 'carga_fla_pct']} unit="%" />,
                  ],
                ]}
              />
              <Paras path={['anexos', 'demodulacion', 'diagnostico']} empty="" />
            </div>
          </div>
        </Section>
      ),
    },
    {
      id: 'circuito',
      zone: 'Circuito de potencia',
      label: 'Circuito de potencia',
      hint: 'Desbalance de tensión y de corriente, con sus históricos',
      value: {
        label: 'Desbalance de tensión',
        path: ['anexos', 'potencia', 'desbalance_tension_pct'],
        unit: '%',
      },
      cond: ['anexos', 'potencia', 'condicion_circuito'],
      render: () => (
        <Section
          title="Anexo 2.4.1 · Circuito de potencia"
          condition={['anexos', 'potencia', 'condicion_circuito']}
        >
          <div className={styles.charts3}>
            {image('tabla_potencia')}
            {image('fasores')}
          </div>
          <KeyValues
            items={[
              [
                '% Desbalance de tensión',
                <Num key="v" path={['anexos', 'potencia', 'desbalance_tension_pct']} unit="%" />,
              ],
              [
                '% Desbalance de corriente',
                <Num key="i" path={['anexos', 'potencia', 'desbalance_corriente_pct']} unit="%" />,
              ],
            ]}
          />
          <div className={styles.modes}>
            <ChartBlock
              spec={series('% Desbalance de tensión (histórico)', pot.historico_tension, {
                kind: 'line',
                yLabel: '%',
                limits: [limit(3, 'Precaución 3 %', PRECAUTION), limit(5, 'Severo 5 %', SEVERE)],
              })}
              editor={<SeriesEditor path={['anexos', 'potencia', 'historico_tension']} />}
            />
            <ChartBlock
              spec={series('% Desbalance de corriente (histórico)', pot.historico_corriente, {
                kind: 'line',
                yLabel: '%',
                limits: [limit(6, 'Precaución 6 %', PRECAUTION), limit(10, 'Severo 10 %', SEVERE)],
              })}
              editor={<SeriesEditor path={['anexos', 'potencia', 'historico_corriente']} />}
            />
          </div>
        </Section>
      ),
    },
    {
      id: 'estator',
      zone: 'Estator',
      label: 'Impedancia (estator)',
      hint: 'Desbalance de impedancia y su histórico',
      value: {
        label: 'Desbalance',
        path: ['anexos', 'potencia', 'desbalance_impedancia_pct'],
        unit: '%',
      },
      cond: ['anexos', 'potencia', 'condicion_estator'],
      render: () => (
        <Section
          title="Anexo 2.4.2 · Impedancia (estator)"
          condition={['anexos', 'potencia', 'condicion_estator']}
        >
          <div className={styles.split}>
            <KeyValues
              items={[
                [
                  '% Desbalance de impedancia',
                  <Num
                    key="z"
                    path={['anexos', 'potencia', 'desbalance_impedancia_pct']}
                    unit="%"
                  />,
                ],
              ]}
            />
            <ChartBlock
              spec={series('% Desbalance de impedancia (histórico)', pot.historico_impedancia, {
                kind: 'line',
                yLabel: '%',
                limits: [limit(7, 'Precaución 7 %', PRECAUTION), limit(10, 'Severo 10 %', SEVERE)],
              })}
              editor={<SeriesEditor path={['anexos', 'potencia', 'historico_impedancia']} />}
            />
          </div>
        </Section>
      ),
    },
    {
      id: 'calidad',
      zone: 'Calidad de potencia',
      label: 'Calidad de potencia',
      hint: 'THD de tensión y de corriente, cos φ y HVF',
      value: {
        label: 'THD de tensión',
        path: ['anexos', 'potencia', 'thd_tension_pct'],
        unit: '%',
      },
      cond: ['anexos', 'potencia', 'condicion_calidad'],
      render: () => (
        <Section
          title="Anexo 2.4.3 · Calidad de potencia"
          condition={['anexos', 'potencia', 'condicion_calidad']}
        >
          <div className={styles.split}>
            <div className={styles.annexBody}>
              {image('forma_onda')}
              <KeyValues
                items={[
                  [
                    'THD de tensión',
                    <Num key="tv" path={['anexos', 'potencia', 'thd_tension_pct']} unit="%" />,
                  ],
                  [
                    'THD de corriente',
                    <Num key="ti" path={['anexos', 'potencia', 'thd_corriente_pct']} unit="%" />,
                  ],
                  ['Cos φ', <Num key="c" path={['anexos', 'potencia', 'cos_phi']} />],
                  ['HVF', <Num key="h" path={['anexos', 'potencia', 'hvf_pct']} unit="%" />],
                ]}
              />
            </div>
            <ReportChart
              spec={{
                title: 'Contenido armónico actual',
                kind: 'bar',
                categories: ['THD tensión', 'THD corriente'],
                series: [
                  {
                    name: '%',
                    values: [pot.thd_tension_pct ?? null, pot.thd_corriente_pct ?? null],
                  },
                ],
                limits: [limit(5, 'Nocivo ≈ 5 %', SEVERE)],
                yLabel: '%',
              }}
            />
          </div>
        </Section>
      ),
    },
  ]

  return (
    <div className={`${styles.tabTone} ${styles.modeOn}`}>
      <TestPicker mode="on" items={items} />
    </div>
  )
}

// ---------------------------------------------------------------- vista principal

function LockIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d={open ? 'M8 11V7a4 4 0 0 1 7.5-2' : 'M8 11V7a4 4 0 0 1 8 0v4'} />
    </svg>
  )
}

type Tab = 'resumen' | 'offline' | 'online'

function EditHistory({ resultId, version }: { resultId: string; version: number }) {
  const [items, setItems] = useState<ReportEdit[] | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    electricalReportsApi
      .edits(resultId, controller.signal)
      .then((list) => setItems(list.items))
      .catch(() => setItems([]))
    return () => controller.abort()
  }, [resultId, version])
  if (!items?.length) return <p className={styles.muted}>Sin correcciones registradas.</p>
  return (
    <div className={styles.tableScroll}>
      <table className={styles.dataTable}>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Campo</th>
            <th>Antes</th>
            <th>Después</th>
            <th>Motivo</th>
          </tr>
        </thead>
        <tbody>
          {items.slice(0, 200).map((e) => (
            <tr key={e.id}>
              <td>{new Date(e.created_at).toLocaleString('es-CO')}</td>
              <td>
                <code>{e.path}</code>
              </td>
              <td>{JSON.stringify(e.before)?.slice(0, 80) ?? '—'}</td>
              <td>{JSON.stringify(e.after)?.slice(0, 80) ?? '—'}</td>
              <td>{e.reason ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Informe de pruebas eléctricas de un motor con el diseño de la aplicación. */
export function ReportView({ resultId }: { resultId: string }) {
  const [result, setResult] = useState<ReportResult | null>(null)
  const [draft, setDraft] = useState<ReportData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [reason, setReason] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('resumen')
  const showAnnex = useAnnexLabels()
  const [showHistory, setShowHistory] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setResult(null)
    setError(null)
    electricalReportsApi
      .getResult(resultId, controller.signal)
      .then((r) => {
        setResult(r)
        setDraft(r.data)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(getErrorMessage(err))
      })
    return () => controller.abort()
  }, [resultId])

  const dirty = useMemo(
    () => !!result && !!draft && JSON.stringify(result.data) !== JSON.stringify(draft),
    [result, draft],
  )

  const set = useCallback((path: Path, value: unknown) => {
    setDraft((current) => (current ? setIn(current, path, value) : current))
  }, [])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (error)
    return (
      <Alert tone="error" title="No fue posible cargar el informe">
        {error}
      </Alert>
    )
  if (!result || !draft) return <LoadingState label="Cargando informe…" />

  const toggleLock = () => {
    if (
      editing &&
      dirty &&
      !window.confirm('Hay cambios sin guardar. ¿Descartarlos y cerrar el candado?')
    )
      return
    if (editing) setDraft(result.data)
    setEditing(!editing)
    setNotice(null)
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const updated = await electricalReportsApi.updateResult(
        result.id,
        draft,
        result.row_version,
        reason,
      )
      setResult(updated)
      setDraft(updated.data)
      setEditing(false)
      setReason('')
      setNotice('Cambios guardados. Quedan registrados en el historial de correcciones.')
    } catch (err) {
      setNotice(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const restore = async () => {
    if (
      !window.confirm(
        '¿Volver a los datos tal como venían en el informe? Las correcciones quedan en el historial.',
      )
    )
      return
    try {
      const updated = await electricalReportsApi.restoreResult(result.id)
      setResult(updated)
      setDraft(updated.data)
      setEditing(false)
      setNotice('Se restauraron los datos originales del informe.')
    } catch (err) {
      setNotice(getErrorMessage(err))
    }
  }

  const data = draft
  const pages = result.pages
  return (
    <EditContext.Provider value={{ data, editing, set }}>
      <article className={`${styles.report} ${editing ? styles.reportEditing : ''}`}>
        <header className={styles.reportHeader}>
          <div>
            <p className={styles.eyebrow}>
              {data.seccion ? `${data.seccion}. ` : ''}Resultados · Informe de pruebas eléctricas
            </p>
            <h2 className={styles.reportTitle}>{result.report_name}</h2>
            <dl className={styles.infoGrid}>
              <div>
                <dt>Cliente</dt>
                <dd>GECELCA S.A. E.S.P.</dd>
              </div>
              <div>
                <dt>Lugar</dt>
                <dd>Central Térmica Termoguajira</dd>
              </div>
              <div>
                <dt>Proceso</dt>
                <dd>
                  <Txt path={['proceso']} />
                </dd>
              </div>
              <div>
                <dt>Fecha OFF-LINE</dt>
                <dd>
                  <DateVal path={['fecha_offline']} />
                </dd>
              </div>
              <div>
                <dt>Fecha ON-LINE</dt>
                <dd>
                  <DateVal path={['fecha_online']} />
                </dd>
              </div>
              <div>
                <dt>Nivel de tensión</dt>
                <dd>
                  <Num path={['nivel_tension_v']} digits={0} unit="V" />
                </dd>
              </div>
              <div>
                <dt>Informe</dt>
                <dd>
                  <strong>
                    {result.report_label ?? result.report_title ?? result.report_filename}
                  </strong>
                  {result.report_title ? ` · ${result.report_title}` : ''} · emitido{' '}
                  {fmtDate(result.report_date)}
                </dd>
              </div>
              <div>
                <dt>Páginas del PDF</dt>
                <dd>
                  {pages.length ? (
                    <a
                      href={electricalReportsApi.fileUrl(result.report_id, pages[0])}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {pages[0]}–{pages[pages.length - 1]} (abrir original)
                    </a>
                  ) : (
                    'Sin páginas propias'
                  )}
                </dd>
              </div>
            </dl>
          </div>
          <div className={styles.headerSide}>
            <span className={styles.globalLabel}>Condición global</span>
            <CondPill value={data.condicion_global} />
            {result.edited ? <span className={styles.editedBadge}>Datos corregidos</span> : null}
          </div>
        </header>

        <div className={styles.toolbar} role="toolbar" aria-label="Edición de datos">
          <button
            type="button"
            className={`${styles.lock} ${editing ? styles.lockOpen : ''}`}
            onClick={toggleLock}
            aria-pressed={editing}
            title={
              editing ? 'Cerrar el candado' : 'Abrir el candado para corregir o comparar datos'
            }
          >
            <LockIcon open={editing} />
            {editing ? 'Edición abierta' : 'Datos bloqueados'}
          </button>
          {editing ? (
            <>
              <input
                className={styles.reasonInput}
                placeholder="Motivo de la corrección (opcional)"
                value={reason}
                maxLength={300}
                onChange={(event) => setReason(event.target.value)}
              />
              <Button onClick={save} disabled={!dirty || saving}>
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </Button>
              <Button variant="secondary" onClick={() => setDraft(result.data)} disabled={!dirty}>
                Deshacer cambios
              </Button>
            </>
          ) : null}
          {result.edited ? (
            <Button variant="ghost" onClick={restore}>
              Restaurar datos del informe
            </Button>
          ) : null}
          <Button variant="ghost" onClick={() => setShowHistory(!showHistory)}>
            {showHistory ? 'Ocultar correcciones' : 'Ver correcciones'}
          </Button>
        </div>
        {editing ? (
          <p className={styles.editHint}>
            Con el candado abierto, cada valor, condición, texto y punto de las gráficas se puede
            modificar. Las gráficas se redibujan al instante. Nada se guarda hasta pulsar «Guardar
            cambios»; el informe original no se altera.
          </p>
        ) : null}
        {notice ? (
          <Alert tone="info" title="Edición">
            {notice}
          </Alert>
        ) : null}
        {showHistory ? <EditHistory resultId={result.id} version={result.row_version} /> : null}
        <Discrepancies items={data.discrepancias as Discrepancy[] | undefined} />

        <div className="section-divider">
          <nav className={styles.tabs} aria-label="Vistas del informe">
            {(
              [
                ['resumen', 'Resumen y condición'],
                ['offline', 'Ensayos OFF-LINE (Anexo 1)'],
                ['online', 'Ensayos ON-LINE (Anexo 2)'],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={tab === key ? styles.tabActive : styles.tab}
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => setTab(key)}
              >
                {annexTitle(label, showAnnex)}
              </button>
            ))}
          </nav>
        </div>
        {tab === 'resumen' ? <SummaryTab data={data} /> : null}
        {tab === 'offline' ? <OfflineTab data={data} /> : null}
        {tab === 'online' ? <OnlineTab data={data} result={result} /> : null}
      </article>
    </EditContext.Provider>
  )
}
