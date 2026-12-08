import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { LinkButton } from '../components/ui/LinkButton'
import { PageHeader } from '../components/ui/PageHeader'
import { assetsApi } from '../features/assets/api'
import { electricalReportsApi } from '../features/electricalReports/api'
import { CondPill } from '../features/electricalReports/editing'
import { latestByAsset } from '../features/electricalReports/format'
import { AssistantCard } from '../features/assistant/AssistantCard'
import { UnitReportsPanel } from '../features/electricalReports/UnitReportsPanel'
import { UploadReportButton } from '../features/electricalReports/UploadReportButton'
import type { Asset } from '../features/assets/types'
import { useResource } from '../features/assets/useResource'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatUnitTitle } from '../utils/format'
import { NotFoundPage } from './NotFoundPage'
import styles from './UnitPage.module.css'
import { LoadingState } from '../components/ui/LoadingState'

const VALID_CODES = new Set(['U1', 'U2'])
const PAGE_SIZE = 100

/** Todos los motores de la unidad: la API pagina de 100 en 100. */
async function loadAllMotors(unit: string, signal: AbortSignal): Promise<Asset[]> {
  const motors: Asset[] = []
  for (let page = 1; ; page += 1) {
    const result = await assetsApi.list(
      { unit, page, page_size: PAGE_SIZE, sort_by: 'name', sort_dir: 'asc' },
      signal,
    )
    motors.push(...result.items)
    if (motors.length >= result.total || result.items.length === 0) return motors
  }
}

/**
 * Motores de una unidad en una cuadrícula de tres columnas (spec §5.0, FR-12).
 * Cada recuadro muestra solo el nombre del motor y abre su menú.
 */
export function UnitPage() {
  const { unitCode } = useParams()
  const code = unitCode?.toUpperCase() ?? ''
  const isValid = VALID_CODES.has(code)
  const title = isValid ? formatUnitTitle(code) : 'Unidad no encontrada'
  const [showRetired, setShowRetired] = useState(false)
  useDocumentTitle(title)

  const reports = useResource(
    (signal) =>
      isValid
        ? electricalReportsApi.listForUnit(code, signal)
        : Promise.resolve({ items: [], total: 0 }),
    `reports-${code}`,
  )
  const motors = useResource(
    (signal) => (isValid ? loadAllMotors(code, signal) : Promise.resolve([])),
    code,
  )

  if (!isValid) return <NotFoundPage />

  // Condición global de cada motor según SU prueba más reciente (fecha de prueba,
  // no fecha de carga): un informe antiguo subido después no la reemplaza.
  const reportItems = reports.data?.items ?? []
  const latest = latestByAsset(reportItems)
  const conditionByAsset = new Map([...latest].map(([id, info]) => [id, info.condicion]))

  const all = motors.data ?? []
  const retiredCount = all.filter((motor) => motor.status === 'retired').length
  const visible = showRetired ? all : all.filter((motor) => motor.status !== 'retired')

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Unidad de generación"
        title={title}
        description="Seleccione un motor para consultar su documentación o sus pruebas."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: title }]}
        actions={
          <>
            <UploadReportButton unitCode={code} onUploaded={reports.reload} />
            <LinkButton to={`/inventario?unit=${code}`} variant="secondary">
              Administrar inventario
            </LinkButton>
          </>
        }
      />
      {reportItems.length ? (
        <p className={styles.muted}>
          La condición de cada recuadro es la de la prueba eléctrica más reciente de ese motor (
          {reportItems.length} {reportItems.length === 1 ? 'informe cargado' : 'informes cargados'};
          la lista está al final de la página).
        </p>
      ) : (
        <p className={styles.muted}>
          Aún no hay informe de pruebas eléctricas para esta unidad. Use «Subir informe de pruebas
          eléctricas» para cargar el PDF consolidado.
        </p>
      )}

      {motors.error ? (
        <Alert
          tone="error"
          title="No fue posible cargar los motores"
          action={
            <Button variant="secondary" onClick={motors.reload}>
              Reintentar
            </Button>
          }
        >
          {motors.error}
        </Alert>
      ) : null}

      {motors.loading && !motors.data ? <LoadingState label="Cargando motores…" /> : null}

      {motors.data && visible.length === 0 ? (
        <EmptyState
          title="Sin motores registrados"
          description={
            code === 'U2'
              ? 'El listado de motores de la Unidad 2 aún no se ha suministrado. No se muestran registros inventados.'
              : 'Esta unidad no tiene motores activos registrados.'
          }
          badge="Sin registros"
          action={<LinkButton to="/inventario/nuevo">Registrar motor</LinkButton>}
        />
      ) : null}

      {visible.length ? (
        <>
          <p className={styles.muted}>
            {visible.length} {visible.length === 1 ? 'motor' : 'motores'}
            {code === 'U1'
              ? ' · Listado preliminar: tags y datos de placa pendientes de verificación.'
              : ''}
          </p>
          <ul className={styles.grid} aria-label={`Motores de la ${title}`}>
            {visible.map((motor) => (
              <li key={motor.id}>
                <Link
                  className={
                    motor.status === 'retired' ? `${styles.tile} ${styles.retired}` : styles.tile
                  }
                  to={`/motores/${motor.id}`}
                >
                  {motor.name}
                  {conditionByAsset.has(motor.id) ? (
                    <span className={styles.tileCondition}>
                      <CondPill value={conditionByAsset.get(motor.id)} />
                    </span>
                  ) : null}
                  {motor.status === 'retired' ? (
                    <span className="visually-hidden"> (retirado)</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {retiredCount ? (
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={showRetired}
            onChange={(event) => setShowRetired(event.target.checked)}
          />
          Mostrar motores retirados ({retiredCount})
        </label>
      ) : null}

      {reportItems.length ? (
        <UnitReportsPanel reports={reportItems} onChanged={reports.reload} />
      ) : null}

      {reportItems.length ? <AssistantCard /> : null}
    </div>
  )
}
