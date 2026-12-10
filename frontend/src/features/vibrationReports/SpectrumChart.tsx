import { useId, useMemo, useState, type PointerEvent } from 'react'

import type { VibrationSpectrum } from './types'
import styles from './Vibration.module.css'

export interface ReferenceLine {
  clave: string
  nombre: string
  hz: number
}

const WIDTH = 760
const HEIGHT = 300
const PAD = { left: 52, right: 16, top: 26, bottom: 40 }
const LINE = '#0050b6'
const REFERENCE = '#7f7f7f'
// Las gráficas usan Arial (AGENTS, regla 24).
const FONT = 'Arial, sans-serif'

const number = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 })
const hzFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

function niceStep(range: number, count: number): number {
  const raw = range / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((step) => raw <= step) ?? 10 * magnitude
}

/**
 * Picos locales más altos, con la frecuencia de referencia más cercana (±2 líneas).
 * Se ignoran los menores al 3 % del mayor: son piso de ruido, no picos.
 */
function topPeaks(spectrum: VibrationSpectrum, references: ReferenceLine[], count = 5) {
  const { amplitudes, inicio_hz: start, paso_hz: step } = spectrum
  const floor = Math.max(...amplitudes, 0) * 0.03
  const peaks: { hz: number; value: number; near: string | null }[] = []
  for (let i = 1; i < amplitudes.length - 1; i += 1) {
    if (
      amplitudes[i] > floor &&
      amplitudes[i] >= amplitudes[i - 1] &&
      amplitudes[i] > amplitudes[i + 1]
    ) {
      const hz = start + i * step
      const near = references.find((ref) => Math.abs(ref.hz - hz) <= step * 2)
      peaks.push({ hz, value: amplitudes[i], near: near?.clave ?? null })
    }
  }
  return peaks.sort((a, b) => b.value - a.value).slice(0, count)
}

/** Espectro de frecuencia de un punto, con las frecuencias de referencia de la placa. */
export function SpectrumChart({
  spectrum,
  title,
  references,
}: {
  spectrum: VibrationSpectrum
  title: string
  references: ReferenceLine[]
}) {
  const titleId = useId()
  const [hover, setHover] = useState<number | null>(null)
  const { amplitudes, inicio_hz: start, paso_hz: step, unidad } = spectrum
  const maxHz = start + (amplitudes.length - 1) * step
  const maxValue = Math.max(...amplitudes, 0.001)
  const yStep = niceStep(maxValue, 4)
  const yMax = Math.ceil(maxValue / yStep) * yStep
  const xStep = niceStep(maxHz - start, 8)
  const plotW = WIDTH - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (hz: number) => PAD.left + ((hz - start) / (maxHz - start)) * plotW
  const y = (value: number) => PAD.top + plotH - (value / yMax) * plotH

  const path = amplitudes
    .map(
      (value, index) =>
        `${index ? 'L' : 'M'}${x(start + index * step).toFixed(1)},${y(value).toFixed(1)}`,
    )
    .join('')
  const peaks = useMemo(() => topPeaks(spectrum, references), [spectrum, references])
  const visibleRefs = references.filter((ref) => ref.hz >= start && ref.hz <= maxHz)

  function onPointer(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const svgX = ((event.clientX - box.left) / box.width) * WIDTH
    const hz = start + ((svgX - PAD.left) / plotW) * (maxHz - start)
    const index = Math.round((hz - start) / step)
    setHover(index >= 0 && index < amplitudes.length ? index : null)
  }

  const xTicks: number[] = []
  for (let hz = Math.ceil(start / xStep) * xStep; hz <= maxHz + 1e-9; hz += xStep) xTicks.push(hz)
  const yTicks: number[] = []
  for (let value = 0; value <= yMax + 1e-9; value += yStep) yTicks.push(value)

  const top = peaks[0]
  const label = top
    ? `${title}. Pico mayor: ${number.format(top.value)} ${unidad} a ${hzFormat.format(top.hz)} Hz.`
    : title

  return (
    <figure className={styles.spectrum}>
      <figcaption id={titleId} className={styles.spectrumTitle}>
        {title}
      </figcaption>
      {/* En pantallas angostas se desplaza en horizontal: los ejes siguen legibles. */}
      <div className={styles.spectrumScroll}>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={label}
          className={styles.spectrumSvg}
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
                {number.format(value)}
              </text>
            </g>
          ))}
          {xTicks.map((hz) => (
            <text
              key={`x${hz}`}
              x={x(hz)}
              y={HEIGHT - PAD.bottom + 16}
              textAnchor="middle"
              className={styles.axisText}
            >
              {hzFormat.format(hz)}
            </text>
          ))}
          <text x={WIDTH / 2} y={HEIGHT - 6} textAnchor="middle" className={styles.axisText}>
            Frecuencia (Hz)
          </text>
          <text
            x={14}
            y={PAD.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${PAD.top + plotH / 2})`}
            className={styles.axisText}
          >
            {unidad}
          </text>
          {visibleRefs.map((ref) => (
            <g key={ref.clave}>
              <line
                x1={x(ref.hz)}
                x2={x(ref.hz)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                stroke={REFERENCE}
                strokeDasharray="4 4"
              />
              <text x={x(ref.hz) + 3} y={PAD.top - 8} className={styles.refText}>
                {ref.clave}
              </text>
            </g>
          ))}
          <path d={path} fill="none" stroke={LINE} strokeWidth={1.4} />
          {hover !== null ? (
            <g>
              <line
                x1={x(start + hover * step)}
                x2={x(start + hover * step)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                className={styles.cursor}
              />
              <circle cx={x(start + hover * step)} cy={y(amplitudes[hover])} r={4} fill={LINE} />
              <text
                x={Math.min(x(start + hover * step) + 8, WIDTH - 150)}
                y={PAD.top + 14}
                className={styles.hoverText}
              >
                {hzFormat.format(start + hover * step)} Hz · {number.format(amplitudes[hover])}{' '}
                {unidad}
              </text>
            </g>
          ) : null}
        </svg>
      </div>
      <div className={styles.peaks}>
        <span className={styles.peaksTitle}>Picos principales</span>
        <ol>
          {peaks.map((peak) => (
            <li key={peak.hz}>
              {hzFormat.format(peak.hz)} Hz · {number.format(peak.value)} {unidad}
              {peak.near ? <span className={styles.peakRef}> ≈ {peak.near}</span> : null}
            </li>
          ))}
        </ol>
      </div>
    </figure>
  )
}
