import { useEffect, useId, useMemo, useState } from 'react'

import { CloseIcon } from '../../components/icons/Icons'
import { smoothPath } from '../../utils/smoothPath'
import styles from './ElectricalReports.module.css'
import { PALETTE, fmtNumber } from './format'

export interface ChartSeries {
  name: string
  values: (number | null)[]
  color?: string
  /** Relleno de cada punto (p. ej. color de alarma); el borde conserva el color de la serie. */
  markers?: (string | null)[]
}

export interface ChartLimit {
  value: number
  label: string
  color?: string
}

export interface ChartSpec {
  title: string
  kind: 'line' | 'bar' | 'grouped'
  categories: string[]
  sublabels?: (string | null)[]
  series: ChartSeries[]
  limits?: ChartLimit[]
  yLabel?: string
  xLabel?: string
  digits?: number
  /** Resalta la última categoría (campaña actual). */
  highlightLast?: boolean
  note?: string
}

const CRITERIA = '#c00000'

function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1]
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1
    min -= pad
    max += pad
  }
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => raw <= s) ?? 10 * mag
  const start = Math.floor(min / step) * step
  const ticks: number[] = [Number(start.toFixed(10))]
  while (ticks[ticks.length - 1] < max)
    ticks.push(Number((ticks[ticks.length - 1] + step).toFixed(10)))
  return ticks
}

interface Geometry {
  width: number
  height: number
  big?: boolean
  showLabels: boolean
  showLimits: boolean
  from: number
  to: number
}

function ChartSvg({ spec, geo }: { spec: ChartSpec; geo: Geometry }) {
  const [hover, setHover] = useState<number | null>(null)
  const titleId = useId()
  const cats = spec.categories.slice(geo.from, geo.to + 1)
  const subs = (spec.sublabels ?? []).slice(geo.from, geo.to + 1)
  const series = spec.series.map((s, i) => ({
    ...s,
    color: s.color ?? PALETTE[i % PALETTE.length],
    values: s.values.slice(geo.from, geo.to + 1),
    markers: s.markers?.slice(geo.from, geo.to + 1),
  }))
  const values = series
    .flatMap((s) => s.values)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const limits = geo.showLimits ? (spec.limits ?? []) : []
  const domain = [...values, ...limits.map((l) => l.value)]
  if (spec.kind !== 'line' && values.every((v) => v >= 0)) domain.push(0)
  const ticks = niceTicks(Math.min(...domain), Math.max(...domain))
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const margin = { top: 26, right: 16, bottom: geo.big ? 64 : 54, left: geo.big ? 64 : 52 }
  const plotW = geo.width - margin.left - margin.right
  const plotH = geo.height - margin.top - margin.bottom
  const band = plotW / Math.max(cats.length, 1)
  const x = (i: number) => margin.left + band * (i + 0.5)
  const y = (v: number) => margin.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH
  const font = geo.big ? 12 : 10
  const digits = spec.digits ?? 2
  const lastIndex = cats.length - 1
  const groupWidth = band * 0.72
  const barWidth = spec.kind === 'grouped' ? groupWidth / Math.max(series.length, 1) : band * 0.56

  return (
    <svg
      className={styles.chartSvg}
      viewBox={`0 0 ${geo.width} ${geo.height}`}
      role="img"
      aria-labelledby={titleId}
      onMouseLeave={() => setHover(null)}
    >
      <title id={titleId}>{spec.title}</title>
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={margin.left}
            x2={geo.width - margin.right}
            y1={y(t)}
            y2={y(t)}
            className={styles.gridLine}
          />
          <text
            x={margin.left - 6}
            y={y(t) + 3}
            textAnchor="end"
            fontSize={font}
            className={styles.axisText}
          >
            {fmtNumber(t, Math.abs(yMax - yMin) > 50 ? 0 : digits)}
          </text>
        </g>
      ))}
      {spec.yLabel ? (
        <text
          transform={`translate(${geo.big ? 14 : 11},${margin.top + plotH / 2}) rotate(-90)`}
          textAnchor="middle"
          fontSize={font}
          className={styles.axisText}
        >
          {spec.yLabel}
        </text>
      ) : null}
      {hover !== null ? (
        <rect
          x={margin.left + band * hover}
          y={margin.top}
          width={band}
          height={plotH}
          className={styles.hoverBand}
        />
      ) : null}
      {spec.highlightLast && cats.length > 1 && geo.to === spec.categories.length - 1 ? (
        <rect
          x={margin.left + band * lastIndex}
          y={margin.top}
          width={band}
          height={plotH}
          className={styles.currentBand}
        />
      ) : null}
      {series.map((s, si) =>
        spec.kind === 'line' ? (
          <g key={s.name}>
            <path
              fill="none"
              stroke={s.color}
              strokeWidth={geo.big ? 2.5 : 2}
              strokeLinejoin="round"
              d={smoothPath(
                s.values.flatMap((v, i) => (v === null ? [] : [[x(i), y(v)] as const])),
              )}
            />
            {s.values.map((v, i) =>
              v === null ? null : (
                <g key={i}>
                  {s.markers?.[i] ? (
                    <circle
                      cx={x(i)}
                      cy={y(v)}
                      r={hover === i ? 6 : 4.5}
                      fill={s.markers[i] ?? s.color}
                      stroke={s.color}
                      strokeWidth={2}
                    />
                  ) : (
                    <circle cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3.5} fill={s.color} />
                  )}
                  {geo.showLabels ? (
                    <text
                      x={x(i)}
                      y={y(v) - 7}
                      textAnchor="middle"
                      fontSize={font}
                      className={
                        i === lastIndex && spec.highlightLast
                          ? styles.valueStrong
                          : styles.valueText
                      }
                    >
                      {fmtNumber(v, digits)}
                    </text>
                  ) : null}
                </g>
              ),
            )}
          </g>
        ) : (
          <g key={s.name}>
            {s.values.map((v, i) => {
              if (v === null) return null
              const left =
                spec.kind === 'grouped'
                  ? x(i) - groupWidth / 2 + barWidth * si
                  : x(i) - barWidth / 2
              const baseline = yMin > 0 ? yMin : yMax < 0 ? yMax : 0
              const top = Math.min(y(v), y(baseline))
              const h = Math.abs(y(v) - y(baseline))
              return (
                <g key={i}>
                  <rect
                    x={left + 1}
                    y={top}
                    width={Math.max(barWidth - 2, 1)}
                    height={Math.max(h, 1)}
                    fill={s.color}
                    opacity={spec.highlightLast && i !== lastIndex && spec.kind === 'bar' ? 0.6 : 1}
                  />
                  {geo.showLabels &&
                  (spec.kind === 'bar' || geo.big || cats.length * series.length <= 16) ? (
                    <text
                      x={left + barWidth / 2}
                      y={(v >= 0 ? top : top + h) + (v >= 0 ? -4 : 11)}
                      textAnchor="middle"
                      fontSize={spec.kind === 'grouped' ? font - 2 : font}
                      className={
                        i === lastIndex && spec.highlightLast
                          ? styles.valueStrong
                          : styles.valueText
                      }
                    >
                      {fmtNumber(v, digits)}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </g>
        ),
      )}
      {limits.map((l) => (
        <g key={`${l.label}-${l.value}`}>
          <line
            x1={margin.left}
            x2={geo.width - margin.right}
            y1={y(l.value)}
            y2={y(l.value)}
            stroke={l.color ?? CRITERIA}
            strokeDasharray="6 4"
            strokeWidth={1.5}
          />
          <text
            x={geo.width - margin.right - 2}
            y={y(l.value) - 4}
            textAnchor="end"
            fontSize={font - 1}
            fill={l.color?.toLowerCase() === '#ffc20e' ? '#7a5c00' : (l.color ?? CRITERIA)}
          >
            {l.label}
          </text>
        </g>
      ))}
      <line
        x1={margin.left}
        x2={geo.width - margin.right}
        y1={margin.top + plotH}
        y2={margin.top + plotH}
        className={styles.axisLine}
      />
      {cats.map((c, i) => (
        <g key={`${c}-${i}`}>
          <text
            x={x(i)}
            y={margin.top + plotH + 14}
            textAnchor="middle"
            fontSize={cats.length > 8 && !geo.big ? font - 1.5 : font}
            className={i === lastIndex && spec.highlightLast ? styles.valueStrong : styles.axisText}
          >
            {c.length > 12 && !geo.big ? `${c.slice(0, 11)}…` : c}
          </text>
          {subs[i] ? (
            <text
              x={x(i)}
              y={margin.top + plotH + 27}
              textAnchor="middle"
              fontSize={font - 1.5}
              className={styles.axisMuted}
            >
              {subs[i]}
            </text>
          ) : null}
        </g>
      ))}
      {spec.xLabel ? (
        <text
          x={margin.left + plotW / 2}
          y={geo.height - 6}
          textAnchor="middle"
          fontSize={font}
          className={styles.axisText}
        >
          {spec.xLabel}
        </text>
      ) : null}
      {cats.map((_, i) => (
        <rect
          key={i}
          x={margin.left + band * i}
          y={margin.top}
          width={band}
          height={plotH}
          fill="transparent"
          onMouseEnter={() => setHover(i)}
          onFocus={() => setHover(i)}
        />
      ))}
      {hover !== null ? (
        <Tooltip
          x={x(hover)}
          width={geo.width}
          top={margin.top}
          lines={[
            `${cats[hover]}${subs[hover] ? ` · ${subs[hover]}` : ''}`,
            ...series
              .filter((s) => s.values[hover] !== null && s.values[hover] !== undefined)
              .map((s) => `${s.name}: ${fmtNumber(s.values[hover] as number, digits)}`),
          ]}
          font={font}
        />
      ) : null}
    </svg>
  )
}

function Tooltip({
  x,
  width,
  top,
  lines,
  font,
}: {
  x: number
  width: number
  top: number
  lines: string[]
  font: number
}) {
  const w = Math.max(...lines.map((l) => l.length)) * (font * 0.58) + 16
  const h = lines.length * (font + 5) + 10
  const left = Math.min(Math.max(x + 10, 4), width - w - 4)
  return (
    <g pointerEvents="none">
      <rect x={left} y={top + 4} width={w} height={h} rx={6} className={styles.tooltipBox} />
      {lines.map((l, i) => (
        <text
          key={i}
          x={left + 8}
          y={top + 8 + (i + 1) * (font + 5) - 3}
          fontSize={font}
          className={i === 0 ? styles.tooltipTitle : styles.tooltipText}
        >
          {l}
        </text>
      ))}
    </g>
  )
}

function stats(spec: ChartSpec) {
  return spec.series.map((s) => {
    const vals = s.values.filter((v): v is number => v !== null)
    const last = vals.at(-1)
    const prev = vals.at(-2)
    return {
      name: s.name,
      min: vals.length ? Math.min(...vals) : null,
      max: vals.length ? Math.max(...vals) : null,
      avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
      last: last ?? null,
      change:
        last !== undefined && prev !== undefined && prev !== 0
          ? ((last - prev) / Math.abs(prev)) * 100
          : null,
    }
  })
}

/** Gráfica de un anexo con botón para ampliar. */
export function ReportChart({ spec }: { spec: ChartSpec }) {
  const [open, setOpen] = useState(false)
  const empty =
    spec.categories.length === 0 || spec.series.every((s) => s.values.every((v) => v === null))
  return (
    <figure className={styles.chartCard}>
      <figcaption className={styles.chartHeader}>
        <span>{spec.title}</span>
        {!empty ? (
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setOpen(true)}
            aria-label={`Ampliar ${spec.title}`}
          >
            ⤢ Ampliar
          </button>
        ) : null}
      </figcaption>
      {empty ? (
        <p className={styles.emptyChart}>El informe no trae datos para esta gráfica.</p>
      ) : (
        <ChartSvg
          spec={spec}
          geo={{
            width: 520,
            height: 250,
            showLabels: true,
            showLimits: true,
            from: 0,
            to: spec.categories.length - 1,
          }}
        />
      )}
      {spec.series.length > 1 && !empty ? <Legend series={spec.series} /> : null}
      {spec.note ? <p className={styles.chartNote}>{spec.note}</p> : null}
      {open ? <ChartModal spec={spec} onClose={() => setOpen(false)} /> : null}
    </figure>
  )
}

function Legend({ series }: { series: ChartSeries[] }) {
  return (
    <ul className={styles.legend}>
      {series.map((s, i) => (
        <li key={s.name}>
          <span
            className={styles.swatch}
            style={{ background: s.color ?? PALETTE[i % PALETTE.length] }}
          />
          {s.name}
        </li>
      ))}
    </ul>
  )
}

function ChartModal({ spec, onClose }: { spec: ChartSpec; onClose: () => void }) {
  const last = spec.categories.length - 1
  const [from, setFrom] = useState(0)
  const [to, setTo] = useState(last)
  const [showLabels, setShowLabels] = useState(true)
  const [showLimits, setShowLimits] = useState(true)
  const [showTable, setShowTable] = useState(false)
  const summary = useMemo(
    () =>
      stats({
        ...spec,
        series: spec.series.map((s) => ({ ...s, values: s.values.slice(from, to + 1) })),
      }),
    [spec, from, to],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={spec.title}
      onClick={onClose}
    >
      <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
        <header className={styles.modalHeader}>
          <h3>{spec.title}</h3>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Cerrar">
            <CloseIcon />
          </button>
        </header>
        <div className={styles.modalTools}>
          {last > 0 ? (
            <>
              <label>
                Desde
                <select
                  value={from}
                  onChange={(e) => setFrom(Math.min(Number(e.target.value), to))}
                >
                  {spec.categories.map((c, i) => (
                    <option key={i} value={i}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Hasta
                <select value={to} onChange={(e) => setTo(Math.max(Number(e.target.value), from))}>
                  {spec.categories.map((c, i) => (
                    <option key={i} value={i}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  setFrom(Math.max(last - 2, 0))
                  setTo(last)
                }}
              >
                Últimas 3
              </button>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  setFrom(0)
                  setTo(last)
                }}
              >
                Todo
              </button>
            </>
          ) : null}
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
            />{' '}
            Valores
          </label>
          {spec.limits?.length ? (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={showLimits}
                onChange={(e) => setShowLimits(e.target.checked)}
              />{' '}
              Criterios
            </label>
          ) : null}
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={showTable}
              onChange={(e) => setShowTable(e.target.checked)}
            />{' '}
            Tabla de datos
          </label>
        </div>
        <div className={styles.modalChart}>
          <ChartSvg
            spec={spec}
            geo={{ width: 1000, height: 460, big: true, showLabels, showLimits, from, to }}
          />
        </div>
        {spec.series.length > 1 ? <Legend series={spec.series} /> : null}
        <table className={styles.statsTable}>
          <thead>
            <tr>
              <th>Serie</th>
              <th>Mínimo</th>
              <th>Máximo</th>
              <th>Promedio</th>
              <th>Último</th>
              <th>Cambio vs. anterior</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => (
              <tr key={s.name}>
                <th scope="row">{s.name}</th>
                <td>{fmtNumber(s.min, spec.digits ?? 2)}</td>
                <td>{fmtNumber(s.max, spec.digits ?? 2)}</td>
                <td>{fmtNumber(s.avg, spec.digits ?? 2)}</td>
                <td>{fmtNumber(s.last, spec.digits ?? 2)}</td>
                <td>
                  {s.change === null
                    ? '—'
                    : `${s.change > 0 ? '+' : ''}${fmtNumber(s.change, 1)} %`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {spec.limits?.length ? (
          <p className={styles.chartNote}>
            Criterios: {spec.limits.map((l) => `${l.label} (${fmtNumber(l.value, 2)})`).join(' · ')}
          </p>
        ) : null}
        {showTable ? (
          <table className={styles.statsTable}>
            <thead>
              <tr>
                <th>{spec.xLabel ?? 'Categoría'}</th>
                {spec.sublabels?.some(Boolean) ? <th>Empresa</th> : null}
                {spec.series.map((s) => (
                  <th key={s.name}>{s.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spec.categories.slice(from, to + 1).map((c, i) => (
                <tr key={`${c}-${i}`}>
                  <th scope="row">{c}</th>
                  {spec.sublabels?.some(Boolean) ? (
                    <td>{spec.sublabels[from + i] ?? '—'}</td>
                  ) : null}
                  {spec.series.map((s) => (
                    <td key={s.name}>{fmtNumber(s.values[from + i], spec.digits ?? 2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </div>
  )
}
