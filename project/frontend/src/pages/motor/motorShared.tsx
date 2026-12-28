import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { assetsApi } from '../../features/assets/api'
import type { AssetDetail } from '../../features/assets/types'
import { useResource } from '../../features/assets/useResource'
import { NotFoundPage } from '../NotFoundPage'
import styles from './Motor.module.css'
import { LoadingState } from '../../components/ui/LoadingState'

/** Carga el motor de la URL y resuelve los estados de carga, error y no encontrado. */
export function MotorLoader({
  children,
}: {
  children: (asset: AssetDetail, refresh: () => void) => ReactNode
}) {
  const { assetId = '' } = useParams()
  const asset = useResource((signal) => assetsApi.get(assetId, signal), assetId)
  if (asset.error && !asset.data && asset.error.includes('no existe')) return <NotFoundPage />
  if (asset.error && !asset.data) {
    return (
      <Alert
        tone="error"
        title="No fue posible cargar el motor"
        action={
          <Button variant="secondary" onClick={asset.reload}>
            Reintentar
          </Button>
        }
      >
        {asset.error}
      </Alert>
    )
  }
  if (!asset.data) return <LoadingState label="Cargando motor…" />
  return <>{children(asset.data, asset.reload)}</>
}

export function OptionCard({
  to,
  title,
  description,
  meta,
  icon,
  art = false,
}: {
  to: string
  title: string
  description: string
  meta?: string
  icon: ReactNode
  /** Dibujo grande sin el círculo de fondo (iconos de las categorías de pruebas). */
  art?: boolean
}) {
  return (
    <Link className={styles.option} to={to}>
      <span className={art ? styles.optionArt : styles.optionIcon} aria-hidden="true">
        {icon}
      </span>
      <span className={styles.optionTitle}>{title}</span>
      <span className={styles.optionDescription}>{description}</span>
      {meta ? <span className={styles.optionMeta}>{meta}</span> : null}
    </Link>
  )
}
