import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { EmptyState } from '../../components/ui/EmptyState'
import type { AssetDetail } from '../assets/types'
import { useResource } from '../assets/useResource'
import { electricalReportsApi } from './api'
import { CondPill } from './editing'
import styles from './ElectricalReports.module.css'
import { fmtDate } from './format'
import { ReportView } from './ReportView'
import { LoadingState } from '../../components/ui/LoadingState'

/**
 * Sección de pruebas eléctricas del motor: informes cargados por unidad (FR-14).
 * Abre siempre el de la prueba más reciente (el backend los ordena por fecha de
 * prueba, no por fecha de carga); los demás quedan para consultar y comparar.
 */
export function MotorElectricalReports({ asset }: { asset: AssetDetail }) {
  const results = useResource(
    (signal) => electricalReportsApi.listForAsset(asset.id, signal),
    asset.id,
  )
  const [chosen, setChosen] = useState<string | null>(null)
  const items = results.data?.items ?? []
  const current = chosen ?? items[0]?.id ?? null
  const unitPath = `/unidades/${asset.unit.code.toLowerCase()}`

  if (results.error) {
    return (
      <Alert tone="error" title="No fue posible cargar los informes">
        {results.error}
      </Alert>
    )
  }
  if (results.loading && !results.data) return <LoadingState label="Cargando informes…" />
  if (!items.length) {
    return (
      <EmptyState
        title="Sin informe de pruebas eléctricas"
        description="Los datos de las pruebas eléctricas no se digitan: llegan del informe consolidado de la unidad. Súbalo desde la página de la unidad y la aplicación asignará a este motor sus resultados, tablas y gráficas."
        badge="Sin informe"
        action={<Link to={unitPath}>Ir a {asset.unit.name} y subir el informe</Link>}
      />
    )
  }
  return (
    <div className={styles.motorReports}>
      {items.length > 1 ? (
        <nav className={styles.campaigns} aria-label="Informes del motor">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === current ? styles.campaignActive : styles.campaign}
              onClick={() => setChosen(item.id)}
            >
              <span>
                {item.report_label ?? item.report_title ?? 'Informe'}
                {item.id === items[0]?.id ? (
                  <span className={styles.latestTag}>Más reciente</span>
                ) : null}
              </span>
              <span className={styles.muted}>
                OFF-LINE {fmtDate(item.fecha_offline)} · ON-LINE {fmtDate(item.fecha_online)}
              </span>
              <CondPill value={item.condicion_global} />
            </button>
          ))}
        </nav>
      ) : null}
      {current ? <ReportView key={current} resultId={current} /> : null}
    </div>
  )
}
