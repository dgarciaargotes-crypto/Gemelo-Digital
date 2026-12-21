import { memo, useId, useState, type PointerEvent } from 'react'

import { smoothPath } from '../../utils/smoothPath'
import styles from './MotorModel.module.css'

const WIDTH = 520
const HEIGHT = 210
const PAD = { left: 56, right: 14, top: 14, bottom: 34 }
const LINE = '#0050b6'
const NOMINAL = '#7f7f7f'
// Las gráficas usan Arial (AGENTS, regla 24).
const FONT = 'Arial, sans-serif'

export interface TrendPoint {
  t: number
  value: number
}

function niceStep(range: number, count: number): number {
  const raw = range / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((step) => raw <= step) ?? 10 * magnitude
}

/**
 * Evolución de un parámetro simulado en la ventana de tiempo elegida. El eje x va de −ventana a
 * 0 s (ahora). La línea gris es el valor de placa, cuando existe; no es un límite de alarma.
 */
export const TrendChart = memo(function TrendChart({
  title,
  unit,
  points,
  now,
  windowSeconds,
  nominal,
  digits = 1,
  zeroBased = true,
}: {
  title: string
  unit: string
  points: TrendPoint[]
  now: number
  windowSeconds: number
  nominal?: number
  digits?: number
  /** Si el eje y arranca en cero. La tensión se ve mejor sin el cero. */
  zeroBased?: boolean
}) {
  const titleId = useId()
  const [hover, setHover] = useState<TrendPoint | null>(null)
  const format = new Intl.NumberFormat('es-CO', { maximumFractionDigits: digits })
  const visible = points.filter((p) => p.t >= now - windowSeconds)

  const values = visible.map((p) => p.value)
  if (nominal !== undefined) values.push(nominal)
  let min = values.length ? Math.min(...values) : 0
  let max = values.length ? Math.max(...values) : 1
  if (zeroBased) min = Math.min(min, 0)
  // Margen del 8 % (o del 1 % del valor, si la serie es casi plana) para que la línea respire.
  const margin = Math.max((max - min) * 0.08, Math.abs(max) * 0.01, 1e-6)
  max += margin
  if (!zeroBased) min -= margin
  const yStep = niceStep(max - min, 4)
  min = Math.floor(min / yStep) * yStep
  max = Math.ceil(max / yStep) * yStep

  const plotW = WIDTH - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (t: number) => PAD.left + ((t - (now - windowSeconds)) / windowSeconds) * plotW
  const y = (value: number) => PAD.top + plotH - ((value - min) / (max - min)) * plotH

  const path = smoothPath(visible.map((p) => [x(p.t), y(p.value)] as const))

  const yTicks: number[] = []
  for (let value = min; value <= max + 1e-9; value += yStep) yTicks.push(value)
  const xStep = niceStep(windowSeconds, 5)
  const xTicks: number[] = []
  for (let s = 0; s <= windowSeconds + 1e-9; s += xStep) xTicks.push(s)

  function onPointer(event: PointerEvent<SVGSVGElement>) {
    if (!visible.length) return
    const box = event.currentTarget.getBoundingClientRect()
    const svgX = ((event.clientX - box.left) / box.width) * WIDTH
    const t = now - windowSeconds + ((svgX - PAD.left) / plotW) * windowSeconds
    let best = visible[0]
    for (const p of visible) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p
    setHover(best)
  }

  const last = visible.at(-1)
  const label = last
    ? `${title}: ${format.format(last.value)} ${unit} ahora (simulado).`
    : `${title}: sin datos todavía.`
  const shownHover = hover && hover.t >= now - windowSeconds ? hover : null

  return (
    <figure className={styles.trend}>
      <figcaption id={titleId} className={styles.trendTitle}>
        <span>{title}</span>
        <span className={styles.trendValue}>
          {last ? `${format.format(last.value)} ${unit}` : '—'}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
        className={styles.trendSvg}
        onPointerMove={onPointer}
        onPointerLeave={() => setHover(null)}
        fontFamily={FONT}
      >
        {yTicks.map((value) => (
          <g key={`y${value}`}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(value)}
              y2={y(value)}
              className={styles.grid}
            />
            <text x={PAD.left - 6} y={y(value) + 4} textAnchor="end" className={styles.axisText}>
              {format.format(value)}
            </text>
          </g>
        ))}
        {xTicks.map((s) => (
          <text
            key={`x${s}`}
            x={x(now - windowSeconds + s)}
            y={HEIGHT - PAD.bottom + 15}
            textAnchor="middle"
            className={styles.axisText}
          >
            {s === windowSeconds ? 'ahora' : `−${windowSeconds - s} s`}
          </text>
        ))}
        <text
          x={14}
          y={PAD.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${PAD.top + plotH / 2})`}
          className={styles.axisText}
        >
          {unit}
        </text>
        {nominal !== undefined ? (
          <g>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(nominal)}
              y2={y(nominal)}
              stroke={NOMINAL}
              strokeDasharray="5 4"
            />
            <text
              x={WIDTH - PAD.right - 4}
              y={y(nominal) - 5}
              textAnchor="end"
              className={styles.nominalText}
            >
              Placa: {format.format(nominal)} {unit}
            </text>
          </g>
        ) : null}
        <path d={path} fill="none" stroke={LINE} strokeWidth={1.8} strokeLinejoin="round" />
        {shownHover ? (
          <g>
            <line
              x1={x(shownHover.t)}
              x2={x(shownHover.t)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              className={styles.cursor}
            />
            <circle cx={x(shownHover.t)} cy={y(shownHover.value)} r={4} fill={LINE} />
            <text
              x={Math.min(x(shownHover.t) + 8, WIDTH - 130)}
              y={PAD.top + 14}
              className={styles.hoverText}
            >
              {format.format(shownHover.value)} {unit} · −{format.format(now - shownHover.t)} s
            </text>
          </g>
        ) : null}
      </svg>
    </figure>
  )
})
