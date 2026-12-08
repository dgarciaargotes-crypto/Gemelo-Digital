import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { TextAreaField, TextField } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { AssetForm } from '../../features/assets/AssetForm'
import { emptyFormValues } from '../../features/assets/formModel'
import { assetsApi } from '../../features/assets/api'
import { useResource } from '../../features/assets/useResource'
import { useUnits } from '../../features/units/useUnits'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import styles from './InventoryPages.module.css'
import { LoadingState } from '../../components/ui/LoadingState'

export function ReplacementPage() {
  const { assetId = '' } = useParams()
  const navigate = useNavigate()
  const { units, loading: unitsLoading } = useUnits()
  const predecessor = useResource((signal) => assetsApi.get(assetId, signal), assetId)
  const [reason, setReason] = useState('')
  const [replacedAt, setReplacedAt] = useState('')
  useDocumentTitle('Registrar reemplazo')

  const data = predecessor.data
  const blocked = data && (data.status !== 'retired' || data.successor)

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Inventario de motores"
        title="Registrar motor de reemplazo"
        description="El motor nuevo recibe su propio identificador. El historial, los alias y los documentos del motor retirado no se transfieren."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Inventario', to: '/inventario' },
          ...(data ? [{ label: data.name, to: `/inventario/${data.id}` }] : []),
          { label: 'Reemplazo' },
        ]}
      />
      {predecessor.error ? (
        <Alert tone="error" title="No fue posible cargar el motor retirado">
          {predecessor.error}
        </Alert>
      ) : null}
      {data && data.status !== 'retired' ? (
        <Alert tone="info" title="Primero retire el motor">
          Para registrar un reemplazo, el motor «{data.name}» debe estar retirado con su motivo.
        </Alert>
      ) : null}
      {data?.successor ? (
        <Alert tone="info" title="Reemplazo ya registrado">
          Este motor ya fue reemplazado por «{data.successor.name}».
        </Alert>
      ) : null}
      {data && !blocked && !unitsLoading ? (
        <>
          <Panel title="Motor que se reemplaza" tone="subtle">
            <dl className={styles.details}>
              <div>
                <dt>Nombre</dt>
                <dd>{data.name}</dd>
              </div>
              <div>
                <dt>ID interno</dt>
                <dd className={styles.mono}>{data.id}</dd>
              </div>
              <div>
                <dt>Tag de planta</dt>
                <dd>{data.plant_tag ?? <span className={styles.missing}>No registrado</span>}</dd>
              </div>
            </dl>
          </Panel>
          <AssetForm
            units={units}
            initialValues={{
              ...emptyFormValues(data.unit.code),
              plant_tag: data.plant_tag ?? '',
              location: data.location ?? '',
              equipment_family: data.equipment_family ?? '',
            }}
            submitLabel="Registrar reemplazo"
            onCancel={() => navigate(`/inventario/${data.id}`)}
            extra={
              <Panel
                title="Datos del reemplazo"
                description="El tag, la ubicación y la familia se precargan desde la posición del motor retirado; corríjalos si no aplican."
              >
                <div className={styles.formGrid}>
                  <TextField
                    label="Fecha del reemplazo"
                    type="date"
                    value={replacedAt}
                    onChange={(event) => setReplacedAt(event.target.value)}
                    hint="Si se deja vacía se registra la fecha actual."
                  />
                  <TextAreaField
                    label="Motivo del reemplazo"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={2000}
                  />
                </div>
              </Panel>
            }
            onSubmit={async (payload) => {
              const result = await assetsApi.replace(
                data.id,
                payload,
                reason.trim() || null,
                replacedAt ? new Date(`${replacedAt}T12:00:00`).toISOString() : null,
              )
              navigate(`/inventario/${result.successor.id}`, {
                state: { flash: 'Reemplazo registrado. El motor nuevo tiene su propio historial.' },
              })
            }}
          />
        </>
      ) : null}
      {predecessor.loading && !data ? <LoadingState label="Cargando…" /> : null}
    </div>
  )
}
