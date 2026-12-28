import { useId } from 'react'

import { smoothPath } from '../../utils/smoothPath'
import type { SeriesPoint } from './types'
import styles from './Tests.module.css'

const WIDTH = 640
const HEIGHT = 300
const PAD = { top: 16, right: 20, bottom: 46, left: 70 }

function ticks(min: number, max: number, count = 5): number[] {
  if (min === max) return [min]
  const step = (max - min) / (count - 1)
  return Array.from({ length: count }, (_, index) => min + step * index)
}

function label(value: number): string {
  const abs = Math.abs(value)
  if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) return value.toExponential(2)
  return Number(value.toPrecision(4)).toString()
}

/**
 * Representa una sola serie de una ejecución (sin tendencias entre pruebas).
 * SVG nativo, sin dependencias; Arial en ejes (UI_DESIGN_SYSTEM §9).
 */
export function SeriesChart({
  points,
  xLabel,
  yLabel,
  title,
}: {
  points: SeriesPoint[]
  xLabel: string
  yLabel: string
  title: string
}) {
  const titleId = useId()
  const xs = points.map((point) => Number(point.x))
  const ys = points.map((point) => Number(point.y))
  if (!points.length || xs.some(Number.isNaN) || ys.some(Number.isNaN)) {
    return <p className={styles.muted}>No hay puntos numéricos para representar.</p>
  }
  const xMin = Math.min(...xs)
  const xMax = Math.max(...xs)
  const yMin = Math.min(...ys)
  const yMax = Math.max(...ys)
  const plotW = WIDTH - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const sx = (x: number) =>
    PAD.left + (xMax === xMin ? plotW / 2 : ((x - xMin) / (xMax - xMin)) * plotW)
  const sy = (y: number) =>
    PAD.top + (yMax === yMin ? plotH / 2 : plotH - ((y - yMin) / (yMax - yMin)) * plotH)
  const path = smoothPath(
    points.map((_, index) => [sx(xs[index]), sy(ys[index])] as const),
    2,
  )

  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-labelledby={titleId}
    >
      <title id={titleId}>
        {`${title}: ${points.length} puntos, ${xLabel} de ${label(xMin)} a ${label(xMax)}, ${yLabel} de ${label(yMin)} a ${label(yMax)}`}
      </title>
      {ticks(yMin, yMax).map((tick) => (
        <g key={`y${tick}`}>
          <line
            className={styles.chartGrid}
            x1={PAD.left}
            x2={WIDTH - PAD.right}
            y1={sy(tick)}
            y2={sy(tick)}
          />
          <text x={PAD.left - 8} y={sy(tick) + 4} textAnchor="end">
            {label(tick)}
          </text>
        </g>
      ))}
      {ticks(xMin, xMax).map((tick) => (
        <text key={`x${tick}`} x={sx(tick)} y={HEIGHT - PAD.bottom + 18} textAnchor="middle">
          {label(tick)}
        </text>
      ))}
      <line
        className={styles.chartAxis}
        x1={PAD.left}
        x2={PAD.left}
        y1={PAD.top}
        y2={HEIGHT - PAD.bottom}
      />
      <line
        className={styles.chartAxis}
        x1={PAD.left}
        x2={WIDTH - PAD.right}
        y1={HEIGHT - PAD.bottom}
        y2={HEIGHT - PAD.bottom}
      />
      <path className={styles.chartLine} d={path} />
      {points.length <= 60
        ? points.map((point, index) => (
            <circle
              key={point.position}
              className={styles.chartDot}
              cx={sx(xs[index])}
              cy={sy(ys[index])}
              r={3.5}
            />
          ))
        : null}
      <text x={PAD.left + plotW / 2} y={HEIGHT - 8} textAnchor="middle">
        {xLabel}
      </text>
      <text transform={`translate(14 ${PAD.top + plotH / 2}) rotate(-90)`} textAnchor="middle">
        {yLabel}
      </text>
    </svg>
  )
}
