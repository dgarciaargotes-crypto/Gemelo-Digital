import { Suspense, lazy } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { Tabs } from '../../components/ui/Tabs'

import { Alert } from '../../components/ui/Alert'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { StatusPill } from '../../components/ui/StatusPill'
import { assetsApi } from '../../features/assets/api'
import { NOT_REGISTERED, formatShortDate } from '../../features/assets/labels'
import { useResource } from '../../features/assets/useResource'
import { documentsApi } from '../../features/documents/api'
import { DocumentDataView } from '../../features/documents/DocumentDataView'
import { ImageViewer } from '../../features/documents/ImageViewer'
import {
  DOCUMENT_CATEGORY_LABELS,
  formatBytes,
  formatDocumentDate,
} from '../../features/documents/labels'
import type { DocumentVersion } from '../../features/documents/types'
import { transformersApi } from '../../features/transformers/api'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { NotFoundPage } from '../NotFoundPage'
import styles from '../../features/documents/Documents.module.css'
import inventory from './InventoryPages.module.css'
import { MOTORS_CRUMB } from '../motor/motorRoutes'
import { LoadingState } from '../../components/ui/LoadingState'

// PDF.js solo se descarga cuando realmente se abre un PDF.
const PdfViewer = lazy(() =>
  import('../../features/documents/PdfViewer').then((module) => ({ default: module.PdfViewer })),
)

function Preview({ documentId, version }: { documentId: string; version: DocumentVersion }) {
  const url = documentsApi.contentUrl(documentId, version.version_number, 'inline')
  if (version.mime_type === 'application/pdf') {
    return (
      <Suspense fallback={<LoadingState label="Cargando visor…" />}>
        <PdfViewer url={url} title={version.original_filename} />
      </Suspense>
    )
  }
  if (version.mime_type.startsWith('image/')) {
    return <ImageViewer url={url} title={version.original_filename} />
  }
  return (
    <Alert tone="info" title="Sin vista previa para este formato">
      Los archivos DOCX, XLSX y CSV no se abren en la aplicación por seguridad. Consulte sus
      metadatos y descargue el original.
    </Alert>
  )
}

export function DocumentViewerPage() {
  // Carpeta de un motor (`assetId`) o de un transformador auxiliar (`transformerId`).
  const { assetId = '', transformerId = '', documentId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const view = params.get('vista') === 'tabla' && !transformerId ? 'tabla' : 'original'
  const document = useResource((signal) => documentsApi.get(documentId, signal), documentId)
  const asset = useResource(
    (signal) => (assetId ? assetsApi.get(assetId, signal) : Promise.resolve(null)),
    `asset-${assetId}`,
  )
  const transformer = useResource(
    (signal) =>
      transformerId ? transformersApi.get(transformerId, signal) : Promise.resolve(null),
    `tx-${transformerId}`,
  )
  const data = document.data
  useDocumentTitle(data?.title ?? 'Documento')

  if (document.error && !data && document.error.includes('no existe')) return <NotFoundPage />
  if (data && (transformerId ? data.transformer_id !== transformerId : data.asset_id !== assetId))
    return <NotFoundPage />
  const folderPath = transformerId
    ? `/transformadores/${transformerId}/documentacion`
    : `/motores/${assetId}/documentacion`

  const requested = Number.parseInt(params.get('version') ?? '', 10)
  const version =
    data?.versions.find((item) => item.version_number === requested) ?? data?.current_version
  const isCurrent = version?.id === data?.current_version.id

  return (
    <div className={inventory.page}>
      <PageHeader
        eyebrow="Documento"
        title={data?.title ?? 'Documento'}
        description={data ? DOCUMENT_CATEGORY_LABELS[data.category] : undefined}
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          ...(transformerId
            ? [
                { label: 'Transformadores auxiliares', to: '/transformadores' },
                ...(transformer.data
                  ? [{ label: transformer.data.name, to: `/transformadores/${transformerId}` }]
                  : []),
              ]
            : []),
          ...(asset.data
            ? [
                MOTORS_CRUMB,
                {
                  label: asset.data.unit.name,
                  to: `/unidades/${asset.data.unit.code.toLowerCase()}`,
                },
                { label: asset.data.name, to: `/motores/${assetId}` },
              ]
            : []),
          { label: 'Documentación', to: folderPath },
          { label: data?.title ?? 'Documento' },
        ]}
      />
      {document.error ? (
        <Alert tone="error" title="No fue posible cargar el documento">
          {document.error}
        </Alert>
      ) : null}
      {!data && document.loading ? <LoadingState label="Cargando documento…" /> : null}
      {data && version ? (
        <>
          <div className={inventory.chips}>
            <StatusPill tone="info">Versión {version.version_number}</StatusPill>
            {isCurrent ? null : <StatusPill tone="neutral">Versión anterior</StatusPill>}
            {data.status === 'archived' ? <StatusPill tone="neutral">Archivado</StatusPill> : null}
          </div>
          <Tabs
            label="Forma de ver el documento"
            tabs={[
              { id: 'original', label: 'Documento original' },
              // «Datos en tabla» pasa datos a la ficha del motor: no aplica a transformadores.
              ...(transformerId ? [] : [{ id: 'tabla', label: 'Datos en tabla' }]),
            ]}
            active={view}
            onChange={(id) => {
              const next = new URLSearchParams(params)
              if (id === 'tabla') next.set('vista', 'tabla')
              else next.delete('vista')
              setParams(next, { replace: true })
            }}
          >
            {view === 'tabla' ? <DocumentDataView assetId={assetId} documentId={data.id} /> : null}
          </Tabs>
          <div
            className={styles.viewerLayout}
            style={view === 'tabla' ? { display: 'none' } : undefined}
          >
            <Preview key={version.id} documentId={data.id} version={version} />
            <div className={inventory.stack}>
              <Panel title="Metadatos">
                <dl className={styles.details}>
                  <div>
                    <dt>Archivo original</dt>
                    <dd>{version.original_filename}</dd>
                  </div>
                  <div>
                    <dt>Tipo</dt>
                    <dd>{version.mime_type}</dd>
                  </div>
                  <div>
                    <dt>Tamaño</dt>
                    <dd>{formatBytes(version.size_bytes)}</dd>
                  </div>
                  <div>
                    <dt>Fecha del documento</dt>
                    <dd>{formatDocumentDate(data.document_date) ?? NOT_REGISTERED}</dd>
                  </div>
                  <div>
                    <dt>Cargado</dt>
                    <dd>
                      {formatShortDate(version.uploaded_at)} · {version.uploaded_by}
                    </dd>
                  </div>
                  <div>
                    <dt>SHA-256</dt>
                    <dd className={styles.hash}>{version.sha256}</dd>
                  </div>
                  {version.notes ? (
                    <div>
                      <dt>Notas</dt>
                      <dd>{version.notes}</dd>
                    </div>
                  ) : null}
                  {version.mime_type === 'image/jpeg' ? (
                    <div>
                      <dt>Análisis radiométrico</dt>
                      <dd>No evaluado. No se asume temperatura por píxel.</dd>
                    </div>
                  ) : null}
                </dl>
                <div className={inventory.panelActions}>
                  <a
                    className={styles.textAction}
                    href={documentsApi.contentUrl(data.id, version.version_number)}
                    download={version.original_filename}
                  >
                    Descargar original
                  </a>
                </div>
              </Panel>
              <Panel title="Versiones">
                <ol className={styles.versionList}>
                  {[...data.versions].reverse().map((item) => (
                    <li key={item.id} className={styles.versionItem}>
                      <Link
                        className={styles.versionLink}
                        to={`?version=${item.version_number}`}
                        aria-current={item.id === version.id ? 'page' : undefined}
                      >
                        Versión {item.version_number}
                      </Link>
                      <p className={styles.meta}>
                        {item.original_filename} · {formatShortDate(item.uploaded_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              </Panel>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
