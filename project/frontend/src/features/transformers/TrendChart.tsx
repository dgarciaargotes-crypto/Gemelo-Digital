import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'

import { smoothPath } from '../../utils/smoothPath'
import { useFullscreen } from '../documents/useFullscreen'
import type { BookLevel } from './bookLevel'
import { fmtDay, fmtNumber } from './format'
import styles from './Transformers.module.css'

export interface ChartPoint {
  date: string
  y: number
  /** Resultado informado como cota («<11,3»): se dibuja hueco. */
  bound?: string
  note?: string | null
  source?: string | null
}

export interface ChartSeries {
  key: string
  label: string
  color: string
  points: ChartPoint[]
}

/** Ancho del dibujo mientras no se conoce el del contenedor (pruebas, primer pintado). */
const W_DEFAULT = 960
/** Ancho mínimo: en pantallas angostas la gráfica se desplaza de lado. */
const W_MIN = 420
/** Alto por omisión; las gráficas apiladas usan uno menor. */
const H_DEFAULT = 420
/** Espacio que dejan en pantalla completa el título, las opciones y los últimos datos. */
const FULL_RESERVED = 330
const FULL_H_MAX = 900
const PAD = { top: 28, bottom: 60 }
/** Forma por serie: la identidad nunca depende solo del color. */
const SHAPES = ['circle', 'square', 'triangle', 'diamond'] as const
type Shape = (typeof SHAPES)[number]

function niceRange(min: number, max: number): [number, number, number] {
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1
    min -= pad
    max += pad
  }
  const span = max - min
  const step0 = Math.pow(10, Math.floor(Math.log10(span / 5)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * step0).find((s) => span / s <= 6) ?? step0 * 10
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  return [lo < 0 && min >= 0 ? 0 : lo, hi, step]
}

/** Marcas en potencias de 10 (1, 2, 5) para la escala logarítmica. */
function logTicks(lo: number, hi: number): number[] {
  const out: number[] = []
  for (let e = Math.floor(lo); e <= Math.ceil(hi); e++) {
    for (const m of [1, 2, 5]) {
      const v = m * Math.pow(10, e)
      const l = Math.log10(v)
      if (l >= lo - 1e-9 && l <= hi + 1e-9) out.push(v)
    }
  }
  return out.length > 12 ? out.filter((v) => Number.isInteger(Math.log10(v))) : out
}

/** Parte la leyenda del eje Y en dos renglones si no cabe en el alto del dibujo. */
function splitAxisLabel(text: string, room: number): string[] {
  const maxChars = Math.floor(room / 7.4)
  if (text.length <= maxChars) return [text]
  const words = text.split(' ')
  let best = [text]
  let bestLong = Infinity
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    const long = Math.max(...lines.map((l) => l.length))
    if (long < bestLong) {
      best = lines
      bestLong = long
    }
  }
  return best
}

const t = (date: string) => new Date(`${date}T00:00:00`).getTime()

interface Label {
  key: string
  /** Punto al que pertenece la cifra. */
  px: number
  py: number
  text: string
}

interface PlacedLabel extends Label {
  /** Centro del recuadro. */
  x: number
  y: number
  w: number
  /** Recuadro alejado de su punto: se une con una línea fina. */
  leader: boolean
}

const BOX_H = 17
const boxWidth = (text: string) => Math.round(text.length * 6 + 10)
/** Posiciones probadas para el centro del recuadro, respecto al punto. */
const OFFSETS = [-15, 17, -35, 37, -55, 57]

/**
 * Coloca la cifra de cada punto en un recuadro azul: encima, debajo o uno o dos
 * renglones más allá, sin pisar las demás. Si ninguna posición queda libre, usa
 * la que menos se superpone: la cifra se muestra siempre.
 */
function placeLabels(items: Label[], H: number, xMin: number, xMax: number): PlacedLabel[] {
  const placed: PlacedLabel[] = []
  const overlap = (x: number, y: number, w: number) =>
    placed.reduce((sum, p) => {
      const dx = (p.w + w) / 2 + 3 - Math.abs(p.x - x)
      const dy = BOX_H + 3 - Math.abs(p.y - y)
      return dx > 0 && dy > 0 ? sum + dx * dy : sum
    }, 0)
  for (const item of [...items].sort((a, b) => a.px - b.px || a.py - b.py)) {
    const w = boxWidth(item.text)
    const x = Math.min(Math.max(item.px, xMin + w / 2), xMax - w / 2)
    const inside = OFFSETS.map((dy) => item.py + dy).filter(
      (y) => y - BOX_H / 2 >= 2 && y + BOX_H / 2 <= H - PAD.bottom - 2,
    )
    let best = inside[0] ?? item.py - 20
    let bestOverlap = Infinity
    for (const y of inside) {
      const o = overlap(x, y, w)
      if (o < bestOverlap) {
        best = y
        bestOverlap = o
      }
      if (o === 0) break
    }
    placed.push({ ...item, x, y: best, w, leader: Math.abs(best - item.py) > 24 })
  }
  return placed
}

function Marker({
  shape,
  x,
  y,
  r,
  color,
  hollow,
}: {
  shape: Shape
  x: number
  y: number
  r: number
  color: string
  hollow?: boolean
}) {
  // En `style` (no como atributo) para que funcionen las variables CSS del tema.
  const paint = {
    style: { fill: hollow ? 'var(--color-surface)' : color, stroke: color, strokeWidth: 2 },
  }
  if (shape === 'square')
    return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} rx={1} {...paint} />
  if (shape === 'triangle')
    return (
      <polygon
        points={`${x},${y - r * 1.25} ${x + r * 1.15},${y + r * 0.9} ${x - r * 1.15},${y + r * 0.9}`}
        {...paint}
      />
    )
  if (shape === 'diamond')
    return (
      <polygon
        points={`${x},${y - r * 1.3} ${x + r * 1.3},${y} ${x},${y + r * 1.3} ${x - r * 1.3},${y}`}
        {...paint}
      />
    )
  return <circle cx={x} cy={y} r={r} {...paint} />
}

/** Muestra de la serie (línea + forma) para la leyenda y el recuadro del puntero. */
function SeriesKey({ shape, color }: { shape: Shape; color: string }) {
  return (
    <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden="true" className={styles.seriesKey}>
      <line x1="1" x2="29" y1="8" y2="8" style={{ stroke: color, strokeWidth: 2.5 }} />
      <Marker shape={shape} x={15} y={8} r={4.5} color={color} />
    </svg>
  )
}

/**
 * Tendencia de un parámetro (o de varias relaciones) en el tiempo, en Arial
 * (UI_DESIGN_SYSTEM). Pensada para lectura cómoda: letra grande, una línea
 * vertical que sigue al puntero (o a las flechas ← →) y lista todas las series
 * de esa fecha, nombre escrito al final de cada línea y forma distinta por serie.
 */
export function TrendChart({
  title,
  unit,
  series,
  defaultLog = false,
  height = H_DEFAULT,
  yLabel,
  fullscreenAside,
  levelOf,
}: {
  /** Ventana que acompaña a la gráfica en pantalla completa (criterios de aceptación). */
  fullscreenAside?: ReactNode
  /** Nivel del criterio del libro de cada dato, para colorear los últimos datos. */
  levelOf?: (seriesKey: string, point: ChartPoint) => BookLevel | null
  title: string
  unit: string | null
  /** Leyenda completa del eje Y (nombre del dato y unidad). Por omisión, la unidad. */
  yLabel?: string
  series: ChartSeries[]
  /** Escala logarítmica activa al abrir (relaciones de gases). */
  defaultLog?: boolean
  /** Alto del dibujo (unidades del viewBox). */
  height?: number
}) {
  const box = useRef<HTMLDivElement>(null)
  const { active, fallback, toggle } = useFullscreen(box)
  const full = active || fallback
  // El dibujo toma el ancho real de su espacio: una unidad del dibujo es un píxel
  // y la letra conserva su tamaño, sin encogerse ni agrandarse con la ventana.
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null)
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null)
  useEffect(() => {
    if (!scrollEl || typeof ResizeObserver === 'undefined') return
    const update = () =>
      setRoom((prev) => {
        const w = scrollEl.clientWidth
        const h = window.innerHeight
        return prev && prev.w === w && prev.h === h ? prev : { w, h }
      })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(scrollEl)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [scrollEl])
  const W = room?.w ? Math.max(W_MIN, Math.floor(room.w)) : W_DEFAULT
  // En pantalla completa la gráfica usa el alto disponible.
  const H = full && room ? Math.max(height, Math.min(FULL_H_MAX, room.h - FULL_RESERVED)) : height
  const axisText = yLabel ?? unit ?? ''
  const axisLines = axisText ? splitAxisLabel(axisText, H - PAD.top - PAD.bottom) : []
  const padLeft = axisLines.length > 1 ? 104 : 86
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [logWanted, setLogWanted] = useState(defaultLog)
  const [labels, setLabels] = useState(true)
  const [focusDate, setFocusDate] = useState<string | null>(null)
  const [asideOpen, setAsideOpen] = useState(true)
  const withAside = full && Boolean(fullscreenAside) && asideOpen
  /** Ancho total del dibujo. */
  const WT = W

  const shapeOf = (key: string) =>
    SHAPES[
      Math.max(
        0,
        series.findIndex((s) => s.key === key),
      ) % SHAPES.length
    ]

  const shown = series.filter((s) => !hidden.has(s.key) && s.points.length)
  // La escala logarítmica solo dibuja valores positivos; los demás se avisan.
  const logAllowed = shown.flatMap((s) => s.points).filter((p) => p.y > 0).length > 1
  const log = logWanted && logAllowed
  const visible = log
    ? shown
        .map((s) => ({ ...s, points: s.points.filter((p) => p.y > 0) }))
        .filter((s) => s.points.length)
    : shown
  const all = visible.flatMap((s) => s.points)
  const omitted = log ? shown.flatMap((s) => s.points).length - all.length : 0
  const multi = visible.length > 1
  const padRight = multi ? 132 : 32

  const scale = useMemo(() => {
    if (!all.length) return null
    const xs = all.map((p) => t(p.date))
    let x0 = Math.min(...xs)
    let x1 = Math.max(...xs)
    if (x0 === x1) {
      x0 -= 180 * 864e5
      x1 += 180 * 864e5
    } else {
      // Margen para que los puntos extremos no queden sobre el eje.
      const margin = (x1 - x0) * 0.03
      x0 -= margin
      x1 += margin
    }
    const iw = WT - padLeft - padRight
    const ih = H - PAD.top - PAD.bottom
    const x = (d: string) => padLeft + ((t(d) - x0) / (x1 - x0)) * iw
    if (log) {
      let lo = Math.log10(Math.min(...all.map((p) => p.y)))
      let hi = Math.log10(Math.max(...all.map((p) => p.y)))
      if (hi - lo < 1) {
        lo -= 0.5
        hi += 0.5
      }
      lo = Math.floor(lo * 2) / 2
      hi = Math.ceil(hi * 2) / 2
      return {
        x,
        y: (v: number) => PAD.top + ih - ((Math.log10(v) - lo) / (hi - lo)) * ih,
        ticks: logTicks(lo, hi),
        x0,
        x1,
      }
    }
    const [y0, y1, step] = niceRange(
      Math.min(...all.map((p) => p.y)),
      Math.max(...all.map((p) => p.y)),
    )
    return {
      x,
      y: (v: number) => PAD.top + ih - ((v - y0) / (y1 - y0)) * ih,
      ticks: Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step),
      x0,
      x1,
    }
  }, [all, log, padRight, padLeft, H, WT])

  const dates = [...new Set(all.map((p) => p.date))].sort()
  const firstDate = dates[0] ?? ''
  const lastDate = dates[dates.length - 1] ?? ''
  const at = focusDate
    ? visible
        .map((s) => ({ s, p: s.points.find((p) => p.date === focusDate) }))
        .filter((e): e is { s: ChartSeries; p: ChartPoint } => Boolean(e.p))
    : []

  // Cifras siempre visibles, cada una en su recuadro azul.
  const pointLabels =
    scale && labels
      ? placeLabels(
          visible.flatMap((s) =>
            s.points.map((p, i) => ({
              key: `${s.key}-${p.date}-${i}`,
              px: scale.x(p.date),
              py: scale.y(p.y),
              text: p.bound ?? fmtNumber(p.y),
            })),
          ),
          H,
          padLeft + 2,
          WT - padRight + (multi ? 0 : 28),
        )
      : []

  // Nombres al final de cada línea, en el margen derecho y sin pisarse.
  const endLabels = (() => {
    if (!scale || !multi) return []
    const items = visible
      .map((s) => ({ s, y: scale.y(s.points[s.points.length - 1].y) + 5 }))
      .sort((a, b) => a.y - b.y)
    for (let i = 1; i < items.length; i++) {
      if (items[i].y - items[i - 1].y < 18) items[i].y = items[i - 1].y + 18
    }
    return items
  })()

  function onMove(event: MouseEvent<SVGSVGElement>) {
    if (!scale || !dates.length) return
    const rect = event.currentTarget.getBoundingClientRect()
    const mx = padLeft + ((event.clientX - rect.left) / rect.width) * (WT - padLeft)
    let best = dates[0]
    for (const d of dates) if (Math.abs(scale.x(d) - mx) < Math.abs(scale.x(best) - mx)) best = d
    setFocusDate(best)
  }

  function onKey(event: KeyboardEvent<SVGSVGElement>) {
    if (!dates.length) return
    const index = focusDate ? dates.indexOf(focusDate) : -1
    const next =
      event.key === 'ArrowRight'
        ? Math.min(dates.length - 1, index + 1)
        : event.key === 'ArrowLeft'
          ? index < 0
            ? dates.length - 1
            : Math.max(0, index - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? dates.length - 1
              : null
    if (event.key === 'Escape') return setFocusDate(null)
    if (next === null) return
    event.preventDefault()
    setFocusDate(dates[next])
  }

  const years = scale
    ? (() => {
        const first = new Date(scale.x0).getFullYear()
        const last = new Date(scale.x1).getFullYear()
        const every = Math.max(1, Math.ceil((last - first + 1) / 10))
        const out: number[] = []
        for (let y = first; y <= last + 1; y += every) out.push(y)
        return out.filter((y) => {
          const ms = new Date(`${y}-01-01T00:00:00`).getTime()
          return ms >= scale.x0 && ms <= scale.x1
        })
      })()
    : []

  const tipX = focusDate && scale ? (scale.x(focusDate) - padLeft) / (WT - padLeft) : 0

  const tipY = at.length && scale ? Math.min(...at.map((e) => scale.y(e.p.y))) / H : 0

  return (
    <div
      ref={box}
      className={`${styles.chartBox} ${fallback ? styles.chartFallback : ''} ${withAside ? styles.chartWithAside : ''}`}
    >
      <div className={styles.chartMain}>
        <div className={styles.chartBar}>
          <strong className={styles.chartTitle}>{title}</strong>
          {series.length > 1 ? (
            <div className={styles.legend} role="group" aria-label="Series: toque para ocultar">
              {series.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={styles.legendItem}
                  aria-pressed={!hidden.has(s.key)}
                  title={hidden.has(s.key) ? 'Mostrar esta serie' : 'Ocultar esta serie'}
                  onClick={() =>
                    setHidden((prev) => {
                      const next = new Set(prev)
                      if (next.has(s.key)) next.delete(s.key)
                      else next.add(s.key)
                      return next
                    })
                  }
                >
                  <SeriesKey shape={shapeOf(s.key)} color={s.color} />
                  {s.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className={styles.chartOptions}>
          <label className={styles.check}>
            <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} />
            Mostrar los números
          </label>
          {logAllowed ? (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={logWanted}
                onChange={(e) => setLogWanted(e.target.checked)}
              />
              Escala logarítmica
            </label>
          ) : null}
          {full && fullscreenAside && !asideOpen ? (
            <button type="button" className={styles.smallButton} onClick={() => setAsideOpen(true)}>
              Ver los criterios
            </button>
          ) : null}
          <button type="button" className={styles.smallButton} onClick={toggle}>
            {full ? 'Salir de pantalla completa' : 'Ver en pantalla completa'}
          </button>
        </div>
        {omitted ? (
          <p className={styles.muted}>
            Escala logarítmica:{' '}
            {omitted === 1
              ? '1 valor igual a 0 no se dibuja'
              : `${omitted} valores iguales a 0 no se dibujan`}
            ; siguen en la tabla.
          </p>
        ) : null}
        {!scale ? (
          <p className={styles.muted}>Sin valores numéricos para graficar en los años elegidos.</p>
        ) : (
          <>
            <p className={styles.chartHint}>
              Pase el cursor sobre la gráfica, o haga clic en ella y use las flechas ← →, para ver
              cada muestra.
            </p>
            <div className={styles.chartScroll} ref={setScrollEl}>
              {/* Eje Y a la izquierda, en su propio dibujo. */}
              <svg
                viewBox={`0 0 ${padLeft} ${H}`}
                className={styles.axisColumn}
                style={{ width: `${(padLeft / W) * 100}%` }}
                aria-hidden="true"
              >
                {scale.ticks.map((v) => (
                  <text
                    key={v}
                    x={padLeft - 10}
                    y={scale.y(v) + 5}
                    textAnchor="end"
                    className={styles.axis}
                  >
                    {fmtNumber(v)}
                  </text>
                ))}
                {axisLines.map((line, i) => {
                  const x = 18 + i * 19
                  const y = PAD.top + (H - PAD.top - PAD.bottom) / 2
                  return (
                    <text
                      key={line}
                      x={x}
                      y={y}
                      className={styles.axisTitle}
                      transform={`rotate(-90 ${x} ${y})`}
                      textAnchor="middle"
                    >
                      {line}
                    </text>
                  )
                })}
              </svg>
              <div className={styles.plotWrap} style={{ width: `${((WT - padLeft) / W) * 100}%` }}>
                <svg
                  viewBox={`${padLeft} 0 ${WT - padLeft} ${H}`}
                  className={styles.chart}
                  role="img"
                  tabIndex={0}
                  aria-label={`${title}: ${all.length} valores entre ${fmtDay(firstDate)} y ${fmtDay(lastDate)}`}
                  onMouseMove={onMove}
                  onMouseLeave={() => setFocusDate(null)}
                  onKeyDown={onKey}
                  onBlur={() => setFocusDate(null)}
                >
                  {scale.ticks.map((v) => (
                    <line
                      key={v}
                      x1={padLeft}
                      x2={WT - padRight}
                      y1={scale.y(v)}
                      y2={scale.y(v)}
                      className={styles.grid}
                    />
                  ))}
                  {years.map((y) => {
                    const x = scale.x(`${y}-01-01`)
                    return (
                      <g key={y}>
                        <line
                          x1={x}
                          x2={x}
                          y1={H - PAD.bottom}
                          y2={H - PAD.bottom + 6}
                          className={styles.tick}
                        />
                        <text
                          x={x}
                          y={H - PAD.bottom + 26}
                          textAnchor="middle"
                          className={styles.axis}
                        >
                          {y}
                        </text>
                      </g>
                    )
                  })}
                  <line
                    x1={padLeft}
                    x2={WT - padRight}
                    y1={H - PAD.bottom}
                    y2={H - PAD.bottom}
                    className={styles.baseline}
                  />
                  {focusDate ? (
                    <line
                      x1={scale.x(focusDate)}
                      x2={scale.x(focusDate)}
                      y1={PAD.top - 6}
                      y2={H - PAD.bottom}
                      className={styles.crosshair}
                    />
                  ) : null}
                  {visible.map((s) => (
                    <g key={s.key}>
                      <path
                        fill="none"
                        style={{ stroke: s.color }}
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                        d={smoothPath(
                          s.points.map((p) => [scale.x(p.date), scale.y(p.y)] as const),
                        )}
                      />
                      {s.points.map((p, i) => (
                        <Marker
                          key={`${p.date}-${i}`}
                          shape={shapeOf(s.key)}
                          x={scale.x(p.date)}
                          y={scale.y(p.y)}
                          r={p.date === focusDate ? 7.5 : 5}
                          color={s.color}
                          hollow={Boolean(p.bound)}
                        />
                      ))}
                    </g>
                  ))}
                  {endLabels.map(({ s, y }) => (
                    <text key={s.key} x={WT - padRight + 12} y={y} className={styles.endLabel}>
                      {s.label}
                    </text>
                  ))}
                  {pointLabels.map((l) => (
                    <g key={l.key} aria-hidden="true">
                      {l.leader ? (
                        <line
                          x1={l.px}
                          y1={l.py}
                          x2={l.x}
                          y2={l.y + (l.y < l.py ? BOX_H / 2 : -BOX_H / 2)}
                          className={styles.valueLeader}
                        />
                      ) : null}
                      <rect
                        x={l.x - l.w / 2}
                        y={l.y - BOX_H / 2}
                        width={l.w}
                        height={BOX_H}
                        rx={5}
                        className={styles.valueBox}
                      />
                      <text x={l.x} y={l.y + 3.8} textAnchor="middle" className={styles.valueText}>
                        {l.text}
                      </text>
                    </g>
                  ))}
                </svg>
                {focusDate && at.length ? (
                  <div
                    className={styles.tooltip}
                    style={{
                      left: `${tipX * 100}%`,
                      top: `${tipY * 100}%`,
                      // Cerca de los bordes, el recuadro se abre hacia dentro.
                      transform: `translate(${tipX > 0.6 ? 'calc(-100% - 16px)' : tipX < 0.3 ? '16px' : '-50%'}, ${tipY < 0.4 ? '18px' : 'calc(-100% - 16px)'})`,
                    }}
                    role="status"
                  >
                    <span className={styles.tooltipDate}>{fmtDay(focusDate)}</span>
                    {at.map(({ s, p }) => (
                      <span key={s.key} className={styles.tooltipRow}>
                        {multi ? <SeriesKey shape={shapeOf(s.key)} color={s.color} /> : null}
                        <strong>
                          {p.bound ?? fmtNumber(p.y)}
                          {unit ? ` ${unit}` : ''}
                        </strong>
                        {multi ? <span>{s.label}</span> : null}
                      </span>
                    ))}
                    {at.some((e) => e.p.bound) ? (
                      <em>Resultado informado como cota; se dibuja con punto hueco.</em>
                    ) : null}
                    {at[0].p.note ? (
                      <span className={styles.tooltipNote}>{at[0].p.note}</span>
                    ) : null}
                    {!multi && at[0].p.source ? <small>Origen: {at[0].p.source}</small> : null}
                  </div>
                ) : null}
              </div>
            </div>
            {shown.map((s) => (
              <LastValues
                key={s.key}
                label={multi ? s.label : null}
                points={s.points}
                unit={unit}
                level={levelOf ? (p) => levelOf(s.key, p) : undefined}
              />
            ))}
          </>
        )}
      </div>
      {withAside ? (
        <aside className={styles.fullscreenAside}>
          <button type="button" className={styles.smallButton} onClick={() => setAsideOpen(false)}>
            Ocultar los criterios
          </button>
          {fullscreenAside}
        </aside>
      ) : null}
    </div>
  )
}

/** Franja bajo la gráfica con las últimas cinco muestras, de la más antigua a la más reciente. */
function LastValues({
  label,
  points,
  unit,
  level,
}: {
  label: string | null
  points: ChartPoint[]
  unit: string | null
  /** Nivel del libro de cada dato (pedido del usuario del 2026-12-22). */
  level?: (point: ChartPoint) => BookLevel | null
}) {
  const last = [...points].sort((a, b) => t(a.date) - t(b.date)).slice(-5)
  if (!last.length) return null
  return (
    <section
      className={styles.lastValues}
      aria-label={`Últimos ${last.length} datos${label ? ` de ${label}` : ''}`}
    >
      <h3 className={styles.lastValuesTitle}>
        Últimos {last.length === 1 ? 'dato' : `${last.length} datos`}
        {label ? <span> · {label}</span> : null}
      </h3>
      <ol className={styles.lastValuesList}>
        {last.map((p, i) => (
          <li key={`${p.date}-${i}`} aria-current={i === last.length - 1 ? 'true' : undefined}>
            <strong>
              {p.bound ?? fmtNumber(p.y)}
              {unit ? <small> {unit}</small> : null}
            </strong>
            <span>{fmtDay(p.date)}</span>
            {level ? <LevelPill level={level(p)} /> : null}
            {i === last.length - 1 ? <em>Más reciente</em> : null}
          </li>
        ))}
      </ol>
    </section>
  )
}

const TONE_CLASS = {
  verde: styles.levelGreen,
  naranja: styles.levelOrange,
  rojo: styles.levelRed,
} as const

/** Nivel del libro con su color; el nombre del nivel siempre va escrito. */
function LevelPill({ level }: { level: BookLevel | null }) {
  if (!level) return null
  return (
    <span
      className={`${styles.levelPill} ${level.tone ? TONE_CLASS[level.tone] : styles.levelNone}`}
      title={`${level.text}. Criterio del libro (hoja «Inicio»); no es un diagnóstico.`}
    >
      {level.name ?? level.text}
    </span>
  )
}
