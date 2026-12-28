import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { PageHeader } from '../../components/ui/PageHeader'
import { AssetForm } from '../../features/assets/AssetForm'
import { emptyFormValues, formValuesFromAsset, toWritable } from '../../features/assets/formModel'
import { assetsApi } from '../../features/assets/api'
import type { AssetDetail, AssetWritable } from '../../features/assets/types'
import { useResource } from '../../features/assets/useResource'
import { useUnits } from '../../features/units/useUnits'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import styles from './InventoryPages.module.css'
import { LoadingState } from '../../components/ui/LoadingState'

/** Solo se envían los campos modificados para que la auditoría refleje el cambio real. */
function changedFields(asset: AssetDetail, payload: AssetWritable): Partial<AssetWritable> {
  const before = toWritable(formValuesFromAsset(asset))
  const changes: Partial<AssetWritable> = {}
  for (const key of Object.keys(payload) as (keyof AssetWritable)[]) {
    if (before[key] !== payload[key]) {
      ;(changes as Record<string, unknown>)[key] = payload[key]
    }
  }
  return changes
}

export function AssetCreatePage() {
  useDocumentTitle('Agregar motor')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { units, loading, error } = useUnits()

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Inventario de motores"
        title="Agregar motor"
        description="Registre un motor con los datos conocidos. Solo el nombre y la unidad son obligatorios; no complete datos de placa que no estén verificados."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Inventario', to: '/inventario' },
          { label: 'Agregar motor' },
        ]}
      />
      {error ? (
        <Alert tone="error" title="No fue posible cargar las unidades">
          {error}
        </Alert>
      ) : null}
      {loading ? <LoadingState label="Cargando…" /> : null}
      {!loading && !error ? (
        <AssetForm
          units={units}
          initialValues={emptyFormValues(params.get('unidad')?.toUpperCase() ?? '')}
          submitLabel="Registrar motor"
          onCancel={() => navigate(-1)}
          onSubmit={async (payload) => {
            const created = await assetsApi.create(payload)
            navigate(`/inventario/${created.id}`, {
              state: { flash: 'Motor registrado correctamente.' },
            })
          }}
        />
      ) : null}
    </div>
  )
}

export function AssetEditPage() {
  const { assetId = '' } = useParams()
  const navigate = useNavigate()
  const { units, loading: unitsLoading } = useUnits()
  const asset = useResource((signal) => assetsApi.get(assetId, signal), assetId)
  useDocumentTitle(asset.data ? `Editar ${asset.data.name}` : 'Editar motor')

  const data = asset.data
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Inventario de motores"
        title="Editar motor"
        description={data ? data.name : undefined}
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Inventario', to: '/inventario' },
          ...(data ? [{ label: data.name, to: `/inventario/${data.id}` }] : []),
          { label: 'Editar' },
        ]}
      />
      {asset.error ? (
        <Alert tone="error" title="No fue posible cargar el motor">
          {asset.error}
        </Alert>
      ) : null}
      {data?.status === 'retired' ? (
        <Alert tone="info" title="Motor retirado">
          Un motor retirado conserva su historial y no se edita. Si se instaló otro equipo, registre
          un reemplazo desde la ficha.
        </Alert>
      ) : null}
      {(asset.loading || unitsLoading) && !data ? <LoadingState label="Cargando…" /> : null}
      {data && data.status !== 'retired' && !unitsLoading ? (
        <AssetForm
          key={data.row_version}
          units={units}
          initialValues={formValuesFromAsset(data)}
          submitLabel="Guardar cambios"
          onCancel={() => navigate(`/inventario/${data.id}`)}
          onSubmit={async (payload) => {
            const changes = changedFields(data, payload)
            if (Object.keys(changes).length === 0) {
              navigate(`/inventario/${data.id}`, {
                state: { flash: 'No había cambios que guardar.' },
              })
              return
            }
            await assetsApi.update(data.id, { ...changes, version: data.row_version })
            navigate(`/inventario/${data.id}`, { state: { flash: 'Cambios guardados.' } })
          }}
        />
      ) : null}
    </div>
  )
}
