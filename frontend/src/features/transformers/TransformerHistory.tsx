import { useContext, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { Alert } from '../../components/ui/Alert'
import { getErrorMessage } from '../../services/api'
import { ThemeContext } from '../theme/theme-context'
import { transformersApi } from './api'
import { bookLevel, boundLevel, criterionFor } from './bookLevel'
import { CommentsSection } from './Comments'
import { CriteriaLayout, CriteriaPanel, CriteriaTable, type CriteriaKind } from './Criteria'
import { boundNumber, fmtDay, fmtValue, paramColor, unitLabel, valueOf, yearOf } from './format'
import styles from './Transformers.module.css'
import { TrendChart, type ChartPoint, type ChartSeries } from './TrendChart'
import type {
  CriteriaItem,
  ParameterGroup,
  Sample,
  TransformerDetail,
  TransformerParameter,
} from './types'

type SectionId = ParameterGroup | 'tabla' | 'info'

const CRITERIA_KEY = 'gemelo.transformadores.criterios'

type CriteriaFactory = (kinds: CriteriaKind[], highlight?: string, closable?: boolean) => ReactNode

/** Preferencia guardada: tabla de criterios a la vista (desmarcada por omisión). */
function useCriteriaVisible(): [boolean, (value: boolean) => void] {
  const [visible, setVisible] = useState(() => {
    try {
      return window.localStorage.getItem(CRITERIA_KEY) === '1'
    } catch {
      return false
    }
  })
  const update = (value: boolean) => {
    setVisible(value)
    try {
      window.localStorage.setItem(CRITERIA_KEY, value ? '1' : '0')
    } catch {
      // Sin almacenamiento local: la preferencia dura hasta recargar.
    }
  }
  return [visible, update]
}

/** Tema efectivo (claro u oscuro) para elegir el tono de cada variable. */
function useResolvedTheme(): 'light' | 'dark' {
  return useContext(ThemeContext)?.resolvedTheme ?? 'light'
}

/** Variable CSS con el color de la variable, para tarjetas y franjas. */
const accent = (color: string) => ({ '--param-color': color }) as CSSProperties

const SECTIONS: { id: SectionId; label: string; hint: string }[] = [
  { id: 'fisicoquimico', label: 'Análisis del aceite', hint: 'Rigidez, agua, acidez y otros' },
  { id: 'gases', label: 'Gases disueltos', hint: 'Hidrógeno, metano, acetileno…' },
  { id: 'rogers', label: 'Relaciones de Rogers', hint: 'Cocientes entre gases' },
  { id: 'dornenburg', label: 'Relaciones de Dornenburg', hint: 'Cocientes entre gases' },
  { id: 'furanos', label: 'Análisis de furanos', hint: 'Furfural y vida del papel (DP)' },
  { id: 'tabla', label: 'Tabla por año', hint: 'Todos los datos, año por año' },
  { id: 'info', label: 'Placa, criterios y notas', hint: 'Datos del equipo y del libro' },
]

/**
 * Historial del transformador (ADR-027), en tres pasos numerados pensados para
 * usuarios que no manejan computadores a diario: 1) periodo «desde–hasta»
 * (abre con todo el historial),
 * 2) qué consultar, 3) qué dato. Botones grandes y textos explícitos.
 * Debajo del paso 2 no se muestra nada hasta elegir qué consultar, y la gráfica
 * no aparece hasta elegir el dato (pedido del usuario del 2026-12-25).
 */
export function TransformerHistory({
  detail,
  samples,
  onChanged,
}: {
  detail: TransformerDetail
  samples: Sample[]
  onChanged: () => void
}) {
  const bounds = useMemo(() => {
    const ys = samples.map((s) => Number(yearOf(s)))
    return { first: Math.min(...ys), last: Math.max(...ys) }
  }, [samples])
  const [range, setRange] = useState<[number, number]>([bounds.first, bounds.last])
  const [section, setSection] = useState<SectionId | null>(null)
  const next = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [showCriteria, setShowCriteria] = useCriteriaVisible()

  const [from, to] = range
  const filtered = samples.filter((s) => {
    const y = Number(yearOf(s))
    return y >= from && y <= to
  })
  const allYears = Array.from(
    { length: bounds.last - bounds.first + 1 },
    (_, i) => bounds.first + i,
  )

  function choose(which: 0 | 1, year: number) {
    const next: [number, number] = which === 0 ? [year, to] : [from, year]
    // Si «desde» queda después de «hasta», se intercambian.
    setRange(next[0] <= next[1] ? next : [next[1], next[0]])
  }

  async function remove(sample: Sample) {
    if (!window.confirm(`¿Eliminar la prueba digitada del ${fmtDay(sample.sample_date)}?`)) return
    setError(null)
    try {
      await transformersApi.deleteSample(sample.id)
      onChanged()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  function chooseSection(id: SectionId) {
    setSection(id)
    // Lleva a la vista lo que sigue: el usuario no tiene que buscarlo.
    window.requestAnimationFrame(() =>
      next.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
    )
  }

  const groupParams = (group: ParameterGroup) => detail.parameters.filter((p) => p.group === group)

  /**
   * Ventana de criterios. `closable` le pone el botón «Ocultar»/«Mostrar»: oculta, se queda
   * solo el título con «Mostrar», en el mismo lugar (pedido del usuario del 2026-12-26; antes
   * había además una casilla bajo el paso 2). Dentro de la pantalla completa (sin `closable`)
   * se muestra solo si la ventana está abierta, y allí se oculta aparte.
   */
  const criteriaPanel: CriteriaFactory = (kinds, highlight, closable = false) => {
    if (!detail.criteria.length || (!closable && !showCriteria)) return null
    return (
      <CriteriaPanel
        detail={detail}
        kinds={kinds}
        highlight={highlight}
        collapsed={closable && !showCriteria}
        onToggle={closable ? () => setShowCriteria(!showCriteria) : undefined}
      />
    )
  }

  return (
    <div className={styles.history}>
      <section className={styles.step} aria-labelledby="tx-step-1">
        <h2 id="tx-step-1" className={styles.stepTitle}>
          <span className={styles.stepNumber} aria-hidden="true">
            1
          </span>
          ¿Qué años quiere ver?
        </h2>
        <div className={styles.rangeRow}>
          <label className={styles.rangeField}>
            Desde el año
            <select value={from} onChange={(e) => choose(0, Number(e.target.value))}>
              {allYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.rangeField}>
            hasta el año
            <select value={to} onChange={(e) => choose(1, Number(e.target.value))}>
              {allYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={styles.smallButton}
            disabled={from === bounds.first && to === bounds.last}
            onClick={() => setRange([bounds.first, bounds.last])}
          >
            Ver todo el historial
          </button>
          <p className={styles.rangeSummary} role="status">
            {filtered.length ? (
              <>
                Se muestran <strong>{filtered.length}</strong>{' '}
                {filtered.length === 1 ? 'muestra' : 'muestras'}, del{' '}
                <strong>{fmtDay(filtered[0].sample_date)}</strong> al{' '}
                <strong>{fmtDay(filtered[filtered.length - 1].sample_date)}</strong>.
              </>
            ) : (
              <>
                No hay muestras entre {from} y {to}. Elija otros años.
              </>
            )}
          </p>
        </div>
      </section>

      {error ? (
        <Alert tone="error" title="No se pudo completar la acción">
          {error}
        </Alert>
      ) : null}

      <section className={styles.step} aria-labelledby="tx-step-2">
        <h2 id="tx-step-2" className={styles.stepTitle}>
          <span className={styles.stepNumber} aria-hidden="true">
            2
          </span>
          ¿Qué quiere consultar?
        </h2>
        <div className={styles.sections} role="group" aria-label="Qué consultar">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={styles.bigChoice}
              aria-pressed={section === s.id}
              onClick={() => chooseSection(s.id)}
            >
              {s.label}
              <span className={styles.bigChoiceHint}>{s.hint}</span>
            </button>
          ))}
        </div>
      </section>

      {section === null ? null : (
        <div ref={next} className={`${styles.scrollTarget} ${styles.stepFlow}`}>
          {section === 'fisicoquimico' || section === 'gases' ? (
            <ParameterPicker
              key={section}
              params={groupParams(section).filter((p) => p.input)}
              samples={filtered}
              transformerId={detail.id}
              onDelete={remove}
              criteria={criteriaPanel}
              criteriaItems={detail.criteria}
            />
          ) : section === 'rogers' || section === 'dornenburg' ? (
            <CriteriaLayout panel={criteriaPanel(['gases'], undefined, true)}>
              <ParameterView
                key={section}
                name={section === 'rogers' ? 'Relaciones de Rogers' : 'Relaciones de Dornenburg'}
                params={groupParams(section)}
                samples={filtered}
                transformerId={detail.id}
                onDelete={remove}
                ratios
                chartAside={criteriaPanel(['gases'])}
              />
            </CriteriaLayout>
          ) : section === 'furanos' ? (
            <>
              <FuranNote />
              <ParameterPicker
                key={section}
                params={groupParams(section)}
                samples={filtered}
                transformerId={detail.id}
                onDelete={remove}
                criteria={() => null}
                criteriaItems={[]}
              />
            </>
          ) : section === 'tabla' ? (
            <CriteriaLayout panel={criteriaPanel(['aceite', 'gases'], undefined, true)}>
              <SummaryTab detail={detail} samples={filtered} onDelete={remove} />
            </CriteriaLayout>
          ) : (
            <>
              <CriteriaTab detail={detail} />
              <NotesTab detail={detail} />
            </>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Explicación del análisis de furanos (decisión del usuario del 2026-12-27, ADR-027 §11):
 * qué se mide, cómo se estima el DP y cuándo no vale. Sin colores de condición: no hay
 * criterio aprobado (regla 43).
 */
function FuranNote() {
  return (
    <section className={styles.furanNote} aria-label="Sobre el análisis de furanos">
      <h2 className={styles.furanNoteTitle}>¿Qué muestra el análisis de furanos?</h2>
      <p>
        Los furanos se forman cuando envejece el <strong>papel aislante</strong> del transformador y
        pasan al aceite. El laboratorio los mide por cromatografía líquida (IEC 61198:1993 o ASTM
        D5837-15). Se digitan con «Añadir prueba», en ppb (µg/kg).
      </p>
      <p>
        Con el 2-furfural (2-FAL) la aplicación <strong>estima</strong> el grado de polimerización
        (DP) del papel con la ecuación de Chendong: DP = (1,51 − log₁₀ 2-FAL en mg/kg) / 0,0035. Un
        DP más bajo indica un papel más envejecido.
      </p>
      <p className={styles.muted}>
        Es una estimación, no un diagnóstico: no hay criterio aprobado y no se colorea. Vale para
        papel kraft común (no para papel mejorado térmicamente) y deja de valer si el aceite se
        cambió o se regeneró, porque eso retira los furanos. Fuente de la ecuación: Energies 2025,
        18(22), 5990.
      </p>
    </section>
  )
}

/** Paso 3 para el aceite, los gases y los furanos: una tarjeta por dato con su último valor. */
function ParameterPicker({
  params,
  samples,
  transformerId,
  onDelete,
  criteria,
  criteriaItems,
}: {
  params: TransformerParameter[]
  samples: Sample[]
  transformerId: string
  onDelete: (sample: Sample) => void
  /** Ventana de criterios para el dato elegido (`null` si están ocultos). */
  criteria: CriteriaFactory
  /** Criterios del libro: colorean el nivel de los últimos datos. */
  criteriaItems: CriteriaItem[]
}) {
  const theme = useResolvedTheme()
  // Ningún dato elegido al abrir: la gráfica aparece al tocar una tarjeta.
  const [picked, setPicked] = useState('')
  const view = useRef<HTMLDivElement>(null)

  function pick(key: string) {
    setPicked(key)
    // Lleva la gráfica a la vista: el usuario no tiene que buscarla.
    window.requestAnimationFrame(() =>
      view.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
    )
  }
  const param = params.find((p) => p.key === picked)
  if (!params.length) return null
  const kinds: CriteriaKind[] = [params[0].group === 'gases' ? 'gases' : 'aceite']
  return (
    <>
      <section className={styles.step} aria-labelledby="tx-step-3">
        <h2 id="tx-step-3" className={styles.stepTitle}>
          <span className={styles.stepNumber} aria-hidden="true">
            3
          </span>
          Elija el dato que quiere graficar
        </h2>
        <div className={styles.paramGrid} role="group" aria-label="Datos">
          {params.map((p) => {
            const withValue = samples.filter((s) => valueOf(s, p.key))
            const last = withValue[withValue.length - 1]
            return (
              <button
                key={p.key}
                type="button"
                className={styles.paramCard}
                style={accent(paramColor(p.key, theme))}
                aria-pressed={p.key === param?.key}
                onClick={() => pick(p.key)}
                title={`${withValue.length} ${withValue.length === 1 ? 'muestra' : 'muestras'} en los años elegidos`}
              >
                <span className={styles.paramName}>{p.label}</span>
                {last ? (
                  <span className={styles.paramValue}>
                    {fmtValue(valueOf(last, p.key))}
                    {p.unit ? <small> {p.unit}</small> : null}
                  </span>
                ) : null}
                <span className={styles.paramMeta}>
                  {last ? `Última muestra: ${fmtDay(last.sample_date)}` : 'Sin datos en estos años'}
                </span>
              </button>
            )
          })}
        </div>
      </section>
      <div ref={view} className={styles.scrollTarget}>
        {param ? (
          <CriteriaLayout panel={criteria(kinds, param.key, true)}>
            <ParameterView
              key={param.key}
              name={param.label}
              params={[param]}
              samples={samples}
              transformerId={transformerId}
              onDelete={onDelete}
              chartAside={criteria(kinds, param.key)}
              criteriaItems={criteriaItems}
            />
          </CriteriaLayout>
        ) : null}
      </div>
    </>
  )
}

function SourceBadge({ sample }: { sample: Sample }) {
  return sample.source === 'manual' ? (
    <span
      className={`${styles.badge} ${styles.badgeManual}`}
      title={`Digitada por ${sample.created_by}`}
    >
      Digitada
    </span>
  ) : (
    <span className={styles.badge} title="Importada de la hoja de vida en Excel">
      Excel
    </span>
  )
}

/** Gráfica grande y, debajo, la tabla (se despliega con un clic) y los comentarios. */
function ParameterView({
  name,
  params,
  samples,
  transformerId,
  onDelete,
  ratios = false,
  chartAside,
  criteriaItems,
}: {
  /** Criterios que acompañan a la gráfica en pantalla completa. */
  chartAside?: ReactNode
  /** Criterios del libro: con ellos se colorea el nivel de los últimos datos. */
  criteriaItems?: CriteriaItem[]
  name: string
  params: TransformerParameter[]
  samples: Sample[]
  transformerId: string
  onDelete: (sample: Sample) => void
  ratios?: boolean
}) {
  const numeric = params.filter((p) => p.kind === 'number')
  const rows = samples.filter((s) => params.some((p) => valueOf(s, p.key)))
  const theme = useResolvedTheme()
  const series: ChartSeries[] = numeric.map((param, index) => ({
    key: param.key,
    label: param.label,
    color: paramColor(param.key, theme, index),
    points: rows.flatMap((sample) => {
      const v = valueOf(sample, param.key)
      if (!v) return []
      const bound = v.value === null ? boundNumber(v.text) : null
      const y = v.value ?? bound
      if (y === null) return []
      return [
        {
          date: sample.sample_date,
          y,
          bound: bound !== null ? (v.text ?? undefined) : undefined,
          note: [v.note, sample.comment].filter(Boolean).join(' · ') || null,
          source: v.source_ref,
        },
      ]
    }),
  }))
  const unit = numeric.length === 1 ? numeric[0].unit : null
  const levelOf = criteriaItems
    ? (key: string, point: ChartPoint) => {
        const criterion = criterionFor(key, criteriaItems)
        return point.bound ? boundLevel(criterion, point.bound) : bookLevel(criterion, point.y)
      }
    : undefined

  return (
    <div className={styles.tabBody}>
      {ratios ? (
        // Relaciones: una gráfica por cociente, una debajo de otra, cada una con su escala.
        <div className={styles.chartStack}>
          {series.map((s) => (
            <div key={s.key} className={styles.chartCard} style={accent(s.color)}>
              <TrendChart
                title={`${name.replace('Relaciones', 'Relación')} · ${s.label}`}
                unit={null}
                series={[s]}
                height={320}
                yLabel={`Relación ${s.label}`}
                fullscreenAside={chartAside}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.chartCard} style={accent(series[0]?.color ?? 'transparent')}>
          <TrendChart
            title={numeric.length === 1 ? unitLabel(numeric[0]) : name}
            unit={unit}
            series={series}
            yLabel={numeric.length === 1 ? unitLabel(numeric[0]) : (unit ?? undefined)}
            fullscreenAside={chartAside}
            levelOf={levelOf}
          />
        </div>
      )}
      {ratios ? (
        <p className={styles.muted}>
          La aplicación no calcula diagnósticos: la columna «Diagnóstico» de la tabla es la que trae
          la hoja de vida en Excel.
        </p>
      ) : null}
      <details className={styles.section}>
        <summary>Ver la tabla de datos ({rows.length})</summary>
        {rows.length === 0 ? (
          <p className={styles.muted}>Sin datos en los años elegidos.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Fecha de muestra</th>
                  {params.map((p) => (
                    <th key={p.key} scope="col">
                      {unitLabel(p)}
                    </th>
                  ))}
                  <th scope="col">Origen</th>
                  <th scope="col">Notas</th>
                  <th scope="col">
                    <span className="visually-hidden">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((sample) => (
                  <tr key={sample.id}>
                    <th scope="row">{fmtDay(sample.sample_date)}</th>
                    {params.map((p) => {
                      const v = valueOf(sample, p.key)
                      return (
                        <td
                          key={p.key}
                          className={p.kind === 'number' ? styles.num : undefined}
                          title={v?.source_ref ?? undefined}
                        >
                          {fmtValue(v)}
                          {v?.note ? (
                            <span
                              className={styles.noteMark}
                              title={v.note}
                              aria-label="Tiene nota"
                            >
                              ●
                            </span>
                          ) : null}
                        </td>
                      )
                    })}
                    <td>
                      <SourceBadge sample={sample} />
                    </td>
                    <td className={styles.noteCell}>
                      <SampleComment sample={sample} />
                    </td>
                    <td>
                      {sample.source === 'manual' ? (
                        <button
                          type="button"
                          className={styles.linkDanger}
                          onClick={() => onDelete(sample)}
                        >
                          Eliminar
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
      {params[0] ? <CommentsSection transformerId={transformerId} topic={params[0].tab} /> : null}
    </div>
  )
}

const GROUP_LABEL: Record<ParameterGroup, string> = {
  fisicoquimico: 'Análisis del aceite',
  gases: 'Gases disueltos',
  rogers: 'Rogers',
  dornenburg: 'Dornenburg',
  furanos: 'Furanos',
}
const GROUPS: ParameterGroup[] = ['fisicoquimico', 'gases', 'rogers', 'dornenburg', 'furanos']
type Origin = 'todas' | 'excel' | 'manual'

/** Minúsculas y sin tildes, para buscar sin importar cómo se escriba. */
const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Valor para ordenar: número, o el texto si la celda es texto (diagnóstico). */
function sortValue(sample: Sample, key: string): number | string | null {
  if (key === 'date') return sample.sample_date
  const v = valueOf(sample, key)
  if (!v) return null
  if (v.value !== null) return v.value
  const bound = boundNumber(v.text)
  return bound ?? v.text
}

/**
 * Tabla por año: una sola tabla con todas las muestras del periodo, una fila por
 * muestra y una columna por dato. El año queda marcado en su columna y con
 * franjas alternas; un clic en el encabezado ordena y los filtros reducen lo
 * que se ve (grupos de datos, origen y texto).
 */
function SummaryTab({
  detail,
  samples,
  onDelete,
}: {
  detail: TransformerDetail
  samples: Sample[]
  onDelete: (sample: Sample) => void
}) {
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({
    key: 'date',
    dir: 'desc',
  })
  const [groups, setGroups] = useState<Set<ParameterGroup>>(new Set(GROUPS))
  const [origin, setOrigin] = useState<Origin>('todas')
  const [query, setQuery] = useState('')

  const columns = detail.parameters.filter((p) => groups.has(p.group))
  const needle = normalize(query.trim())
  const rows = samples
    .filter((s) => origin === 'todas' || s.source === origin)
    .filter(
      (s) =>
        !needle ||
        normalize(
          [s.sample_date, fmtDay(s.sample_date), s.laboratory, s.report_ref, s.comment]
            .filter(Boolean)
            .join(' '),
        ).includes(needle),
    )
    .sort((a, b) => {
      const va = sortValue(a, sort.key)
      const vb = sortValue(b, sort.key)
      // Las celdas vacías siempre al final, en cualquier sentido.
      if (va === null && vb === null) return a.sample_date.localeCompare(b.sample_date)
      if (va === null) return 1
      if (vb === null) return -1
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), 'es')
      return sort.dir === 'asc' ? cmp : -cmp
    })

  // Franja por año: alterna cada vez que cambia el año (con el orden por fecha
  // los años quedan agrupados; con otro orden, cada fila muestra su año igual).
  const bands = new Map<string, boolean>()
  let band = false
  let prevYear = ''
  for (const s of rows) {
    const y = yearOf(s)
    if (y !== prevYear) {
      band = !band
      prevYear = y
    }
    bands.set(s.id, band)
  }

  function toggleSort(key: string) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'date' ? 'desc' : 'asc' },
    )
  }

  function toggleGroup(group: ParameterGroup) {
    setGroups((prev) => {
      const next = new Set(prev)
      if (next.has(group)) next.delete(group)
      else next.add(group)
      return next
    })
  }

  const ariaSort = (key: string) =>
    sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'
  const arrow = (key: string) => (sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : '')

  return (
    <div className={styles.tabBody}>
      <div className={styles.tableTools}>
        <fieldset className={styles.toolGroup}>
          <legend>Datos que se muestran</legend>
          {GROUPS.map((g) => (
            <label key={g} className={styles.check}>
              <input type="checkbox" checked={groups.has(g)} onChange={() => toggleGroup(g)} />
              {GROUP_LABEL[g]}
            </label>
          ))}
        </fieldset>
        <label className={styles.rangeField}>
          Origen
          <select value={origin} onChange={(e) => setOrigin(e.target.value as Origin)}>
            <option value="todas">Todas</option>
            <option value="excel">Del Excel</option>
            <option value="manual">Digitadas</option>
          </select>
        </label>
        <label className={styles.rangeField}>
          Buscar (fecha, laboratorio, informe o comentario)
          <input
            type="search"
            className={styles.searchInput}
            value={query}
            placeholder="Ej.: CIDET o 2024"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <p className={styles.muted} role="status">
        {rows.length} {rows.length === 1 ? 'muestra' : 'muestras'}. Haga clic en el título de una
        columna para ordenar; otro clic invierte el orden.
      </p>
      {rows.length === 0 ? (
        <p className={styles.muted}>Ninguna muestra coincide con los filtros.</p>
      ) : (
        <div className={`${styles.tableWrap} ${styles.bigTableWrap}`}>
          <table className={`${styles.table} ${styles.bigTable}`}>
            <thead>
              <tr>
                <th scope="col" className={styles.stickyYear}>
                  Año
                </th>
                <th scope="col" className={styles.stickyDate} aria-sort={ariaSort('date')}>
                  <button
                    type="button"
                    className={styles.sortButton}
                    onClick={() => toggleSort('date')}
                  >
                    Fecha{arrow('date')}
                  </button>
                </th>
                {columns.map((p) => (
                  <th key={p.key} scope="col" aria-sort={ariaSort(p.key)}>
                    <button
                      type="button"
                      className={styles.sortButton}
                      onClick={() => toggleSort(p.key)}
                      title={GROUP_LABEL[p.group]}
                    >
                      {p.group === 'rogers' || p.group === 'dornenburg'
                        ? `${GROUP_LABEL[p.group]} ${p.label}`
                        : unitLabel(p)}
                      {arrow(p.key)}
                    </button>
                  </th>
                ))}
                <th scope="col">Origen</th>
                <th scope="col">Laboratorio y comentario</th>
                <th scope="col">
                  <span className="visually-hidden">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((sample, i) => {
                const year = yearOf(sample)
                const newYear = i === 0 || yearOf(rows[i - 1]) !== year
                return (
                  <tr
                    key={sample.id}
                    className={`${bands.get(sample.id) ? styles.bandA : styles.bandB} ${
                      newYear && sort.key === 'date' ? styles.yearStart : ''
                    }`}
                  >
                    <td className={styles.stickyYear}>
                      <strong>{year}</strong>
                    </td>
                    <th scope="row" className={styles.stickyDate}>
                      {fmtDay(sample.sample_date)}
                    </th>
                    {columns.map((p) => {
                      const v = valueOf(sample, p.key)
                      return (
                        <td
                          key={p.key}
                          className={p.kind === 'number' ? styles.num : undefined}
                          title={[v?.note, v?.source_ref].filter(Boolean).join(' · ') || undefined}
                        >
                          {fmtValue(v)}
                          {v?.note ? (
                            <span className={styles.noteMark} aria-label="Tiene nota">
                              ●
                            </span>
                          ) : null}
                        </td>
                      )
                    })}
                    <td>
                      <SourceBadge sample={sample} />
                    </td>
                    <td className={styles.noteCell}>
                      <SampleComment sample={sample} />
                    </td>
                    <td>
                      {sample.source === 'manual' ? (
                        <button
                          type="button"
                          className={styles.linkDanger}
                          onClick={() => onDelete(sample)}
                        >
                          Eliminar
                        </button>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function CriteriaTab({ detail }: { detail: TransformerDetail }) {
  const groups = [...new Set(detail.criteria.map((c) => c.grupo))]
  return (
    <div className={styles.tabBody}>
      <details className={styles.section} open>
        <summary>Datos de placa</summary>
        {detail.nameplate.length ? (
          <dl className={styles.plate}>
            {detail.nameplate.map((item) => (
              <div key={item.etiqueta}>
                <dt>{item.etiqueta}</dt>
                <dd>{item.valor}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className={styles.muted}>Sin datos de placa: importe la hoja de vida en Excel.</p>
        )}
      </details>
      {groups.map((group) => (
        <details key={group} className={styles.section} open>
          <summary>{group} · criterios de aceptabilidad</summary>
          <p className={styles.muted}>
            Transcritos de la hoja «Inicio» de la hoja de vida. No citan norma ni edición: se
            muestran como referencia y la aplicación no los usa para calificar las muestras.
          </p>
          <CriteriaTable items={detail.criteria.filter((c) => c.grupo === group)} />
        </details>
      ))}
    </div>
  )
}

function NotesTab({ detail }: { detail: TransformerDetail }) {
  const record = detail.active_import
  if (!record) {
    return <p className={styles.muted}>Aún no se ha importado la hoja de vida en Excel.</p>
  }
  const comments = Object.entries(record.sheet_comments)
  return (
    <div className={styles.tabBody}>
      <details className={styles.section} open>
        <summary>Libro importado</summary>
        <p>
          <strong>{record.original_filename}</strong>
          {record.workbook_title ? ` · ${record.workbook_title}` : ''} · {record.sample_count}{' '}
          muestras · importado el {new Date(record.imported_at).toLocaleString('es-CO')} por{' '}
          {record.imported_by}.{' '}
          <a href={transformersApi.importFileUrl(record.id)}>Descargar el original</a>
        </p>
      </details>
      {record.notes.length ? (
        <details className={styles.section} open>
          <summary>Notas de actualización del libro ({record.notes.length})</summary>
          <table className={styles.table}>
            <tbody>
              {record.notes.map((row, i) => (
                <tr key={i}>
                  {row.length > 1 && row[1] ? (
                    <>
                      <th scope="row">{row[0]}</th>
                      <td>{row[1]}</td>
                    </>
                  ) : (
                    <th scope="row" colSpan={2} className={styles.noteHeading}>
                      {row[0]}
                    </th>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}
      <details className={styles.section} open={comments.length > 0}>
        <summary>Comentarios escritos en las hojas ({comments.length})</summary>
        {comments.length ? (
          <ul className={styles.comments}>
            {comments.flatMap(([sheet, texts]) =>
              texts.map((text, i) => (
                <li key={`${sheet}-${i}`}>
                  <strong>{sheet}:</strong> {text}
                </li>
              )),
            )}
          </ul>
        ) : (
          <p className={styles.muted}>Las hojas no tienen texto en su área de comentarios.</p>
        )}
      </details>
      <details className={styles.section}>
        <summary>Avisos de la lectura ({record.warnings.length})</summary>
        <ul className={styles.comments}>
          {record.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}

/** Laboratorio, informe y comentario; si es largo, dos líneas y clic para ampliar. */
function SampleComment({ sample }: { sample: Sample }) {
  const [open, setOpen] = useState(false)
  const text = [sample.laboratory, sample.report_ref, sample.comment].filter(Boolean).join(' · ')
  if (!text) return <>—</>
  if (text.length <= 90) return <>{text}</>
  return (
    <button
      type="button"
      className={styles.clampButton}
      aria-expanded={open}
      title={open ? 'Clic para resumir' : 'Clic para ver completo'}
      onClick={() => setOpen((v) => !v)}
    >
      {text}
    </button>
  )
}
