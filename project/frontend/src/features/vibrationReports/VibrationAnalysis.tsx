import { useState } from 'react'
import { Link } from 'react-router-dom'

import { LoadingState } from '../../components/ui/LoadingState'
import { useResource } from '../assets/useResource'
import { CondPill } from '../electricalReports/editing'
import { vibrationReportsApi } from './api'
import { SpectrumChart } from './SpectrumChart'
import type { VibrationContext, VibrationPoint, VibrationResult } from './types'
import styles from './Vibration.module.css'

const number = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

function fmtDay(value: string | null | undefined): string {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—'
}

function fmtNum(value: number | null | undefined, suffix = ''): string {
  return value === null || value === undefined ? 'Sin dato' : `${number.format(value)}${suffix}`
}

/**
 * Datos del motor que vienen de las pruebas eléctricas (placa) y estado del
 * criterio de la norma. La clasificación por ISO 20816-3 no se aplica sin su
 * texto completo (AGENTS, regla 43).
 */
export function MotorLinkPanel({
  context,
  assetId,
  demo,
}: {
  context: VibrationContext
  assetId: string
  demo: boolean
}) {
  const placa = context.placa
  return (
    <div className={styles.linkPanel}>
      <div>
        <h3 className={styles.panelTitle}>Datos del motor (placa del informe eléctrico)</h3>
        {placa ? (
          <>
            <dl className={styles.facts}>
              <div>
                <dt>Potencia</dt>
                <dd>
                  {fmtNum(placa.potencia, placa.potencia_unidad ? ` ${placa.potencia_unidad}` : '')}
                </dd>
              </div>
              <div>
                <dt>Velocidad</dt>
                <dd>{fmtNum(placa.rpm, ' rpm')}</dd>
              </div>
              <div>
                <dt>Polos</dt>
                <dd>{fmtNum(placa.polos)}</dd>
              </div>
              <div>
                <dt>Frecuencia de línea</dt>
                <dd>{fmtNum(placa.frecuencia_hz, ' Hz')}</dd>
              </div>
              <div>
                <dt>Cimentación</dt>
                <dd>{context.cimentacion ?? 'Sin definir (pendiente)'}</dd>
              </div>
            </dl>
            {context.fuente ? (
              <p className={styles.source}>
                Fuente: {context.fuente.informe}, prueba del {fmtDay(context.fuente.fecha_prueba)}.{' '}
                <Link to={`/motores/${assetId}/pruebas/electricas`}>Ver pruebas eléctricas</Link>
              </p>
            ) : null}
          </>
        ) : (
          <p className={styles.source}>
            Este motor no tiene informe eléctrico con datos de placa. La norma necesita la potencia
            y la velocidad para elegir el grupo de máquina.
          </p>
        )}
      </div>
      <div>
        <h3 className={styles.panelTitle}>Criterio {context.norma.referencia}</h3>
        <p className={styles.criterion}>
          <span className={styles.noCriterion}>Sin criterio aprobado</span>
        </p>
        <p className={styles.source}>{context.norma.motivo}</p>
        <p className={styles.source}>
          Hasta entonces, los colores de la tabla son los que pinta el software de vibraciones
          {demo ? ' (en estos datos de demostración, sintéticos)' : ''}; la aplicación no los
          calcula.
        </p>
      </div>
    </div>
  )
}

const GROUPS = [
  { title: 'Motor', points: [1, 2] },
  { title: 'Equipo accionado', points: [3, 4] },
]

/** Espectro del punto elegido junto a los hallazgos eléctricos afines. */
export function SpectrumSection({
  result,
  context,
}: {
  result: VibrationResult
  context: VibrationContext | null
}) {
  const points = result.data.puntos
  const highest = [...points].sort((a, b) => (b.valores[2] ?? 0) - (a.valores[2] ?? 0))[0]
  const [code, setCode] = useState<string>(highest?.codigo ?? '1H')
  const detail = useResource(
    (signal) =>
      result.spectra.length
        ? vibrationReportsApi.getResult(result.id, signal)
        : Promise.resolve(result),
    `vibration-detail-${result.id}`,
  )
  const selected: VibrationPoint | undefined = points.find((point) => point.codigo === code)
  const spectrum = detail.data?.data.espectros?.[code]
  const references = context?.frecuencias ?? []

  return (
    <div className={`${styles.spectrumSection} section-divider`}>
      <h3 className={styles.subtitle}>Espectro de frecuencia por punto</h3>
      <div className={styles.pointPicker} role="group" aria-label="Elegir el punto del espectro">
        {GROUPS.map((group) => (
          <div key={group.title} className={styles.pointGroup}>
            <span className={styles.pointGroupName}>{group.title}</span>
            {points
              .filter((point) => group.points.includes(point.punto))
              .map((point) => (
                <button
                  key={point.codigo}
                  type="button"
                  className={styles.pointButton}
                  aria-pressed={point.codigo === code}
                  disabled={!result.spectra.includes(point.codigo)}
                  onClick={() => setCode(point.codigo)}
                >
                  {point.codigo}
                </button>
              ))}
          </div>
        ))}
      </div>

      {!result.spectra.length ? (
        <p className={styles.source}>Este informe no trae espectros.</p>
      ) : detail.loading && !detail.data ? (
        <LoadingState label="Cargando espectro…" />
      ) : detail.error ? (
        <p className={styles.source}>No fue posible cargar el espectro: {detail.error}</p>
      ) : (
        <div className={styles.spectrumLayout}>
          {spectrum && selected ? (
            <SpectrumChart
              spectrum={spectrum}
              references={references}
              title={`${selected.codigo} · ${selected.descripcion.toLowerCase()} · ${spectrum.magnitud} (global ${number.format(selected.valores[2] ?? 0)} ${selected.unidad})`}
            />
          ) : (
            <p className={styles.source}>Este punto no tiene espectro en el informe.</p>
          )}
          <aside className={styles.electrical} aria-label="Relación con las pruebas eléctricas">
            <h4 className={styles.groupTitle}>Relación con las pruebas eléctricas</h4>
            {references.length ? (
              <>
                <p className={styles.asideLabel}>Frecuencias de referencia (placa)</p>
                <ul className={styles.refList}>
                  {references.map((ref) => (
                    <li key={ref.clave}>
                      <strong>{ref.clave}</strong> {number.format(ref.hz)} Hz
                      <span className={styles.refName}> · {ref.nombre}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className={styles.source}>Sin placa: no se marcan frecuencias de referencia.</p>
            )}
            {context?.hallazgos.length ? (
              <>
                <p className={styles.asideLabel}>
                  Condición declarada por la contratista
                  {context.fuente ? ` (${context.fuente.informe})` : ''}
                </p>
                <ul className={styles.findings}>
                  {context.hallazgos.map((finding) => (
                    <li key={finding.clave}>
                      <span>{finding.nombre}</span>
                      <CondPill value={finding.condicion} />
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  )
}
