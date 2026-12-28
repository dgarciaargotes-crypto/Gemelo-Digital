import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { LinkButton } from '../../components/ui/LinkButton'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { AssetInventory } from '../../features/assets/AssetInventory'
import { assetsApi } from '../../features/assets/api'
import { useResource } from '../../features/assets/useResource'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { cx } from '../../utils/cx'
import styles from './InventoryPages.module.css'

export function InventoryPage() {
  useDocumentTitle('Inventario de motores')
  const summary = useResource((signal) => assetsApi.summary(signal), 'summary')

  const retired = summary.data?.by_status.find((item) => item.status === 'retired')?.count ?? 0
  const unregistered = summary.data?.by_status.find((item) => item.status === null)?.count ?? 0

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Operación"
        title="Inventario de motores"
        description="Motores de media tensión de las Unidades 1 y 2. Las cantidades se calculan a partir de los registros de la base de datos."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: 'Inventario' }]}
        actions={
          <>
            <LinkButton to="/inventario/importar" variant="secondary">
              Importar motores
            </LinkButton>
            <LinkButton to="/inventario/nuevo">Agregar motor</LinkButton>
          </>
        }
      />

      {summary.error ? (
        <Alert tone="error" title="No fue posible calcular los indicadores">
          {summary.error}
        </Alert>
      ) : null}

      {summary.data ? (
        <section className={styles.kpis} aria-label="Indicadores del inventario">
          <div className={styles.kpi}>
            <span className={styles.kpiLabel}>Total de motores</span>
            <span className={styles.kpiValue}>{summary.data.total}</span>
            <span className={styles.kpiNote}>Incluye retirados</span>
          </div>
          {summary.data.by_unit.map((unit) => (
            <Link
              key={unit.code}
              to={`/unidades/${unit.code.toLowerCase()}`}
              className={cx(styles.kpi, styles.kpiAccent, styles.kpiLink)}
            >
              <span className={styles.kpiLabel}>{unit.name}</span>
              <span className={styles.kpiValue}>{unit.count}</span>
              <span className={styles.kpiNote}>
                {unit.count === 0 ? 'Sin motores registrados' : 'Ver motores de la unidad'}
              </span>
            </Link>
          ))}
          <div className={cx(styles.kpi, styles.kpiMuted)}>
            <span className={styles.kpiLabel}>Sin estado registrado</span>
            <span className={styles.kpiValue}>{unregistered}</span>
            <span className={styles.kpiNote}>Retirados: {retired}</span>
          </div>
        </section>
      ) : null}

      <Alert tone="info" title="Datos preliminares pendientes de verificación">
        Los motores con verificación pendiente no confirman tag oficial, tensión de media tensión,
        datos de placa ni estado operativo. Los campos desconocidos se muestran como «No
        registrado».
      </Alert>

      <Panel
        title="Motores"
        description="Busque, filtre y ordene; seleccione un motor para ver su ficha."
      >
        <AssetInventory units={summary.data?.by_unit ?? []} />
      </Panel>
    </div>
  )
}
