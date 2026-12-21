import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { PageHeader } from '../../components/ui/PageHeader'
import { MotorKindIcon } from '../../features/assets/MotorKindIcon'
import type { AssetDetail } from '../../features/assets/types'
import { drawingForAsset } from '../../features/motorModel/models'
import { MotorModelView } from '../../features/motorModel/MotorModelView'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import styles from './Motor.module.css'
import { motorCrumbs } from './motorRoutes'
import { MotorLoader } from './motorShared'

function MotorModel({ asset }: { asset: AssetDetail }) {
  useDocumentTitle(`Modelo 3D · ${asset.name}`)
  const drawing = drawingForAsset(asset)
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow={`Motor · ${asset.unit.name}`}
        title={`Modelo 3D · ${asset.name}`}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Gire, acerque y recorra el motor; arránquelo y vea sus parámetros simulados en el tiempo."
        breadcrumbs={motorCrumbs(asset, [{ label: 'Modelo 3D' }])}
      />
      {drawing ? (
        <MotorModelView drawing={drawing} motorName={asset.name} />
      ) : (
        <Alert tone="info" title="Este motor todavía no tiene modelo 3D">
          El modelo se arma con el plano de dimensiones del motor. Por ahora solo existe el de los
          pulverizadores de carbón de la Unidad 1.{' '}
          <Link to={`/motores/${asset.id}`}>Volver al motor</Link>
        </Alert>
      )}
    </div>
  )
}

export function MotorModelPage() {
  return <MotorLoader>{(asset) => <MotorModel asset={asset} />}</MotorLoader>
}
