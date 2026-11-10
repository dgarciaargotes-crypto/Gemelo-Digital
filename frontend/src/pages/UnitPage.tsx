import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { LinkButton } from '../components/ui/LinkButton'
import { PageHeader } from '../components/ui/PageHeader'
import { assetsApi } from '../features/assets/api'
import type { Asset } from '../features/assets/types'
import { useResource } from '../features/assets/useResource'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatUnitTitle } from '../utils/format'
import { NotFoundPage } from './NotFoundPage'
import styles from './UnitPage.module.css'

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

  const motors = useResource(
    (signal) => (isValid ? loadAllMotors(code, signal) : Promise.resolve([])),
    code,
  )

  if (!isValid) return <NotFoundPage />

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
          <LinkButton to={`/inventario?unit=${code}`} variant="secondary">
            Administrar inventario
          </LinkButton>
        }
      />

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

      {motors.loading && !motors.data ? <p className={styles.muted}>Cargando motores…</p> : null}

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
    </div>
  )
}
